"use client";

import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useCachedData, isList } from "@/lib/use-cached-data";
import { formatNaira } from "@/lib/format";
import { getMyTransactions, type WalletTransactionRow } from "@/lib/api/activity";

interface TypeInfo {
  label: string;
  detail: string;
  /** "applied" rows record where held money went but don't change spendable balance. */
  kind: "credit" | "debit" | "applied";
}

const TYPE_INFO: Record<string, TypeInfo> = {
  wallet_funding: { label: "Wallet funded", detail: "Added to your balance", kind: "credit" },
  viewing_deposit: { label: "Viewing deposit", detail: "Held for your inspection", kind: "debit" },
  deposit_released: { label: "Deposit released", detail: "Back in your balance as reusable credit", kind: "credit" },
  deposit_applied: { label: "Deposit applied", detail: "Counted toward your service fee", kind: "applied" },
  lost_queue_refund: { label: "Deposit refunded", detail: "Returned to your balance", kind: "credit" },
  tier1_refund: { label: "Dispute refund", detail: "Returned after your claim was approved", kind: "credit" },
  admin_refund: { label: "Refund from GoodNeighbour", detail: "Added to your withdrawable balance by our team", kind: "credit" },
  unclaimed_funds_refund: { label: "Unused credit refunded", detail: "Returned to your balance", kind: "credit" },
  withdrawal: { label: "Withdrawal", detail: "Sent toward your bank account", kind: "debit" },
  balance_payment: { label: "Balance payment", detail: "Paid for your accepted house", kind: "debit" },
  commitment_fee: { label: "Listing commitment fee", detail: "Non-refundable posting fee", kind: "debit" },
  occupant_incentive: { label: "Poster incentive", detail: "Released after the renter confirmed", kind: "credit" },
  referral_credit: { label: "Referral credit", detail: "For inviting someone who leased. Usable on viewing deposits", kind: "credit" },
};

function TransactionRow({ t }: { t: WalletTransactionRow }) {
  const info = TYPE_INFO[t.type] ?? { label: t.type.replace(/_/g, " "), detail: "", kind: t.amount < 0 ? "debit" : "credit" };
  const when = new Date(t.createdAt);

  const amountText =
    info.kind === "applied"
      ? formatNaira(Math.abs(t.amount))
      : `${t.amount < 0 ? "−" : "+"}${formatNaira(Math.abs(t.amount))}`;
  const amountClass =
    info.kind === "applied" ? "text-muted" : t.amount < 0 ? "text-ink" : "text-primary";

  return (
    <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
      <div className="min-w-0">
        <div className="text-meta font-semibold">{info.label}</div>
        {t.listingTitle && (
          <div className="truncate text-caption text-muted">
            {t.listingId ? (
              <Link href={`/listings/${t.listingId}`} className="underline-offset-2 hover:underline">
                {t.listingTitle}
              </Link>
            ) : (
              t.listingTitle
            )}
          </div>
        )}
        {info.detail && <div className="text-caption text-muted">{info.detail}</div>}
        <div className="mt-0.5 text-caption text-ink/35">
          {when.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} ·{" "}
          {when.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
        </div>
      </div>
      <div className={`flex-shrink-0 font-data text-meta font-semibold ${amountClass}`}>{amountText}</div>
    </div>
  );
}

function TransactionsContent() {
  const { data, isLoading } = useCachedData("my-transactions", () => getMyTransactions().then((r) => r.transactions), { validate: isList });

  return (
    <AppScreen>
      <div className="px-5 pb-3 pt-6">
        <Link href="/profile" className="mb-1.5 inline-block text-caption font-semibold text-primary">
          ← Profile
        </Link>
        <div className="font-display text-title font-semibold">Transaction history</div>
        <div className="mt-0.5 text-meta leading-relaxed text-muted">
          Every movement of your money. Deposit releases and deposits applied to a service fee before this screen was
          added weren&apos;t recorded, so older ones may be missing.
        </div>
      </div>

      {isLoading || !data ? (
        <div className="px-5 pt-6 text-center text-meta text-muted">Loading…</div>
      ) : data.length === 0 ? (
        <div className="px-5 pt-10 text-center text-meta text-muted">No transactions yet.</div>
      ) : (
        <div className="border-t border-line">
          {data.map((t) => (
            <TransactionRow key={t.id} t={t} />
          ))}
        </div>
      )}
    </AppScreen>
  );
}

export default function TransactionsPage() {
  return (
    <RequireAuth>
      <TransactionsContent />
    </RequireAuth>
  );
}
