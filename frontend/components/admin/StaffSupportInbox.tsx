"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Btn } from "@/components/admin/DataTable";
import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/api-client";
import { useCachedData, isList } from "@/lib/use-cached-data";
import {
  getSupportThreads,
  replyToThread,
  closeSupportThread,
  claimSupportThread,
  releaseSupportThread,
  addSupportNote,
  reopenSupportThread,
  escalateSupportThread,
  resolveSupportEscalation,
  type SupportView,
} from "@/lib/api/admin";
import { SUPPORT_CATEGORY_LABELS } from "@/lib/support-categories";
import type { SupportThread } from "@/lib/types";

/**
 * Shared support inbox for /admin/support and /cs/support (batch 17).
 *
 * - The first team member to take or answer a ticket owns it; their name shows as a
 *   badge. Other CS can read the thread but not reply, note, close or escalate it.
 * - Admins can always act, and can "Take over" a ticket someone else owns.
 * - Staff notes are internal; the customer never sees them.
 * - Escalate to the admin team (decisions CS can't make) or the technical team
 *   (something broken). Admins resolve escalations.
 */

const VIEWS: { key: SupportView; label: string }[] = [
  { key: "all", label: "All" },
  { key: "mine", label: "Mine" },
  { key: "unassigned", label: "Unassigned" },
  { key: "escalated", label: "Escalated" },
];

const timeLabel = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const firstName = (name?: string) => (name ?? "").split(" ")[0] || name || "";

function Badge({ tone, children, title }: { tone: "blue" | "amber" | "red" | "grey" | "green" | "violet"; children: React.ReactNode; title?: string }) {
  const tones: Record<string, string> = {
    blue: "bg-[#E6EEFB] text-[#1D4E9E]",
    amber: "bg-[#FDF0DA] text-[#8A5300]",
    red: "bg-[#FBE4E2] text-[#9F2A1E]",
    grey: "bg-paper text-ink/70",
    green: "bg-primary-soft text-primary-ink",
    violet: "bg-[#EFE7FB] text-[#5B2E9E]",
  };
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-caption font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

function AssigneeBadge({ t, meId }: { t: SupportThread; meId?: string }) {
  if (!t.assignedToName) return <Badge tone="grey">Unassigned</Badge>;
  const mine = t.assignedToId && t.assignedToId === meId;
  return (
    <Badge tone={mine ? "green" : "blue"} title={t.assignedAt ? `Since ${timeLabel(t.assignedAt)}` : undefined}>
      <span aria-hidden="true" className="grid h-4 w-4 place-items-center rounded-full bg-white/70 text-[10px] font-bold">
        {firstName(t.assignedToName).charAt(0).toUpperCase()}
      </span>
      {mine ? "You" : t.assignedToName}
    </Badge>
  );
}

function EscalationBadge({ t }: { t: SupportThread }) {
  if (!t.escalation || t.escalation.status !== "open") return null;
  return <Badge tone={t.escalation.to === "technical" ? "violet" : "red"}>Escalated: {t.escalation.to === "technical" ? "technical" : "admin"}</Badge>;
}

export function StaffSupportInbox({ area }: { area: "admin" | "cs" }) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [statusTab, setStatusTab] = useState<"open" | "closed">("open");
  const [view, setView] = useState<SupportView>("all");
  const [visitorsOnly, setVisitorsOnly] = useState(false);

  const { data: threads, isLoading, refresh } = useCachedData<SupportThread[]>(
    `${area}-support-${statusTab}-${view}-${visitorsOnly ? "v" : "a"}`,
    () => getSupportThreads(statusTab, { view, source: visitorsOnly ? "contact_form" : undefined }),
    { validate: isList }
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Deep link from notifications: /cs/support?ticket=<id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("ticket");
    if (id) setSelectedId(id);
  }, []);
  // Keep it fresh: other staff may take or answer tickets while this is open.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const selected = useMemo(
    () => threads?.find((t) => t.id === selectedId) ?? threads?.[0] ?? null,
    [threads, selectedId]
  );

  const [mode, setMode] = useState<"reply" | "note">("reply");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [escalating, setEscalating] = useState<null | { to: "admin" | "technical"; note: string }>(null);
  const [resolving, setResolving] = useState<null | string>(null);

  // Clear the composer when switching tickets.
  useEffect(() => {
    setText("");
    setError(null);
    setEscalating(null);
    setResolving(null);
    setMode("reply");
  }, [selected?.id]);

  const run = async (key: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      after?.();
      refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "That didn't work. Try again.");
      refresh();
    } finally {
      setBusy(null);
    }
  };

  const listingHref = (id: string) => `/${area}/listings/${id}`;

  const mineOwned = selected?.assignedToId && selected.assignedToId === user?.id;
  const ownedByOther = Boolean(selected?.assignedToId && !mineOwned);
  const canAct = selected?.canAct ?? false;
  const isOpen = selected?.status === "open";
  const escalationOpen = selected?.escalation?.status === "open";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-display text-title font-semibold">Support Inbox</div>
          <div className="mt-0.5 text-caption text-grey">
            {threads?.length ?? "…"} {statusTab} tickets · the first person to take or answer a ticket owns it
          </div>
        </div>
        <div className="flex gap-1.5">
          {(["open", "closed"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => {
                setStatusTab(tab);
                setSelectedId(null);
              }}
              className={`rounded-full px-3 py-1.5 text-meta font-semibold capitalize ${statusTab === tab ? "bg-blue text-white" : "bg-white text-ink/60"}`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Which tickets">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            role="tab"
            aria-selected={view === v.key}
            onClick={() => {
              setView(v.key);
              setSelectedId(null);
            }}
            className={`rounded-full border px-3 py-1.5 text-caption font-semibold ${
              view === v.key ? "border-ink bg-ink text-white" : "border-line-admin bg-white text-ink/70"
            }`}
          >
            {v.label}
          </button>
        ))}
        <label className="ml-2 inline-flex items-center gap-1.5 text-caption font-semibold text-ink/70">
          <input type="checkbox" checked={visitorsOnly} onChange={(e) => setVisitorsOnly(e.target.checked)} />
          Contact-form visitors only
        </label>
      </div>

      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <div className="max-h-[75vh] overflow-y-auto rounded-[14px] border border-line-admin bg-white">
          {isLoading && !threads ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="animate-skeleton border-b border-line-admin p-3.5">
                <div className="mb-1.5 h-3 w-24 rounded bg-paper-2" />
                <div className="h-3 w-40 rounded bg-paper-2" />
              </div>
            ))
          ) : !threads || threads.length === 0 ? (
            <div className="p-6 text-center text-meta text-grey">No tickets here.</div>
          ) : (
            threads.map((t) => {
              const last = [...t.messages].reverse().find((m) => !m.internal) ?? t.messages[t.messages.length - 1];
              const waiting = last?.from === "user" && t.status === "open";
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedId(t.id)}
                  className={`block w-full border-b border-line-admin p-3.5 text-left last:border-b-0 ${selected?.id === t.id ? "bg-paper" : "hover:bg-paper/50"}`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="truncate text-meta font-semibold">
                      {waiting && <span aria-label="Waiting for a reply" className="mr-1.5 inline-block h-2 w-2 rounded-full bg-amber align-middle" />}
                      {t.name}
                    </span>
                    <span className="font-data text-caption text-grey">#{t.ticketNumber}</span>
                  </div>
                  <div className="mb-1.5 flex flex-wrap items-center gap-1">
                    <AssigneeBadge t={t} meId={user?.id} />
                    {t.source === "contact_form" && <Badge tone="amber">Visitor</Badge>}
                    <EscalationBadge t={t} />
                  </div>
                  <div className="mb-1 text-caption text-muted">{SUPPORT_CATEGORY_LABELS[t.category] ?? t.category}</div>
                  <div className="truncate text-caption text-grey">{last?.body ?? ""}</div>
                </button>
              );
            })
          )}
        </div>

        <div className="rounded-[14px] border border-line-admin bg-white p-4">
          {!selected ? (
            <div className="p-8 text-center text-meta text-grey">Select a ticket</div>
          ) : (
            <>
              <div className="mb-3 border-b border-line-admin pb-3">
                <div className="mb-1.5 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-body font-semibold">
                      {selected.name} · Ticket #{selected.ticketNumber}
                    </div>
                    <div className="text-caption text-grey">
                      {selected.email || "No email"} · {selected.phone || "No phone"} ·{" "}
                      <span className="capitalize">{selected.requesterRole || "user"}</span> · opened {timeLabel(selected.createdAt)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {isOpen && !selected.assignedToId && (
                      <Btn variant="approve" disabled={!!busy} onClick={() => run("claim", () => claimSupportThread(selected.id))}>
                        {busy === "claim" ? "Taking…" : "Take ticket"}
                      </Btn>
                    )}
                    {isOpen && isAdmin && ownedByOther && (
                      <Btn disabled={!!busy} onClick={() => run("takeover", () => claimSupportThread(selected.id, true))}>
                        {busy === "takeover" ? "Taking over…" : "Take over"}
                      </Btn>
                    )}
                    {isOpen && canAct && selected.assignedToId && (
                      <Btn disabled={!!busy} onClick={() => run("release", () => releaseSupportThread(selected.id))}>
                        Release
                      </Btn>
                    )}
                    {isOpen && canAct && !escalationOpen && (
                      <Btn disabled={!!busy} onClick={() => setEscalating({ to: "admin", note: "" })}>Escalate</Btn>
                    )}
                    {isOpen && canAct && (!escalationOpen || isAdmin) && (
                      <Btn variant="reject" disabled={!!busy} onClick={() => run("close", () => closeSupportThread(selected.id))}>
                        {busy === "close" ? "Closing…" : "Close"}
                      </Btn>
                    )}
                    {!isOpen && isAdmin && (
                      <Btn disabled={!!busy} onClick={() => run("reopen", () => reopenSupportThread(selected.id))}>Reopen</Btn>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <AssigneeBadge t={selected} meId={user?.id} />
                  <Badge tone="green">{SUPPORT_CATEGORY_LABELS[selected.category] ?? selected.category}</Badge>
                  {selected.source === "contact_form" && <Badge tone="amber">Visitor (contact form)</Badge>}
                  <EscalationBadge t={selected} />
                  {selected.matchedAccount && (
                    <span className="text-caption font-semibold text-ink/70" title="An account uses the same email address">
                      Same email as account: {selected.matchedAccount.name}
                    </span>
                  )}
                  {selected.relatedListingId && (
                    <Link href={listingHref(selected.relatedListingId)} className="text-caption font-semibold text-blue underline">
                      {selected.relatedListingTitle ?? "Related listing"}
                    </Link>
                  )}
                </div>
                {selected.source === "contact_form" && (
                  <div className="mt-2 text-caption text-muted">
                    Not signed in when they wrote. Replies go to {selected.email}{" "}with a private link; don&apos;t ask them for codes or passwords to prove who they are.
                  </div>
                )}
              </div>

              {ownedByOther && !canAct && (
                <div className="mb-3 rounded-[10px] border border-[#BFD3F5] bg-[#EEF4FD] px-3 py-2 text-caption text-[#1D4E9E]">
                  <strong>{selected.assignedToName}</strong> is handling this ticket. You can read it but not reply. Ask them,
                  or an admin, if it needs to move.
                </div>
              )}

              {selected.escalation && (
                <div
                  className={`mb-3 rounded-[10px] border px-3 py-2 text-caption ${
                    selected.escalation.status === "open" ? "border-[#F1C4BE] bg-[#FDF1EF] text-[#7A2318]" : "border-line-admin bg-paper text-ink/70"
                  }`}
                >
                  <div className="font-semibold">
                    {selected.escalation.status === "open" ? "Escalated" : "Escalation resolved"} to the {selected.escalation.to} team by{" "}
                    {selected.escalation.byName} · {timeLabel(selected.escalation.at)}
                  </div>
                  <div className="mt-0.5 whitespace-pre-wrap">{selected.escalation.note}</div>
                  {selected.escalation.status === "resolved" && (
                    <div className="mt-1">
                      Resolved by {selected.escalation.resolvedByName}
                      {selected.escalation.resolvedAt ? ` · ${timeLabel(selected.escalation.resolvedAt)}` : ""}: {selected.escalation.resolutionNote}
                    </div>
                  )}
                  {selected.escalation.status === "open" && isAdmin && resolving === null && (
                    <button className="mt-1.5 font-semibold underline" onClick={() => setResolving("")}>
                      Mark escalation resolved
                    </button>
                  )}
                  {resolving !== null && (
                    <div className="mt-2 flex flex-col gap-2">
                      <textarea
                        value={resolving}
                        onChange={(e) => setResolving(e.target.value)}
                        placeholder="What was decided or fixed? (staff only)"
                        className="min-h-[60px] w-full rounded-[8px] border border-line-admin bg-white p-2 text-meta text-ink"
                      />
                      <div className="flex gap-1.5">
                        <Btn
                          variant="approve"
                          disabled={resolving.trim().length < 3 || !!busy}
                          onClick={() => run("resolve", () => resolveSupportEscalation(selected.id, resolving.trim()), () => setResolving(null))}
                        >
                          Resolve
                        </Btn>
                        <Btn onClick={() => setResolving(null)}>Cancel</Btn>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {escalating && (
                <div className="mb-3 rounded-[10px] border border-line-admin bg-paper p-3">
                  <div className="mb-2 text-meta font-semibold">Escalate ticket #{selected.ticketNumber}</div>
                  <div className="mb-2 flex flex-wrap gap-3 text-meta">
                    <label className="inline-flex items-center gap-1.5">
                      <input type="radio" checked={escalating.to === "admin"} onChange={() => setEscalating({ ...escalating, to: "admin" })} />
                      Admin team <span className="text-caption text-grey">(refunds, account decisions, policy)</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input type="radio" checked={escalating.to === "technical"} onChange={() => setEscalating({ ...escalating, to: "technical" })} />
                      Technical team <span className="text-caption text-grey">(something in the app is broken)</span>
                    </label>
                  </div>
                  <textarea
                    value={escalating.note}
                    onChange={(e) => setEscalating({ ...escalating, note: e.target.value })}
                    placeholder={
                      escalating.to === "technical"
                        ? "What's broken, on which page, what the customer saw, and when."
                        : "What decision is needed and why CS can't make it."
                    }
                    className="mb-2 min-h-[70px] w-full rounded-[8px] border border-line-admin bg-white p-2.5 text-meta"
                  />
                  <div className="flex items-center gap-1.5">
                    <Btn
                      variant="approve"
                      disabled={escalating.note.trim().length < 10 || !!busy}
                      onClick={() =>
                        run("escalate", () => escalateSupportThread(selected.id, escalating.to, escalating.note.trim()), () => setEscalating(null))
                      }
                    >
                      {busy === "escalate" ? "Escalating…" : "Escalate"}
                    </Btn>
                    <Btn onClick={() => setEscalating(null)}>Cancel</Btn>
                    <span className="text-caption text-grey">Admins are notified. The customer isn&apos;t told.</span>
                  </div>
                </div>
              )}

              <div className="mb-4 max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                {selected.messages.map((m, i) =>
                  m.internal ? (
                    <div key={i} className="mx-auto max-w-[92%] rounded-[10px] border border-dashed border-[#E0C27A] bg-[#FFF8E6] px-3 py-2 text-caption text-[#6B4A00]">
                      <div className="mb-0.5 font-semibold">
                        Staff note{m.byName ? ` · ${m.byName}` : ""} · {timeLabel(m.at)}
                      </div>
                      <div className="whitespace-pre-wrap">{m.body}</div>
                    </div>
                  ) : (
                    <div key={i} className={`flex ${m.from === "admin" ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-meta ${m.from === "admin" ? "bg-blue text-white" : "bg-paper text-ink"}`}>
                        {m.from === "admin" && m.byName && <div className="mb-0.5 text-caption font-semibold text-white/80">{m.byName}</div>}
                        <div className="whitespace-pre-wrap">{m.body}</div>
                        <div className={`mt-1 text-caption ${m.from === "admin" ? "text-white/70" : "text-muted"}`}>{timeLabel(m.at)}</div>
                      </div>
                    </div>
                  )
                )}
              </div>

              {error && <div className="mb-2 rounded-[8px] bg-[#FBE4E2] px-3 py-2 text-caption text-[#9F2A1E]">{error}</div>}

              {isOpen && canAct && (
                <div>
                  <div className="mb-2 inline-flex rounded-full bg-paper p-0.5 text-caption font-semibold">
                    {(["reply", "note"] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => setMode(m)}
                        className={`rounded-full px-3 py-1 ${mode === m ? (m === "note" ? "bg-[#FFF1C9] text-[#6B4A00]" : "bg-white text-ink shadow-sm") : "text-ink/60"}`}
                      >
                        {m === "reply" ? "Reply to customer" : "Staff note"}
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={mode === "reply" ? "Type a reply. The customer gets it by email (and in the app)." : "Only staff can see this."}
                    className={`mb-2.5 min-h-[90px] w-full resize-y rounded-[10px] border p-3 text-meta focus:outline-none focus:ring-1 ${
                      mode === "note" ? "border-[#E0C27A] bg-[#FFFBF0] focus:ring-[#C99A2E]" : "border-line-admin focus:ring-blue"
                    }`}
                  />
                  <div className="flex items-center gap-2">
                    <Btn
                      variant="approve"
                      disabled={!text.trim() || !!busy}
                      onClick={() =>
                        run(
                          "send",
                          () => (mode === "reply" ? replyToThread(selected.id, text.trim()) : addSupportNote(selected.id, text.trim())),
                          () => setText("")
                        )
                      }
                    >
                      {busy === "send" ? "Sending…" : mode === "reply" ? "Send reply" : "Add note"}
                    </Btn>
                    {!selected.assignedToId && mode === "reply" && (
                      <span className="text-caption text-grey">Replying takes the ticket, so other CS see it&apos;s yours.</span>
                    )}
                  </div>
                </div>
              )}
              {!isOpen && <div className="text-caption text-grey">This ticket is closed.</div>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
