"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { ApiError } from "@/lib/api-client";
import { getInspection, type InspectionContext } from "@/lib/api/inspections";
import { getMessages, sendMessage, type ChatMessage } from "@/lib/api/messages";
import { useChatStream } from "@/lib/hooks/useChatStream";

const POLL_MS = 5000; // while the live stream is down
const LIVE_POLL_MS = 30_000; // safety net while it is up

/** WhatsApp-style status for a message you sent: ✓ sent, ✓✓ delivered, ✓✓ (green) read. */
function Ticks({ message }: { message: ChatMessage }) {
  const read = Boolean(message.readAt);
  const delivered = read || Boolean(message.deliveredAt);
  return (
    <span
      className={`ml-1.5 inline-flex align-middle ${read ? "text-white" : "text-white/70"}`}
      title={read ? "Read" : delivered ? "Delivered" : "Sent"}
      aria-label={read ? "Read" : delivered ? "Delivered" : "Sent"}
    >
      <svg width={delivered ? 17 : 12} height={11} viewBox={delivered ? "0 0 17 11" : "0 0 12 11"} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
        <path d="M1 6l3 3 6-7.5" />
        {delivered && <path d="M6 8.5l.9.9L16 1.5" />}
      </svg>
    </span>
  );
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short" });
}

const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });

function ChatContent({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = use(params);
  const [ctx, setCtx] = useState<InspectionContext | null>(null);
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    getInspection(applicationId)
      .then(setCtx)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Couldn't load this conversation."));
  }, [applicationId]);

  const reload = useCallback(() => {
    getMessages(applicationId)
      .then((res) => setMessages(res.messages))
      .catch(() => {});
  }, [applicationId]);

  // Live updates: the other side's messages and read receipts arrive as they happen.
  const { live } = useChatStream(applicationId, reload);

  // Polling stays as a safety net: every 30s while the live stream is up (in case an
  // event was missed), every 5s while it's down (as before this change).
  useEffect(() => {
    reload();
    const interval = setInterval(reload, live ? LIVE_POLL_MS : POLL_MS);
    return () => clearInterval(interval);
  }, [reload, live]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages?.length]);

  const handleSend = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    setDraft("");
    try {
      await sendMessage(applicationId, body);
      reload();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't send that. Try again.");
      setDraft(body);
    } finally {
      setSending(false);
    }
  };

  if (error && !ctx) {
    return (
      <AppScreen>
        <div className="px-5 pt-10 text-center text-body text-muted">{error}</div>
      </AppScreen>
    );
  }

  const otherName = ctx?.otherPartyFirstName || (ctx?.party === "poster" ? "Customer" : "Poster");

  return (
    <AppScreen
      cta={
        <form
          className="pb-safe flex items-end gap-2 border-t border-line bg-card px-3 pt-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          <label className="flex min-h-11 flex-1 items-center rounded-full bg-paper px-4">
            <span className="sr-only">Write a message</span>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Message"
              maxLength={2000}
              enterKeyHint="send"
              className="min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-muted"
            />
          </label>
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            aria-label="Send"
            className="pressable flex h-11 w-11 flex-none items-center justify-center rounded-full bg-primary text-on-primary disabled:opacity-40"
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </form>
      }
    >
      <header className="sticky top-0 z-10 border-b border-line bg-card/95 backdrop-blur-lg">
        <div className="flex items-center gap-2 py-2 pl-1 pr-3">
          <Link href="/messages" aria-label="Back to messages" className="flex h-11 w-11 items-center justify-center">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </Link>
          <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-primary-soft text-body font-bold text-primary">
            {otherName.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-body font-semibold">{otherName}</h1>
            <p className="flex items-center gap-1.5 text-caption text-muted">
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${live ? "bg-primary" : "bg-ink/25"}`} />
              {live ? "Live" : "Connecting…"}
            </p>
          </div>
        </div>
        {ctx && (
          <Link
            href={`/listings/${ctx.listingId}`}
            className="mx-3 mb-2.5 flex items-center justify-between gap-3 rounded-[var(--radius-control)] bg-paper px-3.5 py-2.5"
          >
            <span className="min-w-0 truncate text-meta font-semibold">{ctx.listingTitle}</span>
            {ctx.slotLabel ? (
              <span className="flex-none rounded-full bg-primary-soft px-2.5 py-1 text-caption font-semibold text-primary-ink">
                {ctx.slotLabel}
              </span>
            ) : (
              <span className="flex-none text-caption font-semibold text-primary">Book a slot</span>
            )}
          </Link>
        )}
      </header>

      {ctx && !ctx.slotLabel && (
        <div className="mx-4 mt-3 rounded-[var(--radius-control)] border border-dashed border-primary/40 bg-primary-soft/50 px-4 py-3 text-meta">
          No inspection booked yet.{" "}
          <Link href={`/listings/${ctx.listingId}`} className="font-semibold text-primary underline underline-offset-2">
            Pick a time on the listing
          </Link>{" "}
          to unlock full contact details too.
        </div>
      )}

      <div className="min-h-[50vh] px-3.5 py-4" aria-live="polite">
        {messages === null && <div className="pt-8 text-center text-meta text-muted">Loading…</div>}
        {messages?.length === 0 && (
          <div className="pt-8 text-center text-meta text-muted">
            No messages yet. Say hello and coordinate your inspection here.
          </div>
        )}
        {messages?.map((m, i) => {
          const newDay = i === 0 || dayLabel(messages[i - 1].createdAt) !== dayLabel(m.createdAt);
          return (
            <div key={m.id}>
              {newDay && <div className="py-3 text-center text-caption font-semibold text-muted">{dayLabel(m.createdAt)}</div>}
              <div className={`mb-1.5 flex ${m.mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[78%] px-3.5 py-2.5 text-body ${
                    m.mine
                      ? "rounded-[18px_18px_6px_18px] bg-primary text-on-primary"
                      : "rounded-[18px_18px_18px_6px] bg-paper text-ink"
                  }`}
                >
                  <span className="whitespace-pre-wrap break-words">{m.body}</span>
                  <span className={`mt-0.5 flex items-center justify-end text-caption ${m.mine ? "text-white/85" : "text-muted"}`}>
                    {timeLabel(m.createdAt)}
                    {m.mine && <Ticks message={m} />}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {error && <div role="alert" className="px-5 pb-2 text-center text-meta text-red">{error}</div>}
    </AppScreen>
  );
}

export default function ChatPage(props: { params: Promise<{ applicationId: string }> }) {
  return (
    <RequireAuth>
      <ChatContent {...props} />
    </RequireAuth>
  );
}
