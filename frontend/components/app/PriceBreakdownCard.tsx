import { formatNaira } from "@/lib/format";
import type { Listing } from "@/lib/types";

/**
 * "What you pay". Same numbers as before, laid out so the order of payments is
 * clear: the viewing deposit is paid to book an inspection and counts toward the
 * service fee; the rest of the fee is only due if you take the place.
 */
export function PriceBreakdownCard({
  listing,
  showSavings = true,
}: {
  listing: Listing;
  showSavings?: boolean;
}) {
  const depositCovers = Math.min(listing.viewingDeposit, listing.serviceFee);
  return (
    <section aria-labelledby={`pay-${listing.id}`} className="mb-4">
      <h2 id={`pay-${listing.id}`} className="mb-3 text-title font-semibold">
        What you pay
      </h2>
      <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
        <Row label="Annual rent" hint="The yearly rent on this home" amount={listing.price} />
        <Row
          label={`GoodNeighbour service fee`}
          hint={`${listing.serviceFeePercent}% of the rent, paid in two parts`}
          amount={listing.serviceFee}
          strong
        />
        <div className="border-t border-line bg-paper/60 px-4 py-3">
          <SubRow label="Viewing deposit, to book an inspection" amount={depositCovers} />
          <SubRow
            label="Balance, only if you take this home"
            amount={listing.balancePayment}
          />
          <p className="mt-1.5 text-caption text-muted">
            The viewing deposit is reusable on any listing until you take one.
          </p>
        </div>
        {listing.agencyFee !== undefined && (
          <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-meta text-muted">
            <span>A typical agency fee, for comparison</span>
            <span className="tabular-nums line-through">{formatNaira(listing.agencyFee)}</span>
          </div>
        )}
        {showSavings && listing.savings !== undefined && listing.savings > 0 && (
          <div className="flex items-center justify-between gap-3 bg-primary-soft px-4 py-3 text-primary-ink">
            <span className="text-meta font-semibold">You save versus a typical agent</span>
            <span className="text-body font-bold tabular-nums">{formatNaira(listing.savings)}</span>
          </div>
        )}
      </div>
    </section>
  );
}

function Row({ label, hint, amount, strong }: { label: string; hint: string; amount: number; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 border-t border-line px-4 py-3.5 first:border-t-0">
      <span>
        <span className="block text-body font-medium">{label}</span>
        <span className="block text-meta text-muted">{hint}</span>
      </span>
      <span className={`flex-none tabular-nums ${strong ? "text-body font-bold text-accent-ink" : "text-body font-semibold"}`}>
        {formatNaira(amount)}
      </span>
    </div>
  );
}

function SubRow({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="flex items-center justify-between gap-3 py-0.5 text-meta">
      <span className="text-ink/80">{label}</span>
      <span className="tabular-nums font-medium">{formatNaira(amount)}</span>
    </div>
  );
}
