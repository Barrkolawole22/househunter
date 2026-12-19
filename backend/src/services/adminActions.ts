import { Types } from "mongoose";
import { ListingModel, type IListing } from "../models/Listing.js";
import { ApplicationModel } from "../models/Application.js";
import { UserModel } from "../models/User.js";
import { WalletTransactionModel } from "../models/WalletTransaction.js";
import { lostQueueRefund, withTransaction } from "./walletService.js";
import { notify } from "./notificationService.js";
import { alertWatchlistUnavailable } from "./watchlistAlertService.js";
import { badRequest, notFound } from "../utils/errors.js";

/**
 * Staff actions that move money or take things down (batch 16). Kept in one place
 * so every route that needs them (reports, listings, lifecycle, users) behaves the
 * same way.
 */

/** Applications still relying on the held viewing deposit for this listing. */
const OPEN_STATUSES = ["awaiting_inspection", "proceeding"] as const;

/**
 * Takes a listing down and refunds every renter still waiting on it.
 *
 * Refund policy section 2: "the listing turns out to be unavailable through no fault
 * of yours" -> refunded to the renter's withdrawable balance. Before this, suspending
 * a listing left those deposits held with no way out. Applications with a claim in
 * progress (passed_valid_fault) are left alone: the claim decides those.
 *
 * Each refund runs in its own transaction, so one failure doesn't undo the others,
 * and is safe to repeat: a refunded application is no longer "open".
 */
export async function takeDownListing(params: {
  listingId: string;
  reason: string;
  staff: { _id: Types.ObjectId; name: string };
}): Promise<{ refunded: number; failed: number; listing: IListing }> {
  const listing = await ListingModel.findById(params.listingId);
  if (!listing) throw notFound("Listing not found");
  if (listing.status === "leased") throw badRequest("This listing is already leased, so it can't be taken down");

  const wasLive = listing.status === "live";
  if (listing.status !== "suspended") {
    listing.status = "suspended";
    listing.takedownReason = params.reason;
    listing.takenDownAt = new Date();
    listing.takenDownBy = params.staff._id;
    await listing.save();
    if (wasLive) void alertWatchlistUnavailable(listing, "removed");
  }

  const open = await ApplicationModel.find({ listingId: listing._id, status: { $in: OPEN_STATUSES } });
  let refunded = 0;
  let failed = 0;
  for (const application of open) {
    try {
      await withTransaction(async (session) => {
        const fresh = await ApplicationModel.findOne(
          { _id: application._id, status: { $in: OPEN_STATUSES } },
          null,
          { session }
        );
        if (!fresh) return; // already handled by someone else
        await lostQueueRefund(fresh.renterId, fresh.depositAmount, listing._id, listing.title, fresh._id, session);
        fresh.status = "lost_queue_refunded";
        await fresh.save({ session });
      });
      refunded++;
      void notify({
        userId: application.renterId,
        type: "listing_removed_refund",
        title: "Listing removed",
        message: `“${listing.title}” is no longer available. Your viewing deposit has been returned to your balance.`,
        listingId: listing._id,
        applicationId: application._id,
      }).catch(() => {});
    } catch (err) {
      failed++;
      console.error("[takeDownListing] refund failed for application", application._id.toString(), err);
    }
  }
  return { refunded, failed, listing };
}

/** Largest goodwill credit staff can give in one go, as a guard against typos. */
export const GOODWILL_CAP = 100_000;

/**
 * Staff refund to a user's withdrawable balance (the `refunded` bucket):
 *  - "locked_to_reuse": turns reusable credit into money they can withdraw, up to
 *    what they have in that bucket (e.g. a complaint upheld after the claim window).
 *  - "goodwill": a credit from the platform, capped at GOODWILL_CAP.
 * The reason is required and stored on the audit log; a ledger row records the move.
 * A second identical refund within 2 minutes is refused, which stops double-clicks
 * from paying twice.
 */
export async function adminRefund(params: {
  userId: string;
  amount: number;
  source: "locked_to_reuse" | "goodwill";
  reason: string;
  staff: { _id: Types.ObjectId; name: string };
}) {
  const amount = Math.round(params.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw badRequest("Enter an amount above zero");
  if (params.source === "goodwill" && amount > GOODWILL_CAP) {
    throw badRequest(`A goodwill credit can't be more than ₦${GOODWILL_CAP.toLocaleString("en-NG")} at once`);
  }
  const user = await UserModel.findById(params.userId);
  if (!user || user.deletedAt) throw notFound("User not found");

  const recent = await WalletTransactionModel.exists({
    userId: user._id,
    type: "admin_refund",
    amount,
    createdAt: { $gt: new Date(Date.now() - 2 * 60_000) },
  });
  if (recent) throw badRequest("The same refund was just made for this user. Refresh the page before trying again.");

  const update =
    params.source === "locked_to_reuse"
      ? await UserModel.findOneAndUpdate(
          { _id: user._id, "wallet.locked_to_reuse": { $gte: amount } },
          { $inc: { "wallet.locked_to_reuse": -amount, "wallet.refunded": amount } },
          { new: true }
        )
      : await UserModel.findByIdAndUpdate(user._id, { $inc: { "wallet.refunded": amount } }, { new: true });
  if (!update) throw badRequest("This user doesn't have that much reusable credit");
  if (params.source === "locked_to_reuse" && update.wallet.locked_to_reuse <= 0) {
    await UserModel.findByIdAndUpdate(user._id, { $unset: { "wallet.lockedToReuseSince": "" } });
  }

  await WalletTransactionModel.create({
    userId: user._id,
    userName: user.name,
    type: "admin_refund",
    amount,
    state: "withdrawable",
    listingTitle: params.source === "goodwill" ? `Goodwill credit: ${params.reason}`.slice(0, 120) : `Refund: ${params.reason}`.slice(0, 120),
  });
  return { amount, wallet: update.wallet };
}
