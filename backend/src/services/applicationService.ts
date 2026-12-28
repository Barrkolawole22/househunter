import { Types } from "mongoose";
import { ApplicationModel, IApplication, NO_FAULT_REASONS, VALID_TIER1_REASONS } from "../models/Application.js";
import { ListingModel } from "../models/Listing.js";
import { UserModel } from "../models/User.js";
import { nextSeq } from "../models/Counter.js";
import { DisputeModel } from "../models/Dispute.js";
import { OccupantPayoutModel } from "../models/Misc.js";
import { env } from "../config/env.js";
import { WatchlistModel } from "../models/Watchlist.js";
import {
  sendEmail,
  posterInspectionScheduledEmail,
  applicantInspectionConfirmedEmail,
} from "./email.js";
import { notify, notifyStaff } from "./notificationService.js";
import { maybeRewardReferral } from "./referralService.js";
import { alertWatchlistUnavailable } from "./watchlistAlertService.js";
import { badRequest, conflict, notFound } from "../utils/errors.js";
import {
  commitDeposit,
  consumeDepositOnAcceptance,
  lostQueueRefund,
  moveToLockedToReuse,
  payBalanceFromWallet,
  withTransaction,
} from "./walletService.js";

/** Any Renter with sufficient balance may apply to any live Listing, uncapped concurrency (doc §6). */
export async function createApplication(listingId: string, renterId: string) {
  const listing = await ListingModel.findById(listingId);
  if (!listing) throw notFound("Listing not found");
  if (listing.status !== "live") throw conflict("Listing is not open for applications");
  if (listing.moveOutDate < new Date()) throw conflict("This listing has expired and is not taking applications");
  // A-fix: nothing previously stopped the occupant who posted a listing (or any
  // non-renter account) from applying to it — there was no role check on this path
  // at all, and no self-apply check either.
  if (listing.occupantId.toString() === renterId) {
    throw badRequest("You can't apply to your own listing");
  }

  const existing = await ApplicationModel.exists({ listingId, renterId });
  if (existing) throw conflict("You've already applied to this listing");

  const applicantNumber = await nextSeq(`listing:${listingId}:applicants`, 0);

  return withTransaction(async (session) => {
    const [application] = await ApplicationModel.create(
      [
        {
          listingId: listing._id,
          renterId,
          depositAmount: listing.viewingDeposit,
          applicantNumber,
          status: "awaiting_inspection",
          // The deposit is drawn from the renter's existing viewing-access balance
          // right below (commitDeposit) — there's no separate "pay now" step anymore
          // since access was already funded before they could even see this listing's
          // slots. paidAt is set immediately rather than left for a follow-up call.
          paidAt: new Date(),
        },
      ],
      { session }
    );
    await commitDeposit(
      new Types.ObjectId(renterId),
      listing.viewingDeposit,
      listing._id,
      listing.title,
      application._id,
      session
    );
    return application;
  });
}

/** Atomic conditional update — first writer wins, second gets "slot no longer available" (doc §6). */
export async function bookInspectionSlot(listingId: string, slotId: string, renterId: string) {
  const hasApplication = await ApplicationModel.exists({ listingId, renterId });
  if (!hasApplication) throw badRequest("An application is required before booking a slot");

  const updated = await ListingModel.findOneAndUpdate(
    { _id: listingId, "inspectionSlots._id": slotId, "inspectionSlots.status": "open" },
    {
      $set: {
        "inspectionSlots.$.status": "booked",
        "inspectionSlots.$.renterId": renterId,
      },
    },
    { new: true }
  );
  if (!updated) throw conflict("Slot no longer available");

  const slot = updated.inspectionSlots.find((s) => s._id.toString() === slotId)!;
  const application = await ApplicationModel.findOneAndUpdate(
    { listingId, renterId },
    { $set: { slotId: slot._id, slotLabel: slot.label } },
    { new: true }
  );

  // Booking a slot puts the listing on the customer's watchlist (idempotent).
  await WatchlistModel.updateOne(
    { userId: renterId, listingId },
    { $setOnInsert: { userId: renterId, listingId } },
    { upsert: true }
  ).catch(() => undefined);

  const [poster, customer] = await Promise.all([
    UserModel.findById(updated.occupantId),
    UserModel.findById(renterId),
  ]);
  if (poster && customer && application) {
    const base = env.frontendUrl;
    const appId = application._id.toString();
    const supportUrl = `${base}/support/new?listingId=${updated._id.toString()}`;

    // Poster: accepted & scheduled, reply ASAP if NOT available (routes through the
    // platform to the customer + staff — no direct contact), reschedule warning.
    const posterMail = posterInspectionScheduledEmail({
      posterName: poster.name,
      listingTitle: updated.title,
      slotLabel: slot.label,
      unavailableUrl: `${base}/inspection/${appId}/unavailable`,
      availabilityUrl: `${base}/post/availability/${updated._id.toString()}`,
      supportUrl,
    });
    await sendEmail({ to: poster.email, subject: posterMail.subject, html: posterMail.html });

    // Customer: date is active, listing is on their watchlist, can ask questions.
    const customerMail = applicantInspectionConfirmedEmail({
      name: customer.name,
      listingTitle: updated.title,
      slotLabel: slot.label,
      listingUrl: `${base}/listings/${updated._id.toString()}`,
      watchlistUrl: `${base}/watchlist`,
      supportUrl,
      chatUrl: `${base}/inspection/${appId}/chat`,
    });
    await sendEmail({ to: customer.email, subject: customerMail.subject, html: customerMail.html });

    await notify({
      userId: poster._id,
      type: "inspection_scheduled",
      title: "Inspection scheduled",
      message: `A customer scheduled to view "${updated.title}" — ${slot.label}.`,
      listingId: updated._id,
      applicationId: application._id,
    });
    await notify({
      userId: customer._id,
      type: "inspection_confirmed",
      title: "Inspection confirmed",
      message: `Your inspection for "${updated.title}" is active — ${slot.label}. Listing added to your watchlist.`,
      listingId: updated._id,
      applicationId: application._id,
    });
    await notifyStaff({
      type: "inspection_scheduled",
      title: "Viewing scheduled",
      message: `${customer.name} booked "${updated.title}" with ${poster.name} — ${slot.label}.`,
      listingId: updated._id,
      applicationId: application._id,
    });
  }

  return slot;
}

/** POST /api/listings/:id/pay-balance — first half of the two-step acceptance flow;
 *  the frontend calls this, then separately calls acceptApplication (doc §6). */
export async function payApplicationBalance(listingId: string, applicationId: string, renterId: string) {
  const application = await ApplicationModel.findOne({ _id: applicationId, listingId, renterId });
  if (!application) throw notFound("Application not found");
  if (!["awaiting_inspection", "proceeding"].includes(application.status)) {
    throw conflict("Application is not eligible for balance payment");
  }
  if (application.balancePaidAt) {
    return { application, listing: await ListingModel.findById(listingId) };
  }
  const listing = await ListingModel.findById(listingId);
  if (!listing) throw notFound("Listing not found");

  await payBalanceFromWallet(
    new Types.ObjectId(renterId),
    listing.balancePayment,
    listing._id,
    listing.title,
    application._id
  );
  application.balancePaidAt = new Date();
  await application.save();
  return { application, listing };
}

/**
 * Atomic conditional update on Listing.status — whichever accept request wins the
 * compare-and-set becomes the lease; every other open Application gets an automatic
 * Lost-Queue Refund (doc §6, §7).
 */
export async function acceptApplication(listingId: string, applicationId: string, renterId: string) {
  const application = await ApplicationModel.findOne({ _id: applicationId, listingId, renterId });
  if (!application) throw notFound("Application not found");
  if (!["awaiting_inspection", "proceeding"].includes(application.status)) {
    throw conflict("Application is not eligible for acceptance");
  }
  if (!application.balancePaidAt) {
    throw conflict("Balance payment must be completed before accepting");
  }

  const listing = await ListingModel.findOneAndUpdate(
    { _id: listingId, status: "live" },
    { $set: { status: "leased", winningApplicationId: application._id } },
    { new: true }
  );
  if (!listing) throw conflict("Listing is already leased");
  void alertWatchlistUnavailable(listing, "leased");

  // The held Viewing Deposit is consumed (spent, leaves the wallet) now that the
  // application has won the listing (doc §7).
  await withTransaction(async (session) => {
    await consumeDepositOnAcceptance(
      application.renterId,
      application.depositAmount,
      listing._id,
      listing.title,
      application._id,
      session
    );
  });

  application.status = "accepted";
  await application.save();

  // Occupant incentive payout record, held pending doc §10's two confirmations.
  const { platformOccupantSplit } = await import("./listingService.js");
  const { occupantIncentive } = platformOccupantSplit(listing.serviceFee);
  const occupant = await UserModel.findById(listing.occupantId);
  await OccupantPayoutModel.create({
    occupantId: listing.occupantId,
    occupantName: occupant?.name ?? "",
    listingId: listing._id,
    listingTitle: listing.title,
    applicationId: application._id,
    amount: occupantIncentive,
  });

  // Auto Lost-Queue Refund for every other open Application on this listing.
  const others = await ApplicationModel.find({
    listingId,
    _id: { $ne: application._id },
    status: { $in: ["awaiting_inspection", "proceeding"] },
  });
  for (const other of others) {
    await withTransaction(async (session) => {
      await lostQueueRefund(
        other.renterId,
        other.depositAmount,
        listing._id,
        listing.title,
        other._id,
        session
      );
      other.status = "lost_queue_refunded";
      await other.save({ session });
    });
  }

  // A completed lease is the event a referral reward is tied to, for whichever side
  // was referred. Both calls are no-ops for people who weren't, and never throw.
  await maybeRewardReferral(application.renterId);
  await maybeRewardReferral(listing.occupantId);

  return { listing, application };
}

/**
 * Post-inspection outcome (doc §7, §8). `proceed` moves the applicant toward acceptance.
 * Declining requires a fixed reason; free text is supplementary only for "Other".
 */
export async function confirmInspectionOutcome(
  applicationId: string,
  renterId: string,
  payload: { proceed: boolean; reason?: string; evidenceUrls?: string[] }
) {
  const application = await ApplicationModel.findOne({ _id: applicationId, renterId });
  if (!application) throw notFound("Application not found");
  if (application.status !== "awaiting_inspection") {
    throw conflict("This application has already been resolved");
  }

  if (payload.proceed) {
    application.status = "proceeding";
    await application.save();
    return { application, resultingStatus: application.status };
  }

  if (!payload.reason) throw badRequest("A decline reason is required");
  const isValidFault = VALID_TIER1_REASONS.includes(payload.reason);
  const isNoFault = NO_FAULT_REASONS.includes(payload.reason);
  if (!isValidFault && !isNoFault) throw badRequest("Unrecognized decline reason");

  const listing = await ListingModel.findById(application.listingId);
  if (!listing) throw notFound("Listing not found");

  if (isValidFault) {
    if (!payload.evidenceUrls?.length) {
      throw badRequest("At least one photo/video evidence upload is required for a Tier 1 claim");
    }
    application.status = "passed_valid_fault";
    application.disposition = {
      proceed: false,
      reason: payload.reason,
      tier: "valid_fault",
      evidenceUrls: payload.evidenceUrls,
      decidedAt: new Date(),
    };
    await application.save();

    const seq = await nextSeq("dispute_claims");
    await DisputeModel.create({
      claimNumber: `#${seq}`,
      applicationId: application._id,
      listingId: listing._id,
      listingTitle: listing.title,
      renterId: application.renterId,
      renterName: (await UserModel.findById(application.renterId))?.name ?? "",
      reason: payload.reason,
      evidenceUrls: payload.evidenceUrls,
      depositAmount: application.depositAmount,
      slaDeadline: new Date(Date.now() + env.disputeWindowHours * 3600 * 1000),
    });
    // Funds stay in `held` until an admin approves/denies the dispute (doc §7, §8) — not auto-approved here.
    return { application, resultingStatus: application.status };
  }

  // No-fault: funds move to locked_to_reuse, no dispute/admin approval needed.
  application.status = "passed_no_fault";
  application.disposition = {
    proceed: false,
    reason: payload.reason,
    tier: "no_fault",
    evidenceUrls: [],
    decidedAt: new Date(),
  };
  await application.save();
  await moveToLockedToReuse(
    application.renterId,
    application.depositAmount,
    listing._id,
    listing.title,
    application._id
  );
  return { application, resultingStatus: application.status };
}
