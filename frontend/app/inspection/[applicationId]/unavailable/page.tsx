"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { ApiError } from "@/lib/api-client";
import { getInspection, reportUnavailable, type InspectionContext } from "@/lib/api/inspections";

function UnavailableContent({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = use(params);
  const [ctx, setCtx] = useState<InspectionContext | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getInspection(applicationId)
      .then(setCtx)
      .catch((e) => setLoadError(e instanceof ApiError ? e.message : "Couldn't load this inspection."));
  }, [applicationId]);

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await reportUnavailable(applicationId, note.trim() || undefined);
      setDone(res.message);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <AppScreen>
        <div className="px-5 pt-10 text-center text-meta text-ink/60">{loadError}</div>
      </AppScreen>
    );
  }
  if (!ctx) return <AppScreen>{null}</AppScreen>;

  if (ctx.party !== "poster") {
    return (
      <AppScreen>
        <div className="px-5 pt-10 text-center text-meta text-ink/60">
          Only the poster of this listing can report being unavailable.
        </div>
      </AppScreen>
    );
  }

  const availabilityHref = `/post/availability/${ctx.listingId}`;
  const supportHref = `/support/new?listingId=${ctx.listingId}`;

  if (done) {
    return (
      <AppScreen>
        <div className="px-5 pt-12">
          <div className="mb-2 font-display text-title font-semibold">We&apos;ve let the customer know</div>
          <div className="mb-5 text-meta leading-relaxed text-ink/60">{done}</div>
          <Link
            href={availabilityHref}
            className="pressable mb-3 block rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary min-h-[52px] hover:bg-primary-hover"
          >
            Update my available dates
          </Link>
          <Link href={supportHref} className="block text-center text-meta font-semibold text-muted">
            Escalate to support
          </Link>
        </div>
      </AppScreen>
    );
  }

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          {error && <div className="mb-2 text-center text-caption text-red">{error}</div>}
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="w-full rounded-2xl bg-red py-3.5 text-center text-meta font-semibold text-white disabled:opacity-50"
          >
            {submitting ? "Sending…" : "Confirm I won't be available"}
          </button>
        </div>
      }
    >
      <div className="px-5 pt-5">
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Can&apos;t make this inspection?</div>
        <div className="mb-4 text-meta leading-relaxed text-ink/60">
          {ctx.listingTitle} — {ctx.slotLabel}. We&apos;ll notify the customer and our support team right away.
        </div>
        <div className="mb-4 rounded-2xl border border-accent bg-accent-soft p-3.5 text-meta leading-relaxed">
          <strong>Heads up:</strong> rescheduling multiple times can lead to your listing being deactivated. If your
          availability has changed, <Link href={availabilityHref} className="font-semibold text-primary">update your
          available dates</Link> instead so customers only book times you can keep.
        </div>
        <label className="mb-1.5 block text-meta font-medium text-ink">Reason (optional)</label>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          placeholder="e.g. Family emergency, I'll update my dates"
          className="min-h-[72px] w-full resize-none rounded-xl border border-line p-3 text-caption placeholder:text-ink/45 focus:outline-none focus:ring-1 focus:ring-blue"
        />
      </div>
    </AppScreen>
  );
}

export default function UnavailablePage(props: { params: Promise<{ applicationId: string }> }) {
  return (
    <RequireAuth>
      <UnavailableContent {...props} />
    </RequireAuth>
  );
}
