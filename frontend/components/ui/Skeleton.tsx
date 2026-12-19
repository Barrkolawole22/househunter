export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-skeleton rounded-lg bg-paper-2 ${className}`} />;
}

export function ListingCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] bg-card shadow-[0_1px_2px_rgba(23,24,28,0.06)]">
      <Skeleton className="aspect-[4/3] w-full rounded-none" />
      <div className="p-4 pb-5">
        <Skeleton className="mb-2.5 h-6 w-28" />
        <Skeleton className="mb-2 h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    </div>
  );
}

export function HomeFeedSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading listings" className="grid grid-cols-1 gap-5 px-4 sm:grid-cols-2 lg:px-0 xl:grid-cols-3">
      <ListingCardSkeleton />
      <ListingCardSkeleton />
      <ListingCardSkeleton />
    </div>
  );
}

export function ListingDetailSkeleton() {
  return (
    <div>
      <Skeleton className="aspect-[4/3] max-h-[60dvh] w-full rounded-none" />
      <div className="p-5 pt-4.5">
        <Skeleton className="mb-2 h-6 w-5/6" />
        <Skeleton className="mb-4 h-3 w-1/2" />
        <Skeleton className="mb-4 h-16 w-full rounded-2xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export function TableRowSkeleton() {
  return (
    <tr>
      <td colSpan={6} className="p-2.5">
        <Skeleton className="h-9 w-full" />
      </td>
    </tr>
  );
}

export function KpiCardSkeleton() {
  return (
    <div className="rounded-[14px] border border-line-admin bg-white p-4 px-4">
      <Skeleton className="mb-2 h-2.5 w-20" />
      <Skeleton className="h-6 w-14" />
    </div>
  );
}
