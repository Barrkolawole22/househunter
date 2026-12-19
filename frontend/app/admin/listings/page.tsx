"use client";

import { useState } from "react";
import Link from "next/link";
import { DataTable, Btn } from "@/components/admin/DataTable";
import { TableRowSkeleton } from "@/components/ui/Skeleton";
import { StatusPill } from "@/components/ui/StatusPill";
import { useCachedData, isList, isObjectWith } from "@/lib/use-cached-data";
import {
  getAdminListingsPage,
  getListingStates,
  approveListing,
  rejectListing,
  takeDownListing,
  staffErrorMessage,
  type Paged,
} from "@/lib/api/admin";
import type { Listing } from "@/lib/types";
import { Pager, inputClass } from "@/components/admin/Pager";

const TABS = [
  { id: "pending" as const, label: "Pending Review" },
  { id: "flagged" as const, label: "Flagged" },
  { id: "live" as const, label: "Live" },
  { id: "leased" as const, label: "Leased" },
  { id: "rejected" as const, label: "Rejected" },
  { id: "suspended" as const, label: "Suspended" },
];

const NIN_STATUS: Record<Listing["status"], { status: "pending" | "verified" | "rejected" | "flagged" | "leased" | "suspended"; label: string }> = {
  pending_review: { status: "pending", label: "Pending" },
  live: { status: "verified", label: "Matched" },
  leased: { status: "leased", label: "Matched" },
  rejected: { status: "rejected", label: "Mismatch" },
  flagged: { status: "flagged", label: "Flagged" },
  suspended: { status: "suspended", label: "Suspended" },
};

export default function AdminListingsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("pending");
  const [page, setPage] = useState(1);
  const [state, setState] = useState("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const { data, isLoading, refresh } = useCachedData<Paged<Listing>>(
    `admin-listings-page-${tab}-${page}-${state}-${search}`,
    () => getAdminListingsPage({ tab, page, state: state || undefined, q: search || undefined }),
    { validate: isObjectWith("items", "total") }
  );
  const listings = data?.items;
  const { data: states } = useCachedData<string[]>("admin-listing-states", getListingStates, { validate: isList, onError: "return" });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const act = async (id: string, fn: () => Promise<string | void>) => {
    setBusyId(id);
    setMsg(null);
    try {
      const done = await fn();
      if (done) setMsg({ ok: true, text: done });
      refresh();
    } catch (err) {
      setMsg({ ok: false, text: staffErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };
  const handleApprove = (id: string) => act(id, async () => { await approveListing(id); return "Approved. The listing is live."; });
  const handleReject = (id: string) => {
    const reason = window.prompt("Reason for rejecting (shown to the poster):");
    if (reason === null) return;
    act(id, async () => { await rejectListing(id, reason.trim() || undefined); return "Rejected."; });
  };
  const handleTakeDown = (l: Listing) => {
    const reason = window.prompt(`Take down “${l.title}”? Renters waiting on it get their viewing deposit back.\n\nReason (kept on record):`);
    if (!reason || reason.trim().length < 3) return;
    act(l.id, async () => {
      const r = await takeDownListing(l.id, reason.trim());
      return `Taken down. ${r.refunded} renter(s) refunded${r.failed ? `, ${r.failed} refund(s) failed: check the ledger` : ""}.`;
    });
  };

  return (
    <div>
      <div className="mb-4.5">
        <div className="font-display text-title font-semibold">Listings</div>
        <div className="mt-0.5 text-caption text-grey">
          {data ? data.total.toLocaleString("en-NG") : "…"} {tab}
        </div>
      </div>

      <form
        className="mb-3 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setSearch(q.trim());
        }}
      >
        <select value={state} onChange={(e) => { setState(e.target.value); setPage(1); }} className={inputClass} aria-label="State">
          <option value="">All states</option>
          {(states ?? []).map((s) => (
            <option key={s} value={s}>{s === "Oyo" ? "Oyo (Ibadan)" : s}</option>
          ))}
        </select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title or area" className={`${inputClass} min-w-[200px] flex-1`} />
        <button type="submit" className="min-h-11 rounded-[9px] bg-navy px-4 text-meta font-semibold text-white">Search</button>
      </form>
      {msg && <div role="status" className={`mb-3 rounded-lg px-3 py-2 text-meta ${msg.ok ? "bg-green-soft text-green" : "bg-red-soft text-red"}`}>{msg.text}</div>}

      <div className="-mx-1 mb-3.5 flex gap-1.5 overflow-x-auto px-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => { setTab(t.id); setPage(1); }}
            className={`shrink-0 whitespace-nowrap rounded-[9px] px-3.5 py-[7px] text-caption font-semibold ${
              tab === t.id ? "bg-navy text-white" : "text-grey"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <DataTable columns={["Listing", "Occupant", "NIN", "Move-out", "Submitted", "Action"]}>
        {isLoading || !listings ? (
          <>
            <TableRowSkeleton />
            <TableRowSkeleton />
            <TableRowSkeleton />
          </>
        ) : listings.length === 0 ? (
          <tr>
            <td colSpan={6} className="p-8 text-center text-meta text-grey">
              Nothing here right now.
            </td>
          </tr>
        ) : (
          listings.map((listing) => {
            const nin = NIN_STATUS[listing.status];
            return (
              <tr key={listing.id}>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className={`h-9 w-9 flex-shrink-0 rounded-lg ${listing.thumbnailGradient}`} />
                    <div>
                      <div className="font-semibold">{listing.title}</div>
                      <div className="text-caption text-grey">{[listing.areaTag, listing.state].filter(Boolean).join(", ")}</div>
                    </div>
                  </div>
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">{listing.poster.name}</td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  <StatusPill status={nin.status} label={nin.label} />
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  {listing.poster.movingOutLabel.replace("Moving out in ", "")}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">{listing.postedDaysAgo} days ago</td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  <div className="flex gap-1.5">
                    {tab === "pending" ? (
                      <>
                        <Link
                          href={`/admin/listings/${listing.id}`}
                          className="rounded-[9px] bg-paper px-3.5 py-2 text-caption font-semibold text-ink"
                        >
                          Review
                        </Link>
                        <Btn variant="approve" disabled={busyId === listing.id} onClick={() => handleApprove(listing.id)}>
                          Approve
                        </Btn>
                        <Btn variant="reject" disabled={busyId === listing.id} onClick={() => handleReject(listing.id)}>
                          Reject
                        </Btn>
                      </>
                    ) : tab === "live" || tab === "flagged" ? (
                      <>
                        <Link
                          href={`/admin/listings/${listing.id}`}
                          className="rounded-[9px] bg-paper px-3.5 py-2 text-caption font-semibold text-ink"
                        >
                          Review
                        </Link>
                        <Btn variant="reject" disabled={busyId === listing.id} onClick={() => handleTakeDown(listing)}>
                          Take down
                        </Btn>
                      </>
                    ) : (
                      <Link
                        href={`/admin/listings/${listing.id}`}
                        className="rounded-[9px] bg-paper px-3.5 py-2 text-caption font-semibold text-ink"
                      >
                        Review
                      </Link>
                    )}
                  </div>
                </td>
              </tr>
            );
          })
        )}
      </DataTable>
      {data && <Pager page={data.page} total={data.total} limit={data.limit} hasMore={data.hasMore} onPage={setPage} />}
    </div>
  );
}
