import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { MessageModel } from "../models/Message.js";
import { UserModel } from "../models/User.js";
import { ApplicationModel } from "../models/Application.js";
import { ListingModel } from "../models/Listing.js";
import { loadContext } from "./inspections.js";
import { notify, notifyStaff } from "../services/notificationService.js";
import { sendEmail, newMessageEmail } from "../services/email.js";
import { env } from "../config/env.js";
import { publishChatEvent, subscribeChat, onChatShutdown } from "../services/chatEvents.js";

// Don't email the recipient again for this thread within this window — otherwise an
// active back-and-forth conversation would send one email per message. The in-app
// notification + unread badge still updates on every message regardless.
const MESSAGE_EMAIL_COOLDOWN_MS = 30 * 60_000;

// Lightweight abuse-keyword filter: not a censor (messages always send), just a flag
// for staff to review — a real profanity/abuse classifier is a separate, larger piece
// of work than fits an in-app chat MVP. Kept deliberately short and conservative to
// avoid false positives on ordinary rental conversation.
const FLAG_PATTERNS = [/\bidiot\b/i, /\bstupid\b/i, /\bfraud(ster)?\b/i, /\bscam(mer)?\b/i, /\bthief\b/i];

export default async function messagesRoutes(app: FastifyInstance) {
  // GET /api/inspections/threads — every chat thread this user is part of (as poster
  // or as applicant), newest activity first, with a preview of the last message and
  // a per-thread unread count. Backs the dedicated Messages tab/inbox on the
  // frontend, same eligibility rule as loadContext: one thread per application,
  // whether or not a message has been sent on it yet.
  app.get("/api/inspections/threads", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    await MessageModel.updateMany(
      { recipientId: user._id, deliveredAt: { $exists: false } },
      { $set: { deliveredAt: new Date() } }
    );

    const asApplicant = await ApplicationModel.find({ renterId: user._id });
    const myListingIds = await ListingModel.find({ occupantId: user._id }, { _id: 1 }).then((rows) =>
      rows.map((r) => r._id)
    );
    const asPoster = await ApplicationModel.find({ listingId: { $in: myListingIds } });

    const seen = new Set<string>();
    const applications = [...asApplicant, ...asPoster].filter((a) => {
      const key = a._id.toString();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const threads = await Promise.all(
      applications.map(async (application) => {
        const listing = await ListingModel.findById(application.listingId);
        if (!listing) return null;
        const isPoster = listing.occupantId.toString() === user._id.toString();
        const otherUserId = isPoster ? application.renterId : listing.occupantId;
        const [otherUser, lastMessage, unreadCount] = await Promise.all([
          UserModel.findById(otherUserId, { name: 1 }),
          MessageModel.findOne({ applicationId: application._id }).sort({ createdAt: -1 }),
          MessageModel.countDocuments({
            applicationId: application._id,
            recipientId: user._id,
            readAt: { $exists: false },
          }),
        ]);
        const activityAt = lastMessage?.createdAt ?? application.createdAt;
        return {
          applicationId: application._id.toString(),
          listingId: listing._id.toString(),
          listingTitle: listing.title,
          otherPartyName: otherUser?.name ?? "",
          party: isPoster ? ("poster" as const) : ("applicant" as const),
          slotLabel: application.slotLabel ?? "",
          lastMessage: lastMessage
            ? {
                body: lastMessage.body,
                createdAt: lastMessage.createdAt,
                mine: lastMessage.senderId.toString() === user._id.toString(),
              }
            : null,
          unreadCount,
          activityAt,
        };
      })
    );

    const valid = threads.filter((t): t is NonNullable<typeof t> => t !== null);
    valid.sort((a, b) => new Date(b.activityAt).getTime() - new Date(a.activityAt).getTime());
    return { threads: valid };
  });

  // GET /api/inspections/unread-count — total unread messages across every chat
  // thread this user is part of (poster or applicant). Drives the nav badge — see
  // components/app/BottomNav.tsx / SideRail.tsx on the frontend.
  app.get("/api/inspections/unread-count", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    // The nav badge polling this endpoint is the recipient's app receiving the
    // message — mark anything pending as delivered (the sender's double tick).
    await MessageModel.updateMany(
      { recipientId: user._id, deliveredAt: { $exists: false } },
      { $set: { deliveredAt: new Date() } }
    );
    const count = await MessageModel.countDocuments({ recipientId: user._id, readAt: { $exists: false } });
    return { count };
  });

  // GET /api/inspections/:applicationId/messages — the thread for this application.
  // Same access rule as the checklist/unavailable pages: only the poster and the
  // applicant on this specific application (loadContext throws otherwise).
  app.get("/api/inspections/:applicationId/messages", { preHandler: app.authenticate }, async (req) => {
    const { applicationId } = req.params as { applicationId: string };
    const user = (req as any).currentUser;
    const { application, party } = await loadContext(applicationId, user._id.toString());

    const messages = await MessageModel.find({ applicationId: application._id }).sort({ createdAt: 1 }).limit(500);
    // Mark the other party's messages read as soon as this party opens the thread.
    const now = new Date();
    const marked = await MessageModel.updateMany(
      { applicationId: application._id, recipientId: user._id, readAt: { $exists: false } },
      { $set: { readAt: now, deliveredAt: now } }
    );
    // Lets the other party's open chat flip its ticks to "Read" without polling.
    if (marked.modifiedCount > 0) {
      publishChatEvent({ type: "read", applicationId: application._id.toString(), byUserId: user._id.toString() });
    }

    return {
      party,
      messages: messages.map((m) => ({
        id: m._id.toString(),
        senderId: m.senderId.toString(),
        mine: m.senderId.toString() === user._id.toString(),
        body: m.body,
        createdAt: m.createdAt,
        // Status of messages YOU sent, as of the moment of this fetch. Messages that
        // were unread when fetched were just marked read for the recipient above, but
        // that applies to the recipient's copy — the sender's tick reads these fields.
        deliveredAt: m.deliveredAt ?? null,
        readAt: m.readAt ?? null,
      })),
    };
  });

  // POST /api/inspections/:applicationId/messages { body }
  app.post("/api/inspections/:applicationId/messages", { preHandler: app.authenticate }, async (req, reply) => {
    const { applicationId } = req.params as { applicationId: string };
    const { body } = z.object({ body: z.string().trim().min(1).max(2000) }).parse(req.body);
    const user = (req as any).currentUser;
    const { application, listing, party } = await loadContext(applicationId, user._id.toString());

    const recipientId = party === "poster" ? application.renterId : listing.occupantId;
    const flagged = FLAG_PATTERNS.some((re) => re.test(body));

    const message = await MessageModel.create({
      applicationId: application._id,
      listingId: listing._id,
      senderId: user._id,
      recipientId,
      body,
      flagged,
    });
    publishChatEvent({ type: "message", applicationId: application._id.toString(), byUserId: user._id.toString() });

    await notify({
      userId: recipientId,
      type: "new_message",
      title: `New message about "${listing.title}"`,
      message: body.length > 120 ? `${body.slice(0, 117)}...` : body,
      listingId: listing._id,
      applicationId: application._id,
    });

    if (flagged) {
      await notifyStaff({
        type: "inspection_followup_due",
        title: "Flagged message",
        message: `A message on "${listing.title}" between ${party === "poster" ? "the poster" : "the customer"} and the other party may need review.`,
        listingId: listing._id,
        applicationId: application._id,
      });
    }

    // Debounced email — only one per recipient per thread per cooldown window,
    // regardless of how many messages land in that window.
    const emailField = party === "poster" ? "applicantLastMsgEmailAt" : "posterLastMsgEmailAt";
    const lastEmailedAt = application[emailField];
    if (!lastEmailedAt || Date.now() - lastEmailedAt.getTime() > MESSAGE_EMAIL_COOLDOWN_MS) {
      const [recipient, sender] = await Promise.all([UserModel.findById(recipientId), Promise.resolve(user)]);
      if (recipient) {
        const base = env.frontendUrl;
        const mail = newMessageEmail({
          recipientName: recipient.name,
          senderName: sender.name,
          listingTitle: listing.title,
          preview: body.length > 150 ? `${body.slice(0, 147)}...` : body,
          chatUrl: `${base}/inspection/${application._id.toString()}/chat`,
          supportUrl: `${base}/support/new?listingId=${listing._id.toString()}`,
        });
        await sendEmail({ to: recipient.email, subject: mail.subject, html: mail.html });
        application[emailField] = new Date();
        await application.save();
      }
    }

    reply.send({ id: message._id.toString(), createdAt: message.createdAt });
  });

  // GET /api/inspections/:applicationId/stream — live chat updates (Server-Sent Events).
  // Same access rule as the thread itself (loadContext). Sends only tiny "something
  // changed" events; the page then re-fetches the thread with the normal GET above,
  // so read receipts, ordering and the DTO shape all stay in one place.
  //
  // Read with fetch() + a stream reader, not EventSource: EventSource can't send an
  // Authorization header, and putting the token in the URL would leak it into logs.
  app.get("/api/inspections/:applicationId/stream", { preHandler: app.authenticate }, async (req, reply) => {
    const { applicationId } = req.params as { applicationId: string };
    const user = (req as any).currentUser;
    const { application } = await loadContext(applicationId, user._id.toString());
    const id = application._id.toString();
    const me = user._id.toString();

    // Taking over the raw response skips Fastify's own header writing, so carry over
    // what the CORS/helmet hooks already set on the reply.
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(reply.getHeaders())) if (v !== undefined) headers[k] = String(v);
    reply.hijack();
    reply.raw.writeHead(200, {
      ...headers,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no", // stop nginx-style proxies buffering the stream
    });
    reply.raw.write("retry: 5000\n\n");

    const send = (event: string, data: unknown) => reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    const unsubscribe = subscribeChat(id, (e) => {
      // Your own messages are already on your screen; only the other side's matter.
      if (e.byUserId !== me) send(e.type, { applicationId: id });
    });
    // Comment line every 25s keeps mobile networks and proxies from closing an idle stream.
    const keepAlive = setInterval(() => reply.raw.write(": ping\n\n"), 25_000);
    // Re-authenticate periodically by capping a stream's life; the client reconnects.
    const maxAge = setTimeout(() => reply.raw.end(), 30 * 60_000);

    // Server shutting down (a deploy): end the stream; the client reconnects to the new one.
    const offShutdown = onChatShutdown(() => reply.raw.end());

    req.raw.on("close", () => {
      clearInterval(keepAlive);
      clearTimeout(maxAge);
      unsubscribe();
      offShutdown();
    });
  });
}
