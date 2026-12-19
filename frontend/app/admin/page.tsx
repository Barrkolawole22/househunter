"use client";

import Link from "next/link";
import { KpiCard } from "@/components/admin/KpiCard";
import { KpiCardSkeleton } from "@/components/ui/Skeleton";
import { useCachedData, isObjectWith } from "@/lib/use-cached-data";
import { useAuth } from "@/lib/auth-context";
import { getDashboardData, type DashboardKpis, type DashboardAlert } from "@/lib/api/admin";

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const { data, isLoading } = useCachedData<{
    kpis: DashboardKpis;
    chartValues: number[];
    attentionItems: DashboardAlert[];
  }>("admin-dashboard", getDashboardData, { validate: isObjectWith("kpis", "chartValues", "attentionItems") });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div>
      <div className="mb-4.5 flex items-center justify-between">
        <div>
          <div className="font-display text-title font-semibold">
            {greeting}{user?.name ? `, ${user.name}` : ""}
          </div>
          <div className="mt-0.5 text-caption text-grey">{today}</div>
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3.5 lg:grid-cols-5">
        {isLoading || !data ? (
          <>
            <KpiCardSkeleton />
            <KpiCardSkeleton />
            <KpiCardSkeleton />
            <KpiCardSkeleton />
            <KpiCardSkeleton />
          </>
        ) : (
          <>
            <KpiCard label="Pending review" value={data.kpis.pendingReview} delta="Needs action" direction="down" />
            <KpiCard
              label="Open disputes"
              value={data.kpis.openDisputes}
              delta={data.kpis.openDisputesNote}
              direction="down"
            />
            <KpiCard
              label="Listings live"
              value={data.kpis.listingsLive}
              delta={data.kpis.listingsLiveNote}
              direction="up"
            />
            <Link href="/admin/revenue">
              <KpiCard
                label="Revenue this month"
                value={data.kpis.serviceFeesMtd}
                delta={data.kpis.serviceFeesNote}
                direction="up"
              />
            </Link>
            <Link href="/admin/support">
              <KpiCard
                label="Open tickets"
                value={data.kpis.openTickets}
                delta={data.kpis.openTickets > 0 ? "Awaiting reply" : ""}
                direction="down"
              />
            </Link>
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <div className="rounded-[14px] border border-line-admin bg-white p-4">
          <div className="mb-3 text-meta font-semibold">Listings posted, last 14 days</div>
          <div className="flex h-[120px] items-end gap-2">
            {(data?.chartValues ?? Array(14).fill(20)).map((v, i) => (
              <div
                key={i}
                className="flex-1 rounded-t bg-primary"
                style={{ height: `${v}%` }}
              />
            ))}
          </div>
        </div>
        <div className="rounded-[14px] border border-line-admin bg-white p-4">
          <div className="mb-3 text-meta font-semibold">Needs your attention</div>
          {(data?.attentionItems ?? []).map((item) => (
            <div key={item.id} className="flex items-center gap-2 py-2 text-meta">
              <span className="h-4 w-4 flex-shrink-0 rounded-full bg-amber" />
              {item.label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
