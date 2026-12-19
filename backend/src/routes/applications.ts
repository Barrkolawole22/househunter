import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ApplicationModel } from "../models/Application.js";
import { ComplaintModel } from "../models/Complaint.js";
import { toApplicationDTO } from "../utils/dto.js";
import { confirmInspectionOutcome, acceptApplication } from "../services/applicationService.js";
import { saveUpload } from "../services/fileStorage.js";
import { validateUpload } from "../utils/fileValidation.js";
import { notFound, badRequest } from "../utils/errors.js";

export default async function applicationsRoutes(app: FastifyInstance) {
  // GET /api/applications/:id
  app.get("/api/applications/:id", { preHandler: app.authenticate }, async (req) => {
    const { id } = req.params as { id: string };
    const application = await ApplicationModel.findById(id);
    if (!application) throw notFound("Application not found");
    return toApplicationDTO(application);
  });

  // POST /api/applications/:id/evidence — multipart file upload for Tier 1 dispute
  // evidence (photo/video of the fault claimed in confirm-outcome). Returns a URL
  // to pass into confirm-outcome's evidenceUrls.
  app.post("/api/applications/:id/evidence", { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = (req as any).currentUser;
    const application = await ApplicationModel.findOne({ _id: id, renterId: user._id });
    if (!application) throw notFound("Application not found");

    const file = await req.file();
    if (!file) throw badRequest("A file is required");
    const buffer = await file.toBuffer();
    // Evidence may be a photo/PDF (15MB) or a short video (50MB, MP4/MOV/WebM).
    const isVideo =
      (buffer.length > 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp") ||
      (buffer.length > 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3);
    if (isVideo) validateUpload(buffer, { maxBytes: 50 * 1024 * 1024, kind: "video" });
    else validateUpload(buffer, { maxBytes: 15 * 1024 * 1024, kind: "document" });

    const url = await saveUpload("dispute-evidence", file.filename, buffer);
    reply.send({ success: true, url });
  });

  // POST /api/applications/:id/confirm-outcome { proceed, reason?, evidenceUrls? }
  app.post(
    "/api/applications/:id/confirm-outcome",
    { preHandler: app.authenticate },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const body = z
        .object({
          proceed: z.boolean(),
          reason: z.string().optional(),
          evidenceUrls: z.array(z.string()).optional(),
        })
        .parse(req.body);
      const user = (req as any).currentUser;
      const { resultingStatus } = await confirmInspectionOutcome(id, user._id.toString(), body);
      reply.send({ success: true, resultingStatus });
    }
  );

  // POST /api/applications/:id/accept — atomic acceptance (doc §6).
  app.post("/api/applications/:id/accept", { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const application = await ApplicationModel.findById(id);
    if (!application) throw notFound("Application not found");
    const user = (req as any).currentUser;
    const { listing } = await acceptApplication(
      application.listingId.toString(),
      id,
      user._id.toString()
    );
    reply.send({ success: true, listingStatus: listing.status });
  });

  // POST /api/applications/:applicantId/occupant-confirm { showedUp, complaint?, note? }
  app.post(
    "/api/applications/:applicantId/occupant-confirm",
    { preHandler: app.authenticate },
    async (req, reply) => {
      const { applicantId } = req.params as { applicantId: string };
      const body = z
        .object({
          showedUp: z.enum(["yes", "no", "rescheduled"]),
          complaint: z.boolean().optional(),
          note: z.string().optional(),
        })
        .parse(req.body);

      const application = await ApplicationModel.findById(applicantId);
      if (!application) throw notFound("Application not found");
      const user = (req as any).currentUser;

      if (body.complaint) {
        await ComplaintModel.create({
          type: body.showedUp === "no" ? "No-show at scheduled inspection" : "Occupant complaint",
          filedById: user._id,
          filedByName: user.name,
          againstUserId: application.renterId,
          listingId: application.listingId,
          applicationId: application._id,
          slotLabel: application.slotLabel,
          note: body.note ?? "",
        });
      }
      reply.send({ success: true });
    }
  );

  // POST /api/applications/:id/confirm-handover { landlordIntro, handoverSupport } — the
  // accepting Renter's two confirmations that gate the Occupant's incentive payout (doc §10).
  app.post(
    "/api/applications/:id/confirm-handover",
    { preHandler: app.authenticate },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const body = z
        .object({ landlordIntro: z.boolean(), handoverSupport: z.boolean() })
        .parse(req.body);
      const user = (req as any).currentUser;
      const application = await ApplicationModel.findOne({ _id: id, renterId: user._id });
      if (!application) throw notFound("Application not found");

      const { OccupantPayoutModel } = await import("../models/Misc.js");
      const payout = await OccupantPayoutModel.findOneAndUpdate(
        { applicationId: application._id },
        {
          $set: {
            landlordIntroConfirmed: body.landlordIntro,
            handoverSupportConfirmed: body.handoverSupport,
            status: body.landlordIntro && body.handoverSupport ? "payable" : "held",
          },
        },
        { new: true }
      );
      if (!payout) throw notFound("No occupant payout is pending for this application");
      reply.send({ success: true, status: payout.status });
    }
  );

  // GET /api/applications/payouts — the logged-in occupant's own incentive payouts
  // across every listing they've posted, so they have visibility into held/payable/paid
  // status instead of finding out only when money does or doesn't show up.
  app.get("/api/applications/payouts", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    const { OccupantPayoutModel } = await import("../models/Misc.js");
    const payouts = await OccupantPayoutModel.find({ occupantId: user._id }).sort({ createdAt: -1 });
    return payouts.map((p) => ({
      id: p._id.toString(),
      applicationId: p.applicationId.toString(),
      listingTitle: p.listingTitle,
      amount: p.amount,
      landlordIntroConfirmed: p.landlordIntroConfirmed,
      handoverSupportConfirmed: p.handoverSupportConfirmed,
      status: p.status,
      appealStatus: p.appealStatus,
    }));
  });

  // POST /api/applications/:id/appeal-payout { note } — B2: lets the occupant flag that
  // a renter is withholding handover confirmation without a documented reason, for admin
  // review. Doesn't release the payout itself — only an admin override
  // (POST /api/admin/payments/occupant-payouts/:id/override-release) can do that.
  app.post(
    "/api/applications/:id/appeal-payout",
    { preHandler: app.authenticate },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const { note } = z.object({ note: z.string().min(1) }).parse(req.body);
      const user = (req as any).currentUser;
      const application = await ApplicationModel.findById(id);
      if (!application) throw notFound("Application not found");

      const { OccupantPayoutModel } = await import("../models/Misc.js");
      const payout = await OccupantPayoutModel.findOneAndUpdate(
        { applicationId: application._id, occupantId: user._id, status: "held" },
        { $set: { appealStatus: "pending", appealNote: note, appealedAt: new Date() } },
        { new: true }
      );
      if (!payout) throw notFound("No held payout found for this occupant on this application");
      reply.send({ success: true });
    }
  );
}
