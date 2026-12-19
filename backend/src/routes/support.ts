import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { SupportThreadModel, SUPPORT_CATEGORIES } from "../models/SupportThread.js";
import { ListingModel } from "../models/Listing.js";
import { ApplicationModel } from "../models/Application.js";
import { nextSeq } from "../models/Counter.js";
import { badRequest, notFound } from "../utils/errors.js";
import { UserModel } from "../models/User.js";
import {
  announceNewTicket,
  emailGuestConfirmation,
  newGuestToken,
  hashToken,
  tellStaffAboutCustomerReply,
} from "../services/supportService.js";

/** What a customer sees: no staff-only notes; staff replies carry the staff member's first name. */
function publicMessages(messages: { from: string; body: string; at: Date; byName?: string; internal?: boolean }[]) {
  return messages
    .filter((m) => !m.internal)
    .map((m) => ({ from: m.from, body: m.body, at: m.at, byName: m.from === "admin" ? (m.byName ?? "").split(" ")[0] || undefined : undefined }));
}

export default async function supportRoutes(app: FastifyInstance) {
  /*
   * Batch 17: the public contact form. Anyone can use it, signed in or not.
   *  - signed in: opens a normal ticket on their account;
   *  - not signed in: opens a "visitor" ticket. They get an email with a private
   *    link to read replies and answer, since they can't sign in.
   * Every new ticket notifies CS. Throttled per IP; a hidden "website" field catches bots.
   */
  app.post(
    "/api/support/contact",
    { preHandler: app.tryAuthenticate, config: { rateLimit: { max: 5, timeWindow: "1 hour" } } },
    async (req, reply) => {
      const body = z
        .object({
          name: z.string().trim().min(2, "Enter your name").max(80),
          email: z.string().trim().email("Enter a valid email address").max(120),
          phone: z.string().trim().max(20).optional().or(z.literal("")),
          category: z.enum(SUPPORT_CATEGORIES),
          message: z.string().trim().min(10, "Tell us a bit more (at least 10 characters)").max(4000),
          website: z.string().optional(), // honeypot: people never see or fill it
        })
        .parse(req.body);
      if (body.website) return reply.send({ success: true, ticketNumber: 0 }); // quietly drop bots

      const user = (req as any).currentUser;
      const ticketNumber = await nextSeq("support-ticket");
      const firstMessage = { from: "user" as const, body: body.message, at: new Date() };

      if (user) {
        const thread = await SupportThreadModel.create({
          userId: user._id,
          ticketNumber,
          name: user.name,
          category: body.category,
          status: "open",
          source: "account",
          messages: [firstMessage],
        });
        announceNewTicket(thread);
        return reply.send({ success: true, ticketNumber, id: thread._id.toString(), signedIn: true });
      }

      const email = body.email.toLowerCase();
      const matched = await UserModel.findOne({ email, deletedAt: { $exists: false } }, { _id: 1 });
      const token = newGuestToken();
      const thread = await SupportThreadModel.create({
        ticketNumber,
        name: body.name,
        category: body.category,
        status: "open",
        source: "contact_form",
        guest: { name: body.name, email, phone: body.phone || undefined },
        matchedUserId: matched?._id,
        guestTokenHash: hashToken(token),
        messages: [firstMessage],
      });
      announceNewTicket(thread);
      await emailGuestConfirmation(thread, token);
      reply.send({ success: true, ticketNumber, signedIn: false });
    }
  );

  /** Loads a visitor ticket from its private link, or 404s (never says which part was wrong). */
  async function guestThread(id: string, token: string | undefined) {
    if (!token || !/^[a-f0-9]{24}$/i.test(id)) throw notFound("Ticket not found");
    const thread = await SupportThreadModel.findOne({ _id: id, source: "contact_form", guestTokenHash: hashToken(token) });
    if (!thread) throw notFound("This link has expired or isn't right. Use the newest email we sent you.");
    return thread;
  }

  // GET /api/support/guest/:id?t= — a visitor reads their ticket from the emailed link.
  app.get("/api/support/guest/:id", async (req) => {
    const { id } = req.params as { id: string };
    const { t } = req.query as { t?: string };
    const thread = await guestThread(id, t);
    return {
      id: thread._id.toString(),
      ticketNumber: thread.ticketNumber,
      category: thread.category,
      status: thread.status,
      name: thread.guest?.name ?? thread.name,
      messages: publicMessages(thread.messages),
      createdAt: thread.createdAt,
    };
  });

  // POST /api/support/guest/:id/message { t, message } — a visitor replies.
  app.post(
    "/api/support/guest/:id/message",
    { config: { rateLimit: { max: 20, timeWindow: "1 hour" } } },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const { t, message } = z.object({ t: z.string().min(10), message: z.string().trim().min(1).max(4000) }).parse(req.body);
      const thread = await guestThread(id, t);
      if (thread.status === "closed") throw badRequest("This ticket is closed. Send a new message from the contact page.");
      thread.messages.push({ from: "user", body: message, at: new Date() });
      await thread.save();
      tellStaffAboutCustomerReply(thread, message);
      reply.send({ success: true });
    }
  );

  // POST /api/support/tickets { category, message, listingId? } — always opens a
  // NEW ticket with its own ticket number. Each issue is its own case — this is
  // deliberately not "continue whatever's open", so a payment question doesn't get
  // mixed into an already-open inspection ticket. If listingId is given, it must
  // actually belong to this user (either they posted it, or they applied to it) —
  // otherwise a ticket could reference a listing that isn't theirs.
  app.post("/api/support/tickets", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    const { category, message, listingId } = z
      .object({
        category: z.enum(SUPPORT_CATEGORIES),
        message: z.string().min(1),
        listingId: z.string().optional(),
      })
      .parse(req.body);

    if (listingId) {
      const listing = await ListingModel.findById(listingId);
      if (!listing) throw notFound("Listing not found");
      const isPoster = listing.occupantId.toString() === user._id.toString();
      const hasApplied = isPoster
        ? true
        : Boolean(await ApplicationModel.exists({ listingId, renterId: user._id }));
      if (!isPoster && !hasApplied) {
        throw badRequest("You can only attach a listing you posted or applied to");
      }
    }

    const ticketNumber = await nextSeq("support-ticket");
    const thread = await SupportThreadModel.create({
      userId: user._id,
      ticketNumber,
      name: user.name,
      category,
      relatedListingId: listingId,
      status: "open",
      messages: [{ from: "user", body: message, at: new Date() }],
    });
    announceNewTicket(thread); // batch 17: CS used to find out only by checking the inbox
    reply.send({ success: true, id: thread._id.toString(), ticketNumber: thread.ticketNumber });
  });

  // POST /api/support/tickets/:id/message { message } — reply on an existing,
  // still-open ticket the user owns.
  app.post("/api/support/tickets/:id/message", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    const { id } = req.params as { id: string };
    const { message } = z.object({ message: z.string().min(1) }).parse(req.body);

    const thread = await SupportThreadModel.findOne({ _id: id, userId: user._id });
    if (!thread) throw notFound("Ticket not found");
    if (thread.status === "closed") throw badRequest("This ticket is closed — open a new one instead");

    thread.messages.push({ from: "user", body: message, at: new Date() });
    await thread.save();
    tellStaffAboutCustomerReply(thread, message);
    reply.send({ success: true });
  });

  // GET /api/support/tickets — every ticket this user has ever opened, newest first.
  app.get("/api/support/tickets", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    const threads = await SupportThreadModel.find({ userId: user._id }).sort({ updatedAt: -1 });
    const listingIds = threads.map((t) => t.relatedListingId).filter(Boolean);
    const listings = await ListingModel.find({ _id: { $in: listingIds } }, { title: 1 });
    const titleById = new Map(listings.map((l) => [l._id.toString(), l.title]));

    return threads.map((t) => ({
      id: t._id.toString(),
      ticketNumber: t.ticketNumber,
      category: t.category,
      status: t.status,
      relatedListingId: t.relatedListingId?.toString(),
      relatedListingTitle: t.relatedListingId ? titleById.get(t.relatedListingId.toString()) : undefined,
      lastMessage: publicMessages(t.messages).slice(-1)[0]?.body ?? "",
      updatedAt: t.updatedAt,
      createdAt: t.createdAt,
    }));
  });

  // GET /api/support/tickets/:id — full detail + message history for one of the user's own tickets.
  app.get("/api/support/tickets/:id", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    const { id } = req.params as { id: string };
    const thread = await SupportThreadModel.findOne({ _id: id, userId: user._id });
    if (!thread) throw notFound("Ticket not found");
    const listing = thread.relatedListingId
      ? await ListingModel.findById(thread.relatedListingId, { title: 1 })
      : null;
    return {
      id: thread._id.toString(),
      ticketNumber: thread.ticketNumber,
      category: thread.category,
      status: thread.status,
      relatedListingId: thread.relatedListingId?.toString(),
      relatedListingTitle: listing?.title,
      messages: publicMessages(thread.messages),
      assignedToName: thread.assignedToName,
      createdAt: thread.createdAt,
    };
  });

  // GET /api/support/my-listings-for-ticket — candidate listings to attach to a new
  // ticket: ones this user posted (if occupant) union ones they've applied to (if
  // renter). Kept as one endpoint so the frontend doesn't need role-branching logic.
  app.get("/api/support/my-listings-for-ticket", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    const [posted, appliedTo] = await Promise.all([
      ListingModel.find({ occupantId: user._id }, { title: 1, status: 1 }),
      ApplicationModel.find({ renterId: user._id }, { listingId: 1 }),
    ]);
    const appliedListings = await ListingModel.find(
      { _id: { $in: appliedTo.map((a) => a.listingId) } },
      { title: 1, status: 1 }
    );
    const seen = new Set<string>();
    const all = [...posted, ...appliedListings].filter((l) => {
      const id = l._id.toString();
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    return all.map((l) => ({ id: l._id.toString(), title: l.title, status: l.status }));
  });
}
