"use client";

import { useState, Fragment } from "react";
import { DataTable } from "@/components/admin/DataTable";
import { TableRowSkeleton } from "@/components/ui/Skeleton";
import { useCachedData, isObjectWith } from "@/lib/use-cached-data";
import { getAuditLogPage, type AuditLogEntryFull, type Paged } from "@/lib/api/admin";
import { Pager, inputClass } from "@/components/admin/Pager";

/** Plain-English summary of an admin action's path, e.g. "Refund" for /users/:id/refund. */
function describe(e: AuditLogEntryFull): string {
  const p = e.path.replace(/^\/api\/admin\//, "").replace(/\?.*$/, "");
  const rules: [RegExp, string][] = [
    [/listings\/[^/]+\/approve$/, "Approved listing"],
    [/listings\/[^/]+\/reject$/, "Rejected listing"],
    [/listings\/[^/]+\/take-down$/, "Took down listing"],
    [/listings\/[^/]+\/call-log\/confirm$/, "Marked landlord confirmed"],
    [/listings\/[^/]+\/call-log$/, "Logged landlord call"],
    [/withdrawals\/[^/]+\/approve$/, "Approved withdrawal"],
    [/withdrawals\/[^/]+\/reject$/, "Rejected withdrawal"],
    [/occupant-payouts\/[^/]+\/override-release$/, "Override-released payout"],
    [/occupant-payouts\/[^/]+\/release$/, "Released payout"],
    [/payments\/recheck$/, "Re-checked a payment"],
    [/ledger\.csv$/, "Exported ledger CSV"],
    [/users\/[^/]+\/refund$/, "Refunded a user"],
    [/users\/[^/]+\/role$/, "Changed a role"],
    [/users\/[^/]+\/nin$/, "Manual NIN decision"],
    [/users\/[^/]+\/reset-2fa$/, "Reset two-step sign-in"],
    [/users\/[^/]+\/suspend$/, "Suspended user"],
    [/users\/[^/]+\/reinstate$/, "Reinstated user"],
    [/users\/[^/]+\/delete$/, "Deleted user"],
    [/users\/[^/]+\/flag$/, "Flagged user"],
    [/reports\/.+\/resolve$/, "Handled reports"],
    [/disputes\/[^/]+\/resolve$/, "Decided dispute"],
    [/applications\/[^/]+\/forfeit$/, "Forfeited deposit"],
    [/lifecycle-alerts\/[^/]+\/suspend$/, "Suspended listing (lifecycle)"],
    [/support\/threads\/[^/]+\/reply$/, "Replied to support"],
    [/support\/threads\/[^/]+\/close$/, "Closed support thread"],
  ];
  return rules.find(([rx]) => rx.test(p))?.[1] ?? `${e.method} ${p}`;
}

export default function AdminAuditLogPage() {
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState({ q: "", from: "", to: "" });
  const [filters, setFilters] = useState({ q: "", from: "", to: "" });
  const [open, setOpen] = useState<string | null>(null);
  const { data, isLoading } = useCachedData<Paged<AuditLogEntryFull>>(
    `admin-audit-${page}-${JSON.stringify(filters)}`,
    () => getAuditLogPage({ page, ...filters }),
    { validate: isObjectWith("items", "total") }
  );
  const entries = data?.items;

  return (
    <div>
      <div className="mb-4.5">
        <div className="font-display text-title font-semibold">Audit Log</div>
        <div className="mt-0.5 text-caption text-grey">Every admin action and export, most recent first. Codes and account numbers are hidden.</div>
      </div>
      <form
        className="mb-3 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setFilters({ ...draft });
        }}
      >
        <input value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} placeholder="Admin name or action, e.g. refund" className={`${inputClass} min-w-[220px] flex-1`} />
        <label className="text-caption text-grey">
          From <input type="date" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} className={`${inputClass} ml-1`} />
        </label>
        <label className="text-caption text-grey">
          To <input type="date" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} className={`${inputClass} ml-1`} />
        </label>
        <button type="submit" className="min-h-11 rounded-[9px] bg-navy px-4 text-meta font-semibold text-white">Filter</button>
      </form>
      <DataTable columns={["Admin", "Action", "Result", "When", ""]}>
        {isLoading || !entries ? (
          <>
            <TableRowSkeleton />
            <TableRowSkeleton />
            <TableRowSkeleton />
          </>
        ) : entries.length === 0 ? (
          <tr>
            <td colSpan={5} className="p-8 text-center text-meta text-grey">
              No admin actions match.
            </td>
          </tr>
        ) : (
          entries.map((e) => (
            <Fragment key={e.id}>
              <tr>
                <td className="border-b border-line-admin px-2.5 py-2.5 font-semibold">{e.adminName}</td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  {describe(e)}
                  <div className="font-data text-caption text-grey">{e.path}</div>
                </td>
                <td className={`border-b border-line-admin px-2.5 py-2.5 font-data ${e.statusCode >= 400 ? "text-red" : "text-green"}`}>
                  {e.statusCode >= 400 ? `Failed (${e.statusCode})` : "Done"}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5 text-grey">
                  {new Date(e.createdAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  {e.body && Object.keys(e.body).length > 0 && (
                    <button onClick={() => setOpen(open === e.id ? null : e.id)} className="min-h-11 text-caption font-semibold text-blue">
                      {open === e.id ? "Hide" : "Details"}
                    </button>
                  )}
                </td>
              </tr>
              {open === e.id && e.body && (
                <tr>
                  <td colSpan={5} className="border-b border-line-admin bg-paper px-4 py-3">
                    <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-caption">
                      {Object.entries(e.body).map(([k, v]) => (
                        <Fragment key={k}>
                          <dt className="text-grey">{k}</dt>
                          <dd className="break-words">{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd>
                        </Fragment>
                      ))}
                    </dl>
                  </td>
                </tr>
              )}
            </Fragment>
          ))
        )}
      </DataTable>
      {data && <Pager page={data.page} total={data.total} limit={data.limit} hasMore={data.hasMore} onPage={setPage} />}
    </div>
  );
}
