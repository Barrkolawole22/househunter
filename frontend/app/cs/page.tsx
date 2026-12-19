"use client";

import Link from "next/link";
import { KpiCard } from "@/components/admin/KpiCard";
import { KpiCardSkeleton } from "@/components/ui/Skeleton";
import { useCachedData, isObjectWith } from "@/lib/use-cached-data";
import { getCsDashboardData, type CsDashboardKpis } from "@/lib/api/admin";

export default function CsDashboardPage() {
  const { data, isLoading } = useCachedData<{ kpis: CsDashboardKpis }>(
    "cs-dashboard",
    getCsDashboardData,
    { validate: isObjectWith("kpis") }
  );

  return (
    <div>
      <div className="mb-4.5">
        <div className="font-display text-title font-semibold">CS overview</div>
        <div className="mt-0.5 text-caption text-grey">Tickets, poster verification calls, and status</div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {isLoading || !data ? (
          Array.from({ length: 4 }).map((_, i) => <KpiCardSkeleton key={i} />)
        ) : (
          <>
            <KpiCard label="Pending review" value={data.kpis.pendingReview} />
            <KpiCard label="Need verification call" value={data.kpis.listingsNeedingCall} />
            <KpiCard label="Open tickets" value={data.kpis.openTickets} />
            <KpiCard label="Open disputes" value={data.kpis.openDisputes} />
          </>
        )}
      </div>

      <div className="grid gap-3.5 lg:grid-cols-2">
        <Link
          href="/cs/listings"
          className="rounded-[14px] border border-line-admin bg-white p-4 hover:bg-paper"
        >
          <div className="mb-1 text-meta font-semibold">Poster verification calls →</div>
          <div className="text-meta text-grey">
            Listings awaiting a landlord confirmation call before they can go live.
          </div>
        </Link>
        <Link
          href="/cs/support"
          className="rounded-[14px] border border-line-admin bg-white p-4 hover:bg-paper"
        >
          <div className="mb-1 text-meta font-semibold">Support inbox →</div>
          <div className="text-meta text-grey">Open tickets from renters and posters.</div>
        </Link>
      </div>

      <div className="mt-5 rounded-[14px] bg-paper p-3.5 text-caption text-muted">
        Anything technical, a payment dispute, or a suspicious/serious issue — escalate to Admin
        rather than handling it here.
      </div>
    </div>
  );
}
