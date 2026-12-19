import { formatNaira } from "@/lib/format";

export function WalletBanner({
  balance,
  totalCost,
}: {
  balance: number;
  totalCost: number;
}) {
  return (
    <div className="mb-3.5 flex items-center justify-between rounded-xl bg-green/10 px-3.5 py-2.5">
      <span className="text-caption">Your {formatNaira(balance)} balance covers this</span>
      <span className="font-data text-meta font-semibold text-green">{formatNaira(totalCost)}</span>
    </div>
  );
}
