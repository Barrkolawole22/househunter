"use client";

import { use } from "react";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { ApplicationStatusPill } from "@/components/ui/ApplicationStatusPill";
import { RatingDisplay } from "@/components/ui/StarRating";
import { useCachedData, isObjectWith } from "@/lib/use-cached-data";
import { getListingApplicants, type ListingApplicant } from "@/lib/api/activity";
import { useNow } from "@/lib/hooks/useNow";

const VERIFICATION_LABEL: Record<ListingApplicant["verification"], string> = {
  nin: "NIN verified",
  email: "Email verified",
  phone: "Phone verified",
};

function ApplicantRow({ a }: { a: ListingApplicant }) {
  const now = useNow();
  const slotTime = a.slotDatetime ? new Date(a.slotDatetime).getTime() : null;
  const slotPassed = slotTime !== null && slotTime < now;
  const canReportUnavailable = slotTime !== null && !slotPassed && a.status === "awaiting_inspection";
  const canGiveFeedback = slotPassed && a.status !== "lost_queue_refunded";

  return (
    <div className="mx-5 mb-3 rounded-2xl border border-line p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-meta font-semibold">
            #{a.applicantNumber} · {a.name}
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-caption text-muted">
            <span>{VERIFICATION_LABEL[a.verification]}</span>
            <RatingDisplay average={a.rating} count={a.ratingCount} />
          </div>
        </div>
        <ApplicationStatusPill status={a.status} />
      </div>

      <div className="mt-2.5 text-meta text-ink/70">
        {a.slotLabel ? `Inspection: ${a.slotLabel}${slotPassed ? " (done)" : ""}` : "No inspection time booked yet"}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          href={`/inspection/${a.applicationId}/chat`}
          className="rounded-full bg-primary px-3.5 py-1.5 text-caption font-semibold text-on-primary"
        >
          Message
        </Link>
        {canReportUnavailable && (
          <Link
            href={`/inspection/${a.applicationId}/unavailable`}
            className="rounded-full border border-line px-3.5 py-1.5 text-caption font-semibold text-ink/70"
          >
            I can&apos;t make it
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

function ApplicantsContent({ id }: { id: string }) {
  const { data, isLoading } = useCachedData(`applicants-${id}`, () => getListingApplicants(id), {
    validate: isObjectWith("listingTitle", "applicants"),
  });

  return (
    <AppScreen>
      <div className="px-5 pb-3 pt-6">
        <Link href="/profile" className="mb-1.5 inline-block text-caption font-semibold text-primary">
          ← Profile
        </Link>
        <div className="font-display text-title font-semibold">Applicants</div>
        {data && <div className="mt-0.5 text-meta text-muted">{data.listingTitle}</div>}
      </div>

      {isLoading || !data ? (
        <div className="px-5 pt-6 text-center text-meta text-muted">Loading…</div>
      ) : data.applicants.length === 0 ? (
        <div className="px-5 pt-10 text-center">
          <div className="mb-1.5 font-display text-body font-semibold">No applicants yet</div>
          <div className="text-meta leading-relaxed text-muted">
            When someone applies or books an inspection, they appear here. Keep your inspection dates up to date so
            people can book.
          </div>
          <Link href={`/post/availability/${id}`} className="mt-3 inline-block text-meta font-semibold text-primary">
            Manage inspection dates
          </Link>
        </div>
      ) : (
        data.applicants.map((a) => <ApplicantRow key={a.applicationId} a={a} />)
      )}
    </AppScreen>
  );
}

export default function ApplicantsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <RequireAuth>
      <ApplicantsContent id={id} />
    </RequireAuth>
  );
}
