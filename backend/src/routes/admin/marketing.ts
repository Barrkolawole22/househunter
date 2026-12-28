import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { MarketingCampaignModel, AUDIENCES } from "../../models/MarketingCampaign.js";
import { countAudience, renderCampaign, safeCtaUrl, unsubscribeUrl } from "../../services/marketing.js";
import { sendEmail } from "../../services/email.js";
import { env } from "../../config/env.js";
import { badRequest, notFound } from "../../utils/errors.js";

/** Batch 17: marketing emails. Admin only; every action is in the audit log. */
export default async function adminMarketingRoutes(app: FastifyInstance) {
  const guard = { preHandler: [app.authenticate, app.requireRole("admin")] };
  const signUnsub = (userId: string) => app.jwt.sign({ sub: userId, purpose: "unsubscribe" }, { expiresIn: "3650d" });

  const campaignBody = z.object({
    name: z.string().trim().min(2).max(80),
    subject: z.string().trim().min(3).max(120),
    preheader: z.string().trim().max(140).optional().or(z.literal("")),
    heading: z.string().trim().max(120).optional().or(z.literal("")),
    body: z.string().trim().min(10).max(10_000),
    ctaLabel: z.string().trim().max(40).optional().or(z.literal("")),
    ctaUrl: z.string().trim().max(500).optional().or(z.literal("")),
    audience: z.enum(AUDIENCES),
    state: z.string().trim().max(60).optional().or(z.literal("")),
  });
  function validate(b: z.infer<typeof campaignBody>) {
    if (b.ctaLabel && !safeCtaUrl(b.ctaUrl)) throw badRequest("The button link must start with https:// or / (a page on GoodNeighbour)");
    if (b.audience === "state" && !b.state) throw badRequest("Choose a state for this audience");
  }

  const toDTO = (c: any) => ({
    id: c._id.toString(),
    name: c.name,
    subject: c.subject,
    preheader: c.preheader ?? "",
    heading: c.heading ?? "",
    body: c.body,
    ctaLabel: c.ctaLabel ?? "",
    ctaUrl: c.ctaUrl ?? "",
    audience: c.audience,
    state: c.state ?? "",
    status: c.status,
    total: c.total,
    sent: c.sent,
    failed: c.failed,
    createdByName: c.createdByName,
    startedAt: c.startedAt,
    finishedAt: c.finishedAt,
    lastError: c.lastError,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  });

  app.get("/api/admin/marketing/campaigns", guard, async () => {
    const rows = await MarketingCampaignModel.find().sort({ createdAt: -1 }).limit(100);
    return {
      campaigns: rows.map(toDTO),
      settings: { perMinute: env.marketingPerMinute, dailyLimit: env.marketingDailyLimit, smtpConfigured: Boolean(env.smtpHost) },
    };
  });

  app.get("/api/admin/marketing/audience-count", guard, async (req) => {
    const q = z.object({ audience: z.enum(AUDIENCES), state: z.string().max(60).optional() }).parse(req.query);
    return { count: await countAudience(q.audience, q.state || undefined) };
  });

  app.post("/api/admin/marketing/campaigns", guard, async (req) => {
    const b = campaignBody.parse(req.body);
    validate(b);
    const admin = (req as any).currentUser;
    const c = await MarketingCampaignModel.create({ ...b, createdBy: admin._id, createdByName: admin.name, status: "draft" });
    return toDTO(c);
  });

  app.patch("/api/admin/marketing/campaigns/:id", guard, async (req) => {
    const { id } = req.params as { id: string };
    const b = campaignBody.parse(req.body);
    validate(b);
    const c = await MarketingCampaignModel.findOneAndUpdate({ _id: id, status: "draft" }, { $set: b }, { new: true });
    if (!c) throw badRequest("Only drafts can be edited");
    return toDTO(c);
  });

  app.delete("/api/admin/marketing/campaigns/:id", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const r = await MarketingCampaignModel.deleteOne({ _id: id, status: "draft" });
    if (!r.deletedCount) throw badRequest("Only drafts can be deleted");
    reply.send({ success: true });
  });

  // POST /api/admin/marketing/preview { ...campaign } — the email as it will look.
  app.post("/api/admin/marketing/preview", guard, async (req) => {
    const b = campaignBody.partial({ name: true, audience: true }).parse(req.body);
    const admin = (req as any).currentUser;
    const { fullHtml } = renderCampaign(
      { subject: b.subject ?? "Preview", preheader: b.preheader, heading: b.heading, body: b.body ?? "", ctaLabel: b.ctaLabel, ctaUrl: b.ctaUrl },
      (admin.name ?? "").split(" ")[0] || "there",
      unsubscribeUrl("preview")
    );
    return { html: fullHtml };
  });

  // POST /api/admin/marketing/campaigns/:id/test — sends it to you only.
  app.post("/api/admin/marketing/campaigns/:id/test", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const c = await MarketingCampaignModel.findById(id);
    if (!c) throw notFound("Campaign not found");
    const admin = (req as any).currentUser;
    const unsub = unsubscribeUrl(signUnsub(admin._id.toString()));
    const { fullHtml } = renderCampaign(c, (admin.name ?? "").split(" ")[0] || "there", unsub);
    const ok = await sendEmail({ to: admin.email, subject: `[Test] ${c.subject}`, html: fullHtml, kind: "marketing", unsubscribeUrl: unsub });
    if (!ok) throw badRequest("The test email couldn't be sent. Check the SMTP settings in backend/.env.");
    reply.send({ success: true, to: admin.email, smtpConfigured: Boolean(env.smtpHost) });
  });

  // POST /api/admin/marketing/campaigns/:id/send { confirmCount } — starts sending.
  // confirmCount must match the current audience size, so nobody sends to "everyone"
  // by accident after the audience changed.
  app.post("/api/admin/marketing/campaigns/:id/send", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { confirmCount } = z.object({ confirmCount: z.number().int().min(0) }).parse(req.body);
    const c = await MarketingCampaignModel.findById(id);
    if (!c) throw notFound("Campaign not found");
    if (c.status !== "draft") throw badRequest("This campaign has already been sent or started");
    const total = await countAudience(c.audience, c.state);
    if (total === 0) throw badRequest("Nobody is in this audience");
    if (total !== confirmCount) throw badRequest(`The audience is now ${total} people. Check and confirm again.`);
    const started = await MarketingCampaignModel.findOneAndUpdate(
      { _id: id, status: "draft" },
      { $set: { status: "sending", total, startedAt: new Date(), sent: 0, failed: 0 }, $unset: { cursor: "" } },
      { new: true }
    );
    if (!started) throw badRequest("This campaign has already been started");
    reply.send({ success: true, total, runsHere: env.runScheduledJobs });
  });

  app.post("/api/admin/marketing/campaigns/:id/pause", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const c = await MarketingCampaignModel.findOneAndUpdate({ _id: id, status: "sending" }, { $set: { status: "paused", lastError: "Paused by an admin" } });
    if (!c) throw badRequest("Only a campaign that's sending can be paused");
    reply.send({ success: true });
  });

  app.post("/api/admin/marketing/campaigns/:id/resume", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const c = await MarketingCampaignModel.findOneAndUpdate({ _id: id, status: "paused" }, { $set: { status: "sending" }, $unset: { lastError: "" } });
    if (!c) throw badRequest("Only a paused campaign can be resumed");
    reply.send({ success: true });
  });

  app.post("/api/admin/marketing/campaigns/:id/cancel", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const c = await MarketingCampaignModel.findOneAndUpdate(
      { _id: id, status: { $in: ["sending", "paused"] } },
      { $set: { status: "cancelled", finishedAt: new Date() } }
    );
    if (!c) throw badRequest("Only a campaign that's sending or paused can be cancelled");
    reply.send({ success: true });
  });
}
