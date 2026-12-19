"use client";

import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { TopBar } from "@/components/app/TopBar";
import { BottomNav } from "@/components/app/BottomNav";
import { RequireAuth } from "@/components/app/RequireAuth";
import { ActivityTabs } from "@/components/app/ActivityTabs";
import { ApplicationStatusPill } from "@/components/ui/ApplicationStatusPill";
import { useCachedData, isList } from "@/lib/use-cached-data";
import { resolveUploadUrl } from "@/lib/api-client";
import { formatNaira } from "@/lib/format";
import { applicationStatusInfo } from "@/lib/application-status";
import { getMyApplications, type MyApplication } from "@/lib/api/activity";
import { useNow } from "@/lib/hooks/useNow";

function ApplicationRow({ a }: { a: MyApplication }) {
  const info = applicationStatusInfo(a.status);
  const now = useNow();
  const slotPassed = a.slotDatetime ? new Date(a.slotDatetime).getTime() < now : false;
  const canBookSlot = !a.slotLabel && a.status === "awaiting_inspection" && a.listingStatus === "live";
  // Feedback is useful once the viewing time has passed, unless the deposit was
  // already refunded because the viewing never effectively happened.
  const canGiveFeedback = slotPassed && a.status !== "lost_queue_refunded";

  return (
    <div className="mx-5 mb-3 rounded-2xl border border-line p-3.5">
      <div className="flex gap-3">
        {a.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={resolveUploadUrl(a.photoUrl)} alt="" className="h-14 w-14 flex-shrink-0 rounded-xl object-cover" />
        ) : (
          <div className="h-14 w-14 flex-shrink-0 rounded-xl bg-primary/10" />
        )}
        <div className="min-w-0 flex-1">
          <Link href={`/listings/${a.listingId}`} className="block truncate text-meta font-semibold">
            {a.listingTitle}
          </Link>
          <div className="truncate text-caption text-muted">
            {[a.posterName, a.location].filter(Boolean).join(" · ")}
          </div>
          <div className="mt-1.5">
            <ApplicationStatusPill status={a.status} />
          </div>
        </div>
      </div>

      <div className="mt-2.5 text-meta text-ink/70">
        {a.slotLabel ? `Inspection: ${a.slotLabel}${slotPassed ? " (done)" : ""}` : "No inspection time booked yet"}
      </div>
      <div className="mt-1 text-caption leading-relaxed text-muted">
        Deposit <span className="font-data font-semibold text-accent-ink">{formatNaira(a.depositAmount)}</span>
        {info.depositNote ? ` — ${info.depositNote}` : ""}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          href={`/inspection/${a.applicationId}/chat`}
          className="rounded-full bg-primary px-3.5 py-1.5 text-caption font-semibold text-on-primary"
        >
          Message
        </Link>
        {canBookSlot && (
          <Link
            href={`/listings/${a.listingId}`}
            className="rounded-full border border-primary px-3.5 py-1.5 text-caption font-semibold text-primary"
          >
            Book a time
          </Link>
        )}
        {canGiveFeedback && (
          <Link
            href={`/inspection/${a.applicationId}/feedback`}
            className="rounded-full border border-line px-3.5 py-1.5 text-caption font-semibold text-ink/70"
          >
            Give feedback
          </Link>
        )}
      </div>
    </div>
  );
}

function ApplicationsPage() {
  const { data, isLoading } = useCachedData("my-applications", () => getMyApplications().then((r) => r.applications), { validate: isList });

  return (
    <AppScreen bottomNav={<BottomNav />}>
      <TopBar locationLabel={`Inspections (${data?.length ?? "…"})`} />
      <ActivityTabs />

      <div className="pt-3.5">
        {isLoading || !data ? (
          <div className="px-5 pt-8 text-center text-meta text-muted">Loading…</div>
        ) : data.length === 0 ? (
          <div className="px-5 pt-12 text-center">
            <div className="mb-1.5 font-display text-body font-semibold">No inspections yet</div>
            <div className="mb-4 text-meta leading-relaxed text-muted">
              When you apply to a listing, it shows up here with its status and where your deposit is.
            </div>
            <Link href="/" className="text-meta font-semibold text-primary">
              Browse listings
            </Link>
          </div>
        ) : (
          data.map((a) => <ApplicationRow key={a.applicationId} a={a} />)
        )}
      </div>
    </AppScreen>
  );
}

export default function Applications() {
  return (
    <RequireAuth>
      <ApplicationsPage />
    </RequireAuth>
  );
}
