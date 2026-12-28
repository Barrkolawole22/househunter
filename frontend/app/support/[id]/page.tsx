// frontend/app/support/[id]/page.tsx
"use client";

import { use, useEffect, useRef, useState } from "react";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useCachedData } from "@/lib/use-cached-data";
import { getMyTicket, replyToMyTicket } from "@/lib/api/support";
import { SUPPORT_CATEGORY_LABELS } from "@/lib/support-categories";
import { ApiError } from "@/lib/api-client";

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function TicketContent({ id }: { id: string }) {
  const { data: ticket, refresh } = useCachedData(`my-ticket-${id}`, () => getMyTicket(id));
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [ticket?.messages.length]);

  if (!ticket) return null;

  const handleSend = async () => {
    if (!message.trim() || ticket.status === "closed") return;
    setError(null);
    setSending(true);
    try {
      await replyToMyTicket(id, message.trim());
      setMessage("");
      refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send that. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <AppScreen
      cta={
        ticket.status === "open" ? (
          <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
            {error && <div className="mb-2 text-caption text-red">{error}</div>}
            <div className="flex gap-2">
              <input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSend()}
                placeholder="Reply..."
                className="flex-1 rounded-2xl border border-line bg-paper px-3.5 py-3 text-meta outline-none placeholder:text-ink/35"
              />
              <button
                onClick={handleSend}
                disabled={sending || !message.trim()}
                className="rounded-2xl bg-green-accent px-4 text-meta font-semibold text-white disabled:opacity-40"
              >
                {sending ? "…" : "Send"}
              </button>
            </div>
          </div>
        ) : (
          <div className="border-t border-line bg-card px-5 py-3.5 text-center text-meta text-muted">
            This ticket is closed.
          </div>
        )
      }
    >
      <div className="px-5 pt-6">
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">
          {SUPPORT_CATEGORY_LABELS[ticket.category]}
        </div>
        <div className="mb-4 text-meta text-muted">
          Ticket #{ticket.ticketNumber}
          {ticket.relatedListingTitle && <> · Re: {ticket.relatedListingTitle}</>}
          {ticket.assignedToName && <> · Handled by {ticket.assignedToName.split(" ")[0]}</>}
        </div>
      </div>

      <div className="px-5 pb-4">
        {ticket.messages.map((m, i) => (
          <div key={i} className={`mb-2.5 flex ${m.from === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-meta ${
                m.from === "user" ? "bg-green-accent text-white" : "bg-paper text-ink"
              }`}
            >
              {m.from === "admin" && (
                <div className="mb-0.5 text-caption font-semibold text-primary">
                  {m.byName ? `${m.byName} · GoodNeighbour support` : "GoodNeighbour support"}
                </div>
              )}
              <div className="whitespace-pre-wrap">{m.body}</div>
              <div className={`mt-1 text-caption ${m.from === "user" ? "text-white/70" : "text-muted"}`}>
                {timeLabel(m.at)}
              </div>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </AppScreen>
  );
}

export default function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <RequireAuth>
      <TicketContent id={id} />
    </RequireAuth>
  );
}
