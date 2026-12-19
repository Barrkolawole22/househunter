import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { SupportThreadModel, SUPPORT_CATEGORIES, type ISupportThread } from "../../models/SupportThread.js";
import { UserModel } from "../../models/User.js";
import { ListingModel } from "../../models/Listing.js";
import { badRequest, forbidden, notFound } from "../../utils/errors.js";
import { assertCanAct, tellCustomerAboutReply, announceEscalation } from "../../services/supportService.js";

/**
 * Staff support inbox (admin + CS). Batch 17 adds:
 *  - visitor tickets from the public contact form (no account);
 *  - an assignee: the first staff member to take or answer a ticket. Their name shows
 *    on it; other CS can read it but not reply, close or escalate it. Admins can
 *    always act, and can take a ticket over;
 *  - staff names on replies, and staff-only notes the customer never sees;
 *  - escalation to the admin team or the technical team.
 */
export default async function adminSupportRoutes(app: FastifyInstance) {
  const guard = { preHandler: [app.authenticate, app.requireRole("admin", "cs")] };
  const adminOnly = { preHandler: [app.authenticate, app.requireRole("admin")] };

  async function load(id: string) {
    if (!/^[a-f0-9]{24}$/i.test(id)) throw notFound("Support thread not found");
    const thread = await SupportThreadModel.findById(id);
    if (!thread) throw notFound("Support thread not found");
    return thread;
  }

  // GET /api/admin/support/threads?status=open|closed&category=&source=account|contact_form
  //   &view=all|mine|unassigned|escalated
  app.get("/api/admin/support/threads", guard, async (req) => {
    const q = z
      .object({
        status: z.enum(["open", "closed"]).default("open"),
        category: z.enum(SUPPORT_CATEGORIES).optional(),
        source: z.enum(["account", "contact_form"]).optional(),
        view: z.enum(["all", "mine", "unassigned", "escalated"]).default("all"),
      })
      .parse(req.query);
    const staff = (req as any).currentUser;
    const filter: Record<string, unknown> = { status: q.status };
    if (q.category) filter.category = q.category;
    if (q.source === "contact_form") filter.source = "contact_form";
    if (q.source === "account") filter.source = { $ne: "contact_form" };
    if (q.view === "mine") filter.assignedTo = staff._id;
    if (q.view === "unassigned") filter.assignedTo = { $exists: false };
    if (q.view === "escalated") filter["escalation.status"] = "open";
    const threads = await SupportThreadModel.find(filter).sort({ updatedAt: -1 }).limit(300);

    const userIds = threads.flatMap((t) => [t.userId, t.matchedUserId]).filter(Boolean);
    const requesters = await UserModel.find({ _id: { $in: userIds } }, { name: 1, email: 1, phone: 1, role: 1 });
    const requesterById = new Map(requesters.map((r) => [r._id.toString(), r]));
    const listingIds = threads.map((t) => t.relatedListingId).filter(Boolean);
    const listings = await ListingModel.find({ _id: { $in: listingIds } }, { title: 1 });
    const titleById = new Map(listings.map((l) => [l._id.toString(), l.title]));

    return threads.map((t) => {
      const requester = t.userId ? requesterById.get(t.userId.toString()) : undefined;
      const matched = t.matchedUserId ? requesterById.get(t.matchedUserId.toString()) : undefined;
      const isGuest = t.source === "contact_form";
      return {
        id: t._id.toString(),
        ticketNumber: t.ticketNumber,
        name: t.name,
        email: isGuest ? t.guest?.email ?? "" : requester?.email ?? "",
        phone: isGuest ? t.guest?.phone ?? "" : requester?.phone ?? "",
        requesterRole: isGuest ? "visitor" : requester?.role ?? "",
        source: t.source ?? "account",
        matchedAccount: matched ? { id: matched._id.toString(), name: matched.name } : undefined,
        category: t.category,
        relatedListingId: t.relatedListingId?.toString(),
        relatedListingTitle: t.relatedListingId ? titleById.get(t.relatedListingId.toString()) : undefined,
        status: t.status,
        assignedToId: t.assignedTo?.toString(),
        assignedToName: t.assignedToName,
        assignedAt: t.assignedAt,
        escalation: t.escalation?.to ? t.escalation : undefined,
        canAct: staff.role === "admin" || !t.assignedTo || t.assignedTo.toString() === staff._id.toString(),
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        messages: t.messages,
      };
    });
  });

  // POST /api/admin/support/threads/:id/claim { takeOver? } — "I'll handle this".
  // CS can take an unassigned ticket. Admins can take over one someone else has.
  app.post("/api/admin/support/threads/:id/claim", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { takeOver } = z.object({ takeOver: z.boolean().optional() }).parse(req.body ?? {});
    const staff = (req as any).currentUser;
    const thread = await load(id);
    let note: Record<string, unknown> | undefined;
    if (thread.assignedTo && thread.assignedTo.toString() !== staff._id.toString()) {
      if (staff.role !== "admin") throw forbidden(`${thread.assignedToName} is already handling this ticket`);
      if (!takeOver) throw badRequest(`${thread.assignedToName} is handling this. Use "Take over" to move it to you.`);
      note = { from: "admin", body: `${staff.name} took over this ticket from ${thread.assignedToName}.`, at: new Date(), byId: staff._id, byName: staff.name, internal: true };
    }
    // Conditional write so two people clicking "Take" at once can't both get it.
    const condition = takeOver && staff.role === "admin" ? {} : { $or: [{ assignedTo: { $exists: false } }, { assignedTo: staff._id }] };
    const updated = await SupportThreadModel.findOneAndUpdate(
      { _id: thread._id, ...condition },
      { $set: { assignedTo: staff._id, assignedToName: staff.name, assignedAt: new Date() }, ...(note ? { $push: { messages: note } } : {}) },
      { new: true }
    );
    if (!updated) throw badRequest("Someone else just took this ticket. Refresh to see who.");
    reply.send({ success: true });
  });

  // POST /api/admin/support/threads/:id/release — hand it back to the queue.
  app.post("/api/admin/support/threads/:id/release", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const staff = (req as any).currentUser;
    const thread = await load(id);
    assertCanAct(thread, staff);
    await SupportThreadModel.updateOne({ _id: thread._id }, { $unset: { assignedTo: "", assignedToName: "", assignedAt: "" } });
    reply.send({ success: true });
  });

  /** Acting on an unassigned ticket makes it yours. */
  async function takeIfUnassigned(thread: ISupportThread, staff: any) {
    if (thread.assignedTo) return;
    await SupportThreadModel.updateOne(
      { _id: thread._id, assignedTo: { $exists: false } },
      { $set: { assignedTo: staff._id, assignedToName: staff.name, assignedAt: new Date() } }
    );
  }

  // POST /api/admin/support/threads/:id/reply { message } — the customer is told by
  // email (and in the app if they have an account).
  app.post("/api/admin/support/threads/:id/reply", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { message } = z.object({ message: z.string().trim().min(1).max(4000) }).parse(req.body);
    const staff = (req as any).currentUser;
    const thread = await load(id);
    assertCanAct(thread, staff);
    if (thread.status === "closed") throw badRequest("This ticket is closed");
    await takeIfUnassigned(thread, staff);
    thread.messages.push({ from: "admin", body: message, at: new Date(), byId: staff._id, byName: staff.name });
    await thread.save();
    void tellCustomerAboutReply(thread, staff.name, message).catch((err) => console.error("[support] reply notice failed", err));
    reply.send({ success: true });
  });

  // POST /api/admin/support/threads/:id/note { message } — staff-only note.
  app.post("/api/admin/support/threads/:id/note", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { message } = z.object({ message: z.string().trim().min(1).max(2000) }).parse(req.body);
    const staff = (req as any).currentUser;
    const thread = await load(id);
    assertCanAct(thread, staff);
    thread.messages.push({ from: "admin", body: message, at: new Date(), byId: staff._id, byName: staff.name, internal: true });
    await thread.save();
    reply.send({ success: true });
  });

  // POST /api/admin/support/threads/:id/close
  app.post("/api/admin/support/threads/:id/close", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const staff = (req as any).currentUser;
    const thread = await load(id);
    assertCanAct(thread, staff);
    if (thread.escalation?.status === "open" && staff.role !== "admin") {
      throw badRequest("This ticket is escalated. An admin closes it once the escalation is resolved.");
    }
    await takeIfUnassigned(thread, staff);
    await SupportThreadModel.updateOne({ _id: thread._id }, { $set: { status: "closed" } });
    reply.send({ success: true });
  });

  // POST /api/admin/support/threads/:id/reopen — admins can reopen a closed ticket.
  app.post("/api/admin/support/threads/:id/reopen", adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    const thread = await load(id);
    await SupportThreadModel.updateOne({ _id: thread._id }, { $set: { status: "open" } });
    reply.send({ success: true });
  });

  // POST /api/admin/support/threads/:id/escalate { to: "admin" | "technical", note }
  // "admin": needs a decision CS can't make (refunds, account closure, policy).
  // "technical": something in the app is broken. Admins are notified; technical
  // escalations are also emailed to TECH_ALERT_EMAIL if it's set.
  app.post("/api/admin/support/threads/:id/escalate", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { to, note } = z
      .object({ to: z.enum(["admin", "technical"]), note: z.string().trim().min(10, "Explain what's needed (at least 10 characters)").max(2000) })
      .parse(req.body);
    const staff = (req as any).currentUser;
    const thread = await load(id);
    assertCanAct(thread, staff);
    if (thread.escalation?.status === "open") throw badRequest(`Already escalated to the ${thread.escalation.to} team`);
    await takeIfUnassigned(thread, staff);
    thread.escalation = { to, note, byId: staff._id, byName: staff.name, at: new Date(), status: "open" };
    thread.messages.push({
      from: "admin",
      body: `Escalated to the ${to === "technical" ? "technical" : "admin"} team: ${note}`,
      at: new Date(),
      byId: staff._id,
      byName: staff.name,
      internal: true,
    });
    await thread.save();
    void announceEscalation(thread, to, staff.name, note).catch(() => {});
    reply.send({ success: true });
  });

  // POST /api/admin/support/threads/:id/escalation/resolve { note } — admin only.
  app.post("/api/admin/support/threads/:id/escalation/resolve", adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { note } = z.object({ note: z.string().trim().min(3).max(2000) }).parse(req.body);
    const staff = (req as any).currentUser;
    const thread = await load(id);
    if (thread.escalation?.status !== "open") throw badRequest("This ticket has no open escalation");
    thread.escalation.status = "resolved";
    thread.escalation.resolvedByName = staff.name;
    thread.escalation.resolvedAt = new Date();
    thread.escalation.resolutionNote = note;
    thread.messages.push({ from: "admin", body: `Escalation resolved: ${note}`, at: new Date(), byId: staff._id, byName: staff.name, internal: true });
    thread.markModified("escalation");
    await thread.save();
    reply.send({ success: true });
  });
}
