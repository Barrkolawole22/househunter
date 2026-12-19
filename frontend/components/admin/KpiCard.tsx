export function KpiCard({
  label,
  value,
  delta,
  direction = "up",
}: {
  label: string;
  value: string | number;
  delta?: string;
  direction?: "up" | "down";
}) {
  return (
    <div className="rounded-[14px] border border-line-admin bg-white p-4 px-4">
      <div className="mb-2 font-data text-caption uppercase tracking-wide text-grey">{label}</div>
      <div className="font-display text-heading font-semibold">{value}</div>
      {delta && (
        <div className={`mt-1 text-caption font-semibold ${direction === "up" ? "text-green" : "text-red"}`}>
          {delta}
        </div>
      )}
    </div>
  );
}
