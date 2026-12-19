import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ApplicationModel } from "../models/Application.js";
import { ListingModel } from "../models/Listing.js";
import { UserModel } from "../models/User.js";
import { ComplaintModel } from "../models/Complaint.js";
import { InspectionFeedbackModel } from "../models/InspectionFeedback.js";
import { env } from "../config/env.js";
import { notify, notifyStaff } from "../services/notificationService.js";
import {
  sendEmail,
  inspectionUnavailableApplicantEmail,
  inspectionUnavailableStaffEmail,
} from "../services/email.js";
import { badRequest, conflict, forbidden, notFound } from "../utils/errors.js";
import { lostQueueRefund, withTransaction } from "../services/walletService.js";

/** Resolves the application + listing and which side of the inspection the caller is. */
export async function loadContext(applicationId: string, userId: string) {
  const application = await ApplicationModel.findById(applicationId);
  if (!application) throw notFound("Inspection not found");
  const listing = await ListingModel.findById(application.listingId);
  if (!listing) throw notFound("Listing not found");
  let party: "poster" | "applicant";
  if (listing.occupantId.toString() === userId) party = "poster";
  else if (application.renterId.toString() === userId) party = "applicant";
  else throw forbidden("This inspection isn't yours");
  return { application, listing, party };
}

export default async function inspectionsRoutes(app: FastifyInstance) {
  // GET /api/inspections/:applicationId — what the checklist / unavailable pages need.
  app.get("/api/inspections/:applicationId", { preHandler: app.authenticate }, async (req) => {
    const { applicationId } = req.params as { applicationId: string };
    const user = (req as any).currentUser;
    const { application, listing, party } = await loadContext(applicationId, user._id.toString());
    const other = await UserModel.findById(party === "poster" ? application.renterId : listing.occupantId);
    const submitted = await InspectionFeedbackModel.exists({ applicationId: application._id, party });
    return {
      applicationId: application._id.toString(),
      listingId: listing._id.toString(),
      listingTitle: listing.title,
      slotLabel: application.slotLabel ?? "",
      party,
      otherPartyFirstName: other?.name?.split(" ")[0] ?? "",
      // The applicant needs the pinned address to judge whether it matched the map.
      address: party === "applicant" ? listing.location : undefined,
      alreadySubmitted: Boolean(submitted),
    };
  });

  // POST /api/inspections/:applicationId/unavailable { note? } — poster can't make the
  // booked slot. Notifies the applicant AND staff (in-app + email), never exposes
  // contact details, and counts repeats so support can spot serial rescheduling.
  app.post("/api/inspections/:applicationId/unavailable", { preHandler: app.authenticate }, async (req, reply) => {
    const { applicationId } = req.params as { applicationId: string };
    const { note } = z.object({ note: z.string().max(500).optional() }).parse(req.body ?? {});
    const user = (req as any).currentUser;
    const { application, listing, party } = await loadContext(applicationId, user._id.toString());
    if (party !== "poster") throw forbidden("Only the poster can report being unavailable");
    if (!application.slotId) throw badRequest("No inspection is scheduled for this application");

    // Revert the deposit: cash refund to withdrawable (not locked_to_reuse — the
    // customer didn't decline anything, the poster did) and reopen the slot so it
    // can be rebooked once the poster updates their availability. Only for a deposit
    // still sitting in `held` awaiting a decision — if the customer already chose
    // "proceed" or filed a dispute, their money has moved on and stays untouched.
    if (application.status === "awaiting_inspection") {
      await withTransaction(async (session) => {
        await lostQueueRefund(
          application.renterId,
          application.depositAmount,
          listing._id,
          listing.title,
          application._id,
          session
        );
      });
      application.status = "lost_queue_refunded";
      await application.save();

      const slotToFree = listing.inspectionSlots.find((s) => s._id.toString() === application.slotId?.toString());
      if (slotToFree && slotToFree.status === "booked") {
        slotToFree.status = "open";
        slotToFree.renterId = undefined;
        await listing.save();
      }
    }

    const updated = await ListingModel.findByIdAndUpdate(
      listing._id,
      { $inc: { inspectionUnavailableCount: 1 } },
      { new: true }
    );
    const count = updated?.inspectionUnavailableCount ?? 1;
    const slotLabel = application.slotLabel ?? "";
    const applicant = await UserModel.findById(application.renterId);
    const base = env.frontendUrl;
    const supportUrl = `${base}/support/new?listingId=${listing._id.toString()}`;
    const refunded = application.status === "lost_queue_refunded";

    if (applicant) {
      const mail = inspectionUnavailableApplicantEmail({
        name: applicant.name,
        listingTitle: listing.title,
        slotLabel,
        listingUrl: `${base}/listings/${listing._id.toString()}`,
        supportUrl,
        refunded,
      });
      await sendEmail({ to: applicant.email, subject: mail.subject, html: mail.html });
      await notify({
        userId: applicant._id,
        type: "inspection_unavailable",
        title: "Poster may not be available",
        message: `The poster of "${listing.title}" reported they may miss your inspection (${slotLabel}). Support has been notified.`,
        listingId: listing._id,
        applicationId: application._id,
      });
    }

    await notifyStaff({
      type: "inspection_unavailable",
      title: count >= 3 ? "Poster repeatedly unavailable" : "Poster unavailable for inspection",
      message: `${user.name} can't make "${listing.title}" (${slotLabel}). Reported ${count} time(s) on this listing.${note ? ` Note: ${note}` : ""}`,
      listingId: listing._id,
      applicationId: application._id,
    });
    const staff = await UserModel.find({ role: { $in: ["admin", "cs"] } }, { email: 1 });
    const staffMail = inspectionUnavailableStaffEmail({
      listingTitle: listing.title,
      posterName: user.name,
      slotLabel,
      unavailableCount: count,
      note,
    });
    await Promise.all(staff.map((s) => sendEmail({ to: s.email, subject: staffMail.subject, html: staffMail.html })));

    reply.send({
      success: true,
      unavailableCount: count,
      message:
        application.status === "lost_queue_refunded"
          ? "We've notified the customer and our team, and refunded their deposit to their withdrawable balance. To avoid rescheduling, update your available inspection dates — repeated rescheduling can lead to your listing being deactivated."
          : "We've notified the customer and our team. To avoid rescheduling, update your available inspection dates — repeated rescheduling can lead to your listing being deactivated.",
    });
  });

  // POST /api/inspections/:applicationId/feedback — the post-viewing checklist. The
  // shape depends on which side the caller is. Never moves money: deposit outcomes
  // still go through confirm-outcome / disputes; this records facts and alerts staff.
  app.post("/api/inspections/:applicationId/feedback", { preHandler: app.authenticate }, async (req, reply) => {
    const { applicationId } = req.params as { applicationId: string };
    const user = (req as any).currentUser;
    const { application, listing, party } = await loadContext(applicationId, user._id.toString());

    if (await InspectionFeedbackModel.exists({ applicationId: application._id, party })) {
      throw conflict("You've already submitted this checklist");
    }

    if (party === "poster") {
      const body = z
        .object({
          showedUp: z.boolean(),
          hasComplaint: z.boolean(),
          complaint: z.string().max(1000).optional(),
          applicantDecision: z.enum(["taking_it", "undecided", "not_taking_it"]),
          hasReservations: z.boolean(),
          reservations: z.string().max(1000).optional(),
          rating: z.number().int().min(1).max(5).optional(),
        })
        .parse(req.body);
      if (body.hasComplaint && !body.complaint?.trim()) {
        throw badRequest("Please state your complaint explicitly");
      }
      if (body.hasReservations && !body.reservations?.trim()) {
        throw badRequest("Please describe your reservations");
      }
      await InspectionFeedbackModel.create({
        applicationId: application._id,
        listingId: listing._id,
        userId: user._id,
        party,
        ...body,
        evidenceUrls: [],
        ratedUserId: application.renterId, // poster rates the applicant
      });
      if (body.hasComplaint || !body.showedUp) {
        await ComplaintModel.create({
          type: body.showedUp ? "Poster complaint about customer" : "No-show at scheduled inspection",
          filedById: user._id,
          filedByName: user.name,
          againstUserId: application.renterId,
          listingId: listing._id,
          applicationId: application._id,
          slotLabel: application.slotLabel,
          note: body.complaint?.trim() || "Customer did not show up for the scheduled inspection.",
        });
        await notifyStaff({
          type: "inspection_followup_due",
          title: body.showedUp ? "Poster complaint filed" : "Customer no-show reported",
          message: `"${listing.title}" — ${user.name} reported ${body.showedUp ? "a complaint" : "a no-show"}.`,
          listingId: listing._id,
          applicationId: application._id,
        });
      }
      return reply.send({ success: true });
    }

    const body = z
      .object({
        showedUp: z.boolean(),
        addressCorrect: z.boolean(),
        mismatchReason: z.string().max(1000).optional(),
        evidenceUrls: z.array(z.string()).max(10).optional(),
        hasReservations: z.boolean(),
        reservations: z.string().max(1000).optional(),
        rating: z.number().int().min(1).max(5).optional(),
      })
      .parse(req.body);
    const needsReason = !body.showedUp || !body.addressCorrect;
    if (needsReason && !body.mismatchReason?.trim()) {
      throw badRequest("Please give your reason");
    }
    // Evidence protects the deposit — required when the address didn't match the map.
    if (!body.addressCorrect && !body.evidenceUrls?.length) {
      throw badRequest("Please attach at least one photo or video as evidence");
    }
    if (body.hasReservations && !body.reservations?.trim()) {
      throw badRequest("Please describe your reservations");
    }
    await InspectionFeedbackModel.create({
      applicationId: application._id,
      listingId: listing._id,
      userId: user._id,
      party,
      ...body,
      evidenceUrls: body.evidenceUrls ?? [],
      ratedUserId: listing.occupantId, // applicant rates the poster/listing
    });
    if (needsReason) {
      await ComplaintModel.create({
        type: !body.addressCorrect ? "Address didn't match the listing map" : "Customer could not attend inspection",
        filedById: user._id,
        filedByName: user.name,
        againstUserId: listing.occupantId,
        listingId: listing._id,
        applicationId: application._id,
        slotLabel: application.slotLabel,
        note: `${body.mismatchReason!.trim()}${body.evidenceUrls?.length ? ` (${body.evidenceUrls.length} evidence file(s): ${body.evidenceUrls.join(", ")})` : ""}`,
      });
      await notifyStaff({
        type: "inspection_followup_due",
        title: !body.addressCorrect ? "Address mismatch reported" : "Customer couldn't attend",
        message: `"${listing.title}" — ${user.name} filed a report with ${body.evidenceUrls?.length ?? 0} evidence file(s).`,
        listingId: listing._id,
        applicationId: application._id,
      });
    }
    reply.send({ success: true });
  });
}
