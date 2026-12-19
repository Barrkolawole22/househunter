import { EventEmitter } from "node:events";
import mongoose, { Schema, model } from "mongoose";

/**
 * Event bus for live chat (GET /api/inspections/:applicationId/stream).
 *
 * With more than one backend process (two containers behind a load balancer, PM2
 * cluster mode), the two people in a chat are often connected to different processes.
 * An in-memory EventEmitter only reaches streams on the process that saved the
 * message, so the other person would only see it on their next poll.
 *
 * So every event is written to a small `chatevents` collection, and every process
 * watches that collection with a MongoDB change stream and passes what it sees to
 * its own open streams. No Redis or other service needed: change streams come with
 * the replica set the wallet transactions already require. Documents expire after a
 * minute (TTL index), so the collection stays tiny.
 *
 * If change streams aren't available (a standalone mongod in development) or the
 * stream drops, events are delivered in-process only, which is exactly the old
 * behaviour, and the stream is retried. The chat page's slow polling covers any gap,
 * so a missed event costs a few seconds, never a message.
 */
export type ChatEvent = { type: "message" | "read"; applicationId: string; byUserId: string };

const chatEventSchema = new Schema(
  {
    type: { type: String, required: true },
    applicationId: { type: String, required: true },
    byUserId: { type: String, required: true },
    createdAt: { type: Date, default: () => new Date(), expires: 60 },
  },
  { versionKey: false }
);
// Reuses the compiled model if this module is loaded twice (tests, dev reloads).
export const ChatEventModel =
  (mongoose.models.ChatEvent as mongoose.Model<ChatEvent & { createdAt: Date }> | undefined) ??
  model<ChatEvent & { createdAt: Date }>("ChatEvent", chatEventSchema, "chatevents");

const bus = new EventEmitter();
bus.setMaxListeners(0); // one listener per open chat tab; the default cap of 10 would warn

let changeStream: mongoose.mongo.ChangeStream | null = null;
let streamLive = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let stopped = false;

function emitLocal(event: ChatEvent) {
  bus.emit(`chat:${event.applicationId}`, event);
}

export function publishChatEvent(event: ChatEvent) {
  if (!streamLive) {
    emitLocal(event);
    return;
  }
  // Delivered to every process, this one included, by the change stream.
  ChatEventModel.create(event).catch((err) => {
    console.error("[chat] couldn't publish event, delivering locally", err);
    emitLocal(event);
  });
}

export function subscribeChat(applicationId: string, listener: (e: ChatEvent) => void): () => void {
  const key = `chat:${applicationId}`;
  bus.on(key, listener);
  return () => bus.off(key, listener);
}

/** Lets open streams close cleanly on shutdown instead of holding the process open. */
export function onChatShutdown(listener: () => void): () => void {
  bus.on("shutdown", listener);
  return () => bus.off("shutdown", listener);
}

/** True when events cross between processes (exposed for the health check). */
export function chatEventsShared(): boolean {
  return streamLive;
}

function scheduleRetry(delayMs: number) {
  if (stopped || retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void startChatEventStream(Math.min(delayMs * 2, 5 * 60_000));
  }, delayMs);
  retryTimer.unref();
}

/** Call once after the database connects. Never throws. */
export async function startChatEventStream(nextRetryMs = 5_000): Promise<void> {
  if (stopped) return;
  try {
    await ChatEventModel.createCollection().catch(() => undefined); // watch() needs it to exist
    const stream = ChatEventModel.watch([{ $match: { operationType: "insert" } }]);
    changeStream = stream;

    stream.on("change", (change: any) => {
      const doc = change.fullDocument;
      if (doc) emitLocal({ type: doc.type, applicationId: doc.applicationId, byUserId: doc.byUserId });
    });
    stream.on("error", (err) => {
      if (!streamLive) return; // failed while starting: handled by the catch below
      streamLive = false;
      changeStream = null;
      console.warn("[chat] change stream dropped, using in-process delivery until it reconnects:", err.message);
      stream.close().catch(() => undefined);
      scheduleRetry(nextRetryMs);
    });

    // The driver opens the stream lazily; wait for the server to accept it so a
    // standalone mongod (no change streams) is detected here, not on first message.
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(resolve, 3_000); // no error within 3s: it's open
      stream.once("error", (e) => {
        clearTimeout(timeout);
        reject(e);
      });
    });
    streamLive = true;
    console.log("[chat] live chat events shared across processes (MongoDB change stream)");
  } catch (err: any) {
    streamLive = false;
    const standalone = /replica set|40573/i.test(String(err?.message ?? "") + String(err?.code ?? ""));
    console.warn(
      "[chat] change streams unavailable, live chat events stay within this process:",
      err?.message ?? err
    );
    // A standalone mongod will never support them; don't keep retrying (and logging).
    if (!standalone) scheduleRetry(nextRetryMs);
  }
}

export async function stopChatEventStream(): Promise<void> {
  stopped = true;
  if (retryTimer) clearTimeout(retryTimer);
  bus.emit("shutdown");
  streamLive = false;
  await changeStream?.close().catch(() => undefined);
  changeStream = null;
}
