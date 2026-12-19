import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { DisputeModel } from "../../models/Dispute.js";
import { ComplaintModel } from "../../models/Complaint.js";
import { UserModel } from "../../models/User.js";
import { SupportThreadModel } from "../../models/SupportThread.js";
import { toDisputeDTO, toComplaintDTO } from "../../utils/dto.js";
import { resolveDispute } from "../../services/disputeService.js";
import { notFound, badRequest } from "../../utils/errors.js";

export default async function adminDisputesRoutes(app: FastifyInstance) {
  const guard = { preHandler: [app.authenticate, app.requireRole("admin")] };

  // GET /api/admin/disputes
  app.get("/api/admin/disputes", guard, async () => {
    const [disputes, complaints] = await Promise.all([
      DisputeModel.find({ status: { $ne: "approved" } }).sort({ submittedAt: -1 }),
      ComplaintModel.find({ status: "open" }).sort({ createdAt: -1 }),
    ]);
    return {
      disputes: disputes.map(toDisputeDTO),
      complaints: complaints.map(toComplaintDTO),
    };
  });

  // POST /api/admin/disputes/:id/resolve { action, note? }
  app.post("/api/admin/disputes/:id/resolve", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = z
      .object({
        action: z.enum(["approve", "deny", "request_more_evidence"]),
        note: z.string().optional(),
      })
      .parse(req.body);
    const admin = (req as any).currentUser;
    await resolveDispute(id, admin._id.toString(), body.action, body.note);
    reply.send({ success: true });
  });

  // POST /api/admin/complaints/:id/dismiss
  app.post("/api/admin/complaints/:id/dismiss", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const complaint = await ComplaintModel.findByIdAndUpdate(id, { $set: { status: "dismissed" } });
    if (!complaint) throw notFound("Complaint not found");
    reply.send({ success: true });
  });

  // POST /api/admin/complaints/:id/message { message } — opens or continues a support
  // thread with the renter the complaint is against, and posts an admin message into it.
  // Surfaces in the same admin Support Inbox (GET /api/admin/support/threads).
  app.post("/api/admin/complaints/:id/message", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { message } = z.object({ message: z.string().min(1) }).parse(req.body);
    const complaint = await ComplaintModel.findById(id);
    if (!complaint) throw notFound("Complaint not found");
    if (!complaint.againstUserId) throw badRequest("This complaint has no renter to message");

    const renter = await UserModel.findById(complaint.againstUserId);
    if (!renter) throw notFound("Renter not found");

    const thread = await SupportThreadModel.findOneAndUpdate(
      { userId: renter._id, status: "open" },
      { $setOnInsert: { userId: renter._id, name: renter.name }, $set: { status: "open" } },
      { upsert: true, new: true }
    );
    thread.messages.push({ from: "admin", body: message, at: new Date() });
    await thread.save();
    reply.send({ success: true, threadId: thread._id.toString() });
  });

  // POST /api/admin/complaints/:id/flag-renter — flags the renter's account and closes the complaint.
  app.post("/api/admin/complaints/:id/flag-renter", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = z.object({ reason: z.string().min(1) }).parse(req.body);
    const complaint = await ComplaintModel.findById(id);
    if (!complaint) throw notFound("Complaint not found");

    const targetUserId = complaint.againstUserId ?? complaint.filedById;
    await UserModel.findByIdAndUpdate(targetUserId, { $push: { flags: body.reason } });
    complaint.status = "flagged";
    await complaint.save();
    reply.send({ success: true });
  });

  // POST /api/admin/applications/:id/forfeit { reasonCode } — anti-circumvention rule
  // (doc §9): admin-actioned state transition based on a report, not auto-detected.
  app.post("/api/admin/applications/:id/forfeit", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = z.object({ reasonCode: z.string().min(1) }).parse(req.body);
    const { ApplicationModel } = await import("../../models/Application.js");
    const { ListingModel } = await import("../../models/Listing.js");
    const { forfeitToLockedToReuse } = await import("../../services/walletService.js");

    const application = await ApplicationModel.findById(id);
    if (!application) throw notFound("Application not found");
    const listing = await ListingModel.findById(application.listingId);
    if (!listing) throw notFound("Listing not found");

    await forfeitToLockedToReuse(
      application.renterId,
      application.depositAmount,
      listing._id,
      listing.title,
      application._id
    );
    application.status = "forfeited";
    application.disposition = {
      proceed: false,
      reason: body.reasonCode,
      tier: null,
      evidenceUrls: [],
      decidedAt: new Date(),
    };
    await application.save();
    reply.send({ success: true });
  });
}
