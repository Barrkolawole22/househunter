"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { useCachedData, isList } from "@/lib/use-cached-data";
import { getReports, resolveReports, staffErrorMessage, type ReportGroup } from "@/lib/api/admin";
import { StatusPill } from "@/components/ui/StatusPill";
import { TableRowSkeleton } from "@/components/ui/Skeleton";

type Action = "dismiss" | "take_down_listing" | "suspend_user" | "flag_user";

const ACTION_LABELS: Record<Action, string> = {
  dismiss: "Dismiss",
  take_down_listing: "Take down and refund renters",
  suspend_user: "Suspend account",
  flag_user: "Flag account",
};

const RESOLUTION_LABELS: Record<string, string> = {
  dismissed: "Dismissed",
  listing_taken_down: "Listing taken down",
  user_suspended: "Account suspended",
  user_flagged: "Account flagged",
};

/**
 * Reports from renters about listings and people (batch 16). Reports about the same
 * listing or person are grouped, most-reported first. CS can dismiss; taking a
 * listing down or suspending an account is admin-only.
 */
export function ReportsQueue({ area }: { area: "admin" | "cs" }) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [kind, setKind] = useState<"listing" | "user">("listing");
  const [status, setStatus] = useState<"open" | "reviewed">("open");
  const { data, isLoading, refresh } = useCachedData<ReportGroup[]>(
    `admin-reports-${kind}-${status}`,
    () => getReports(kind, status),
    { validate: isList }
  );
  const [openId, setOpenId] = useState<string | null>(null);
  const [action, setAction] = useState<Action>("dismiss");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const actions: Action[] =
    kind === "listing" ? (isAdmin ? ["dismiss", "take_down_listing"] : ["dismiss"]) : isAdmin ? ["dismiss", "flag_user", "suspend_user"] : ["dismiss"];

  const submit = async (g: ReportGroup) => {
    if (action === "take_down_listing" && !window.confirm(`Take down “${g.title}”? Renters waiting on it get their viewing deposit back.`)) return;
    if (action === "suspend_user" && !window.confirm(`Suspend ${g.title}? They won't be able to sign in.`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await resolveReports(g.kind, g.targetId, action, note.trim());
      setMessage({
        ok: true,
        text: `Closed ${res.closed} report(s).${res.refunded ? ` Refunded ${res.refunded} renter(s).` : ""}`,
      });
      setOpenId(null);
      setNote("");
      setAction("dismiss");
      refresh();
    } catch (err) {
      setMessage({ ok: false, text: staffErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const tabBtn = (active: boolean) =>
    `shrink-0 whitespace-nowrap rounded-[9px] px-3.5 py-[7px] text-caption font-semibold ${active ? "bg-navy text-white" : "text-grey"}`;

  return (
    <div>
      <div className="mb-4.5">
        <div className="font-display text-title font-semibold">Reports</div>
        <div className="mt-0.5 text-caption text-grey">
          What renters reported about listings and people{area === "cs" ? ". You can dismiss reports; an admin handles take-downs and suspensions." : "."}
        </div>
      </div>

      <div className="-mx-1 mb-3.5 flex flex-wrap gap-1.5 px-1">
        <button className={tabBtn(kind === "listing")} onClick={() => setKind("listing")}>Listings</button>
        <button className={tabBtn(kind === "user")} onClick={() => setKind("user")}>People</button>
        <span className="mx-1 w-px self-stretch bg-line-admin" />
        <button className={tabBtn(status === "open")} onClick={() => setStatus("open")}>Open</button>
        <button className={tabBtn(status === "reviewed")} onClick={() => setStatus("reviewed")}>Handled</button>
      </div>

      {message && (
        <div role="status" className={`mb-3 rounded-lg px-3 py-2 text-meta ${message.ok ? "bg-green-soft text-green" : "bg-red-soft text-red"}`}>
          {message.text}
        </div>
      )}

      <div className="space-y-2.5">
        {isLoading || !data ? (
          <div className="rounded-[14px] border border-line-admin bg-white">
            <table className="w-full"><tbody><TableRowSkeleton /><TableRowSkeleton /></tbody></table>
          </div>
        ) : data.length === 0 ? (
          <div className="rounded-[14px] border border-line-admin bg-white p-8 text-center text-meta text-grey">
            {status === "open" ? "No open reports." : "Nothing handled yet."}
          </div>
        ) : (
          data.map((g) => {
            const expanded = openId === g.targetId;
            return (
              <div key={g.targetId} className="rounded-[14px] border border-line-admin bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{g.title}</span>
                      <span className={`rounded-full px-2 py-0.5 text-caption font-bold ${g.reportCount >= 3 ? "bg-red-soft text-red" : "bg-amber-soft text-accent-ink"}`}>
                        {g.reportCount} report{g.reportCount === 1 ? "" : "s"}
                      </span>
                      {g.targetStatus && g.targetStatus !== "active" && g.targetStatus !== "live" && (
                        <StatusPill status={g.targetStatus === "suspended" ? "suspended" : "pending"} label={g.targetStatus.replace(/_/g, " ")} />
                      )}
                    </div>
                    <div className="mt-0.5 text-caption text-grey">{g.subtitle}</div>
                  </div>
                  <div className="flex gap-1.5">
                    {g.kind === "listing" && g.targetStatus !== "missing" && (
                      <Link
                        href={area === "admin" ? `/admin/listings/${g.targetId}` : `/cs/listings/${g.targetId}`}
                        className="flex min-h-11 items-center rounded-[9px] bg-paper px-3.5 text-caption font-semibold text-ink"
                      >
                        Open listing
                      </Link>
                    )}
                    {status === "open" && (
                      <button
                        onClick={() => {
                          setOpenId(expanded ? null : g.targetId);
                          setAction("dismiss");
                          setNote("");
                          setMessage(null);
                        }}
                        className="min-h-11 rounded-[9px] bg-navy px-3.5 text-caption font-semibold text-white"
                      >
                        {expanded ? "Cancel" : "Handle"}
                      </button>
                    )}
                  </div>
                </div>

                <ul className="mt-3 space-y-1.5">
                  {g.reports.slice(0, expanded ? undefined : 3).map((r) => (
                    <li key={r.id} className="rounded-[9px] bg-paper px-3 py-2 text-caption">
                      <span className="font-semibold">{r.reportedByName}</span>
                      <span className="text-grey"> · {new Date(r.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}</span>
                      <div className="mt-0.5 whitespace-pre-wrap text-meta">{r.reason}</div>
                      {r.resolution && (
                        <div className="mt-1 text-grey">
                          {RESOLUTION_LABELS[r.resolution] ?? r.resolution} by {r.reviewedByName}: {r.resolutionNote}
                        </div>
                      )}
                    </li>
                  ))}
                  {!expanded && g.reports.length > 3 && (
                    <li className="text-caption text-grey">+{g.reports.length - 3} more</li>
                  )}
                </ul>

                {expanded && (
                  <form
                    className="mt-3 rounded-[10px] border border-line-admin p-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      submit(g);
                    }}
                  >
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {actions.map((a) => (
                        <button
                          key={a}
                          type="button"
                          onClick={() => setAction(a)}
                          className={`min-h-11 rounded-[9px] px-3 text-caption font-semibold ${
                            action === a ? (a === "dismiss" ? "bg-navy text-white" : "bg-red text-white") : "border border-line-admin bg-white text-ink"
                          }`}
                        >
                          {ACTION_LABELS[a]}
                        </button>
                      ))}
                    </div>
                    <label className="mb-1 block text-caption text-grey" htmlFor={`note-${g.targetId}`}>
                      What did you find? (kept on the record)
                    </label>
                    <textarea
                      id={`note-${g.targetId}`}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="mb-2 min-h-[64px] w-full resize-y rounded-[10px] border border-line-admin p-2.5 text-meta focus:outline-none focus:ring-1 focus:ring-blue"
                      placeholder={action === "dismiss" ? "e.g. Called the poster, listing is genuine" : "e.g. Same photos as a listing in Ajah, poster not reachable"}
                    />
                    <button
                      type="submit"
                      disabled={busy || note.trim().length < 3}
                      className={`min-h-11 rounded-[9px] px-4 text-meta font-semibold text-white disabled:opacity-50 ${action === "dismiss" ? "bg-navy" : "bg-red"}`}
                    >
                      {busy ? "Saving…" : `${ACTION_LABELS[action]} (closes all ${g.reportCount})`}
                    </button>
                  </form>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
