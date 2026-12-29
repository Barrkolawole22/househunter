"use client";

import { useState } from "react";
import { DataTable, Btn } from "@/components/admin/DataTable";
import { StatusPill } from "@/components/ui/StatusPill";
import { TableRowSkeleton } from "@/components/ui/Skeleton";
import { useCachedData, isList, isObjectWith } from "@/lib/use-cached-data";
import {
  getLedgerPage,
  getUsersPage,
  getWithdrawalRequests,
  approveWithdrawal,
  rejectWithdrawal,
  getOccupantPayouts,
  releaseOccupantPayout,
  overrideReleasePayout,
  downloadLedgerCsv,
  recheckPayment,
  staffErrorMessage,
  type Paged,
  type LedgerFilters,
  type AdminUserWith2fa,
} from "@/lib/api/admin";
import { formatNaira } from "@/lib/format";
import type { Transaction, WithdrawalRequest, OccupantPayout } from "@/lib/types";
import { Pager, inputClass } from "@/components/admin/Pager";

const TABS = ["Ledger", "Wallet fund states", "Withdrawal requests", "Occupant payouts", "Payment check"] as const;

const TX_TYPES = [
  "wallet_funding",
  "viewing_deposit",
  "deposit_released",
  "deposit_applied",
  "lost_queue_refund",
  "tier1_refund",
  "admin_refund",
  "unclaimed_funds_refund",
  "withdrawal",
  "balance_payment",
  "commitment_fee",
  "occupant_incentive",
  "referral_credit",
];

/** Refund policy section 9: "my payment went through but my wallet wasn't credited". */
function PaymentCheck() {
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="max-w-xl rounded-[14px] border border-line-admin bg-white p-5">
      <div className="mb-1 text-meta font-semibold">Check a payment with Paystack</div>
      <p className="mb-3 text-caption text-grey">
        For a customer who paid but whose wallet (or commitment fee) wasn’t updated. Paste the Paystack reference from
        their receipt. If Paystack confirms the payment and it was missed, it’s credited now. Checking an
        already-credited payment changes nothing.
      </p>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMsg(null);
          try {
            const r = await recheckPayment(ref.trim());
            setMsg(
              !r.success
                ? { ok: false, text: `Not credited: ${r.reason ?? "Paystack didn't confirm this payment."}` }
                : r.alreadyProcessed
                ? { ok: true, text: "This payment was already credited. Nothing changed." }
                : { ok: true, text: `Found and credited (${(r.type ?? "").replace(/_/g, " ")}).` }
            );
          } catch (err) {
            setMsg({ ok: false, text: staffErrorMessage(err) });
          } finally {
            setBusy(false);
          }
        }}
      >
        <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Paystack reference" className={`${inputClass} min-w-[240px] flex-1 font-data`} />
        <Btn variant="approve" disabled={busy || ref.trim().length < 4}>{busy ? "Checking…" : "Check payment"}</Btn>
      </form>
      {msg && <div role="status" className={`mt-3 rounded-lg px-3 py-2 text-meta ${msg.ok ? "bg-green-soft text-green" : "bg-red-soft text-red"}`}>{msg.text}</div>}
    </div>
  );
}

export default function AdminPaymentsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Ledger");
  const [ledgerPage, setLedgerPage] = useState(1);
  const [draft, setDraft] = useState<LedgerFilters>({});
  const [filters, setFilters] = useState<LedgerFilters>({});
  const ledgerKey = `admin-ledger-${ledgerPage}-${JSON.stringify(filters)}`;
  const { data: ledger, isLoading: loadingTx } = useCachedData<Paged<Transaction>>(
    ledgerKey,
    () => getLedgerPage({ ...filters, page: ledgerPage }),
    { validate: isObjectWith("items", "total") }
  );
  const transactions = ledger?.items;
  const [walletPage, setWalletPage] = useState(1);
  const [walletOnlyCredit, setWalletOnlyCredit] = useState(false);
  const { data: walletData, isLoading: loadingUsers } = useCachedData<Paged<AdminUserWith2fa>>(
    `admin-wallets-${walletPage}-${walletOnlyCredit}`,
    () => getUsersPage({ page: walletPage, filter: walletOnlyCredit ? "locked_credit" : undefined }),
    { validate: isObjectWith("items", "total") }
  );
  const users = walletData?.items;
  const [exporting, setExporting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const {
    data: withdrawals,
    isLoading: loadingWithdrawals,
    refresh: refreshWithdrawals,
  } = useCachedData<WithdrawalRequest[]>("admin-withdrawals", () => getWithdrawalRequests("pending"), { validate: isList });
  const {
    data: payouts,
    isLoading: loadingPayouts,
    refresh: refreshPayouts,
  } = useCachedData<OccupantPayout[]>("admin-occupant-payouts", () => getOccupantPayouts(), { validate: isList });

  const [busyId, setBusyId] = useState<string | null>(null);

  // Batch 16: failures used to be swallowed (the button just re-enabled). Now they show.
  const act = async (id: string, fn: () => Promise<unknown>, after: () => void) => {
    setBusyId(id);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(staffErrorMessage(err));
    } finally {
      setBusyId(null);
      after();
    }
  };
  const handleApproveWithdrawal = (w: WithdrawalRequest) => {
    if (!window.confirm(`Pay ${formatNaira(w.amount)} to ${w.bankAccount.accountName} (${w.bankAccount.accountNumber}) now?`)) return;
    act(w.id, () => approveWithdrawal(w.id), refreshWithdrawals);
  };
  const handleRejectWithdrawal = (id: string) => {
    const reason = window.prompt("Reason for rejecting this withdrawal?");
    if (!reason) return;
    act(id, () => rejectWithdrawal(id, reason), refreshWithdrawals);
  };
  const handleReleasePayout = (id: string) => act(id, () => releaseOccupantPayout(id), refreshPayouts);
  const handleOverridePayout = (p: OccupantPayout) => {
    const reason = window.prompt(
      `Release ${formatNaira(p.amount)} to ${p.occupantName} without both renter confirmations? This is recorded. Reason:`
    );
    if (!reason?.trim()) return;
    act(p.id, () => overrideReleasePayout(p.id, reason.trim()), refreshPayouts);
  };
  const exportCsv = async () => {
    setExporting(true);
    setActionError(null);
    try {
      await downloadLedgerCsv(filters);
    } catch (err) {
      setActionError(staffErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <div className="mb-4.5">
        <div className="font-display text-title font-semibold">Payments & Wallets</div>
        <div className="mt-0.5 text-caption text-grey">All escrow, refund, and payout activity</div>
      </div>

      <div className="-mx-1 mb-3.5 flex gap-1.5 overflow-x-auto px-1">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`shrink-0 whitespace-nowrap rounded-[9px] px-3.5 py-[7px] text-caption font-semibold ${
              tab === t ? "bg-navy text-white" : "text-grey"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {actionError && <div role="alert" className="mb-3 rounded-lg bg-red-soft px-3 py-2 text-meta text-red">{actionError}</div>}

      {tab === "Payment check" ? (
        <PaymentCheck />
      ) : tab === "Wallet fund states" ? (
        <>
        <label className="mb-3 flex min-h-11 items-center gap-2 text-meta">
          <input
            type="checkbox"
            checked={walletOnlyCredit}
            onChange={(e) => {
              setWalletOnlyCredit(e.target.checked);
              setWalletPage(1);
            }}
            className="h-4 w-4"
          />
          Only people with reusable credit (refund from Users → View → Refund)
        </label>
        <DataTable
          columns={[
            "User",
            "Withdrawable (unapplied)",
            "Locked (reuse)",
            "Withdrawable (refunded)",
            "Total balance",
          ]}
        >
          {loadingUsers || !users ? (
            <>
              <TableRowSkeleton />
              <TableRowSkeleton />
              <TableRowSkeleton />
            </>
          ) : (
            users
              .map((u) => {
                const b = u.walletBreakdown ?? {
                  withdrawable_unapplied: 0,
                  locked_to_reuse: 0,
                  withdrawable_refunded: 0,
                };
                return (
                  <tr key={u.id}>
                    <td className="border-b border-line-admin px-2.5 py-2.5 font-semibold">{u.name}</td>
                    <td className="border-b border-line-admin px-2.5 py-2.5 font-data">
                      {b.withdrawable_unapplied > 0 ? (
                        <StatusPill status="withdrawable" label={formatNaira(b.withdrawable_unapplied)} />
                      ) : (
                        <span className="text-grey">{formatNaira(0)}</span>
                      )}
                    </td>
                    <td className="border-b border-line-admin px-2.5 py-2.5 font-data">
                      {b.locked_to_reuse > 0 ? (
                        <StatusPill status="locked" label={formatNaira(b.locked_to_reuse)} />
                      ) : (
                        <span className="text-grey">{formatNaira(0)}</span>
                      )}
                    </td>
                    <td className="border-b border-line-admin px-2.5 py-2.5 font-data">
                      {b.withdrawable_refunded > 0 ? (
                        <StatusPill status="withdrawable" label={formatNaira(b.withdrawable_refunded)} />
                      ) : (
                        <span className="text-grey">{formatNaira(0)}</span>
                      )}
                    </td>
                    <td className="border-b border-line-admin px-2.5 py-2.5 font-data font-semibold">
                      {formatNaira(u.walletBalance)}
                    </td>
                  </tr>
                );
              })
          )}
        </DataTable>
        {walletData && <Pager page={walletData.page} total={walletData.total} limit={walletData.limit} hasMore={walletData.hasMore} onPage={setWalletPage} />}
        </>
      ) : tab === "Withdrawal requests" ? (
        <DataTable columns={["User", "Amount", "Bank account", "Status", "Action"]}>
          {loadingWithdrawals || !withdrawals ? (
            <>
              <TableRowSkeleton />
              <TableRowSkeleton />
            </>
          ) : withdrawals.length === 0 ? (
            <tr>
              <td colSpan={5} className="p-8 text-center text-meta text-grey">
                No pending withdrawal requests.
              </td>
            </tr>
          ) : (
            withdrawals.map((w) => (
              <tr key={w.id}>
                <td className="border-b border-line-admin px-2.5 py-2.5 font-semibold">
                  {w.userName}
                  {w.reason === "account_closure" && (
                    <span className="ml-2 rounded-full bg-red-soft px-2 py-0.5 text-caption text-red">Account closed</span>
                  )}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5 font-data">
                  {formatNaira(w.amount)}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5 text-grey">
                  {w.bankAccount.accountName} · {w.bankAccount.accountNumber}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  <StatusPill status="pending" label="Pending" />
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  <div className="flex gap-1.5">
                    <Btn
                      variant="approve"
                      disabled={busyId === w.id}
                      onClick={() => handleApproveWithdrawal(w)}
                    >
                      Approve
                    </Btn>
                    {w.reason !== "account_closure" && (
                    <Btn
                      variant="reject"
                      disabled={busyId === w.id}
                      onClick={() => handleRejectWithdrawal(w.id)}
                    >
                      Reject
                    </Btn>
                    )}
                  </div>
                </td>
              </tr>
            ))
          )}
        </DataTable>
      ) : tab === "Occupant payouts" ? (
        <DataTable columns={["Occupant", "Listing", "Amount", "Handover confirmed", "Status", "Action"]}>
          {loadingPayouts || !payouts ? (
            <>
              <TableRowSkeleton />
              <TableRowSkeleton />
            </>
          ) : payouts.length === 0 ? (
            <tr>
              <td colSpan={6} className="p-8 text-center text-meta text-grey">
                No occupant payouts yet.
              </td>
            </tr>
          ) : (
            payouts.map((p) => (
              <tr key={p.id}>
                <td className="border-b border-line-admin px-2.5 py-2.5 font-semibold">
                  {p.occupantName}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">{p.listingTitle}</td>
                <td className="border-b border-line-admin px-2.5 py-2.5 font-data">
                  {formatNaira(p.amount)}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  {p.landlordIntroConfirmed && p.handoverSupportConfirmed ? "Yes" : "Partial"}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  <StatusPill
                    status={p.status === "paid" ? "verified" : p.status === "payable" ? "withdrawable" : "locked"}
                    label={p.status}
                  />
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  <div className="flex gap-1.5">
                    <Btn
                      variant="approve"
                      disabled={p.status === "paid" || !(p.landlordIntroConfirmed && p.handoverSupportConfirmed) || busyId === p.id}
                      onClick={() => handleReleasePayout(p.id)}
                    >
                      Release
                    </Btn>
                    {p.status !== "paid" && p.appealStatus === "pending" && (
                      <Btn variant="reject" disabled={busyId === p.id} onClick={() => handleOverridePayout(p)} title={p.appealNote}>
                        Override (appeal)
                      </Btn>
                    )}
                  </div>
                </td>
              </tr>
            ))
          )}
        </DataTable>
      ) : (
        <>
        <form
          className="mb-3 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setLedgerPage(1);
            setFilters({ ...draft });
          }}
        >
          <input value={draft.q ?? ""} onChange={(e) => setDraft({ ...draft, q: e.target.value })} placeholder="User name" className={`${inputClass} w-44`} />
          <select value={draft.type ?? ""} onChange={(e) => setDraft({ ...draft, type: e.target.value || undefined })} className={inputClass} aria-label="Type">
            <option value="">All types</option>
            {TX_TYPES.map((t) => (
              <option key={t} value={t}>{t.replace(/_/g, " ")}</option>
            ))}
          </select>
          <label className="text-caption text-grey">
            From
            <input type="date" value={draft.from ?? ""} onChange={(e) => setDraft({ ...draft, from: e.target.value || undefined })} className={`${inputClass} ml-1`} />
          </label>
          <label className="text-caption text-grey">
            To
            <input type="date" value={draft.to ?? ""} onChange={(e) => setDraft({ ...draft, to: e.target.value || undefined })} className={`${inputClass} ml-1`} />
          </label>
          <button type="submit" className="min-h-11 rounded-[9px] bg-navy px-4 text-meta font-semibold text-white">Filter</button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={exporting}
            className="min-h-11 rounded-[9px] border border-line-admin bg-white px-4 text-meta font-semibold disabled:opacity-50"
          >
            {exporting ? "Preparing…" : "Export CSV"}
          </button>
        </form>
        <DataTable columns={["User", "Type", "Listing", "Amount", "State", "Date"]}>
          {loadingTx || !transactions ? (
            <>
              <TableRowSkeleton />
              <TableRowSkeleton />
              <TableRowSkeleton />
            </>
          ) : (
            transactions.map((t) => (
              <tr key={t.id}>
                <td className="border-b border-line-admin px-2.5 py-2.5 font-semibold">{t.userName}</td>
                <td className="border-b border-line-admin px-2.5 py-2.5">{t.type.replace(/_/g, " ")}</td>
                <td className="border-b border-line-admin px-2.5 py-2.5">{t.listingTitle}</td>
                <td
                  className={`border-b border-line-admin px-2.5 py-2.5 font-data font-semibold ${
                    t.amount < 0 ? "text-red" : "text-green"
                  }`}
                >
                  {t.amount < 0 ? "−" : "+"}
                  {formatNaira(Math.abs(t.amount))}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  <StatusPill status={t.state} label={t.state} />
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5 text-grey">{t.dateLabel}</td>
              </tr>
            ))
          )}
        </DataTable>
        {ledger && <Pager page={ledger.page} total={ledger.total} limit={ledger.limit} hasMore={ledger.hasMore} onPage={setLedgerPage} />}
        </>
      )}
    </div>
  );
}
