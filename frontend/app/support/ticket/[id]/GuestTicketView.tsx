"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import s from "@/components/site/site.module.css";
import { getGuestTicket, replyToGuestTicket, type GuestTicket } from "@/lib/api/support";
import { ApiError } from "@/lib/api-client";
import { SUPPORT_CATEGORY_LABELS } from "@/lib/support-categories";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function GuestTicketView({ id, token }: { id: string; token: string }) {
  const [ticket, setTicket] = useState<GuestTicket | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) {
      setLoadError("This link is missing its private code. Open the newest email we sent you and use the link in it.");
      return;
    }
    try {
      setTicket(await getGuestTicket(id, token));
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "We couldn't load this ticket. Try again shortly.");
    }
  }, [id, token]);

  useEffect(() => {
    load();
  }, [load]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSending(true);
    setError(null);
    try {
      await replyToGuestTicket(id, token, message.trim());
      setMessage("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "We couldn't send that. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <section className={s.section}>
      <div className={`${s.wrap} ${s.narrow}`}>
        <div className={s.kicker}>Support ticket</div>
        {loadError && (
          <>
            <h1 className={`${s.h2} ${s.serif}`}>We can&apos;t open this ticket</h1>
            <p className={s.sub}>{loadError}</p>
            <div className={s.btnRow}>
              <Link href="/contact" className={s.btnGreen}>Contact support</Link>
            </div>
          </>
        )}
        {!loadError && !ticket && <p className={s.sub}>Loading…</p>}
        {ticket && (
          <>
            <h1 className={`${s.h2} ${s.serif}`}>
              Ticket <em>#{ticket.ticketNumber}</em>
            </h1>
            <p className={s.sub}>
              {SUPPORT_CATEGORY_LABELS[ticket.category] ?? ticket.category} · opened {when(ticket.createdAt)} ·{" "}
              <strong>{ticket.status === "open" ? "Open" : "Closed"}</strong>
            </p>
            <ol style={{ listStyle: "none", padding: 0, margin: "24px 0", display: "grid", gap: 12 }}>
              {ticket.messages.map((m, i) => {
                const mine = m.from === "user";
                return (
                  <li
                    key={i}
                    className={s.panel}
                    style={{
                      marginLeft: mine ? "12%" : 0,
                      marginRight: mine ? 0 : "12%",
                      background: mine ? "#fff" : "#EEF4E4",
                    }}
                  >
                    <div className={s.label} style={{ marginBottom: 6 }}>
                      {mine ? "You" : `${m.byName || "GoodNeighbour support"} · GoodNeighbour team`}
                      <span className={s.hint}> · {when(m.at)}</span>
                    </div>
                    <div style={{ whiteSpace: "pre-wrap" }}>{m.body}</div>
                  </li>
                );
              })}
            </ol>
            {ticket.status === "open" ? (
              <form className={s.form} onSubmit={send}>
                <label className={s.field}>
                  <span className={s.label}>Reply</span>
                  <textarea className={s.textarea} rows={5} maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} />
                </label>
                {error && <div className={s.error} role="alert">{error}</div>}
                <div className={s.btnRow}>
                  <button className={s.btnGreen} type="submit" disabled={sending || !message.trim()}>
                    {sending ? "Sending…" : "Send reply"}
                  </button>
                </div>
              </form>
            ) : (
              <div className={s.callout}>
                <strong>This ticket is closed.</strong> Need more help? <Link href="/contact">Send a new message</Link>.
              </div>
            )}
            <p className={s.note}>
              Keep this link private: anyone with it can read and reply to this ticket. Each email we send has a fresh
              link; older links stop working.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
