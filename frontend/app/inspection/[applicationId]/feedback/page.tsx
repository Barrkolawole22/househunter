"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { ApiError } from "@/lib/api-client";
import { uploadEvidenceFile } from "@/lib/api/applications";
import { StarRating } from "@/components/ui/StarRating";
import {
  getInspection,
  submitInspectionFeedback,
  type InspectionContext,
} from "@/lib/api/inspections";

function YesNo({
  value,
  onChange,
  yes = "Yes",
  no = "No",
}: {
  value: boolean | null;
  onChange: (v: boolean) => void;
  yes?: string;
  no?: string;
}) {
  return (
    <div className="flex gap-2">
      {[
        { v: true, label: yes },
        { v: false, label: no },
      ].map((o) => (
        <button
          key={String(o.v)}
          type="button"
          onClick={() => onChange(o.v)}
          className={`flex-1 rounded-xl border-[1.5px] px-3 py-2.5 text-meta font-medium ${
            value === o.v ? "border-blue bg-blue/5 text-blue" : "border-line"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Question({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-5 mb-4 rounded-[var(--radius-card)] border border-line bg-card p-4">
      <div className="mb-2.5 text-meta font-semibold">{title}</div>
      {children}
    </div>
  );
}

const textareaCls =
  "mt-2.5 min-h-[72px] w-full resize-none rounded-xl border border-line p-3 text-caption placeholder:text-ink/45 focus:outline-none focus:ring-1 focus:ring-blue";

function FeedbackContent({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = use(params);
  const [ctx, setCtx] = useState<InspectionContext | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // shared
  const [showedUp, setShowedUp] = useState<boolean | null>(null);
  const [hasReservations, setHasReservations] = useState<boolean | null>(null);
  const [rating, setRating] = useState(0);
  const [reservations, setReservations] = useState("");
  // poster
  const [hasComplaint, setHasComplaint] = useState<boolean | null>(null);
  const [complaint, setComplaint] = useState("");
  const [decision, setDecision] = useState<"taking_it" | "undecided" | "not_taking_it" | null>(null);
  // applicant
  const [addressCorrect, setAddressCorrect] = useState<boolean | null>(null);
  const [reason, setReason] = useState("");
  const [evidence, setEvidence] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getInspection(applicationId)
      .then(setCtx)
      .catch((e) => setLoadError(e instanceof ApiError ? e.message : "Couldn't load this inspection."));
  }, [applicationId]);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const res = await uploadEvidenceFile(applicationId, file);
        setEvidence((prev) => [...prev, res.url]);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Upload failed. Use a JPG/PNG/PDF (15MB) or MP4/MOV/WebM video (50MB).");
    } finally {
      setUploading(false);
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

  if (ctx.alreadySubmitted || submitted) {
    return (
      <AppScreen>
        <div className="px-5 pt-14 text-center">
          <div className="mb-2 font-display text-title font-semibold">Thanks — feedback received</div>
          <div className="mb-6 text-meta text-muted">
            Our team reviews every checklist. You don&apos;t need to do anything else.
          </div>
          <Link href="/" className="text-meta font-semibold text-blue">
            Back to home
          </Link>
        </div>
      </AppScreen>
    );
  }

  const isPoster = ctx.party === "poster";
  const other = ctx.otherPartyFirstName || (isPoster ? "the customer" : "the poster");

  const valid = isPoster
    ? showedUp !== null &&
      hasComplaint !== null &&
      (!hasComplaint || complaint.trim().length > 0) &&
      decision !== null &&
      hasReservations !== null &&
      (!hasReservations || reservations.trim().length > 0)
    : showedUp !== null &&
      addressCorrect !== null &&
      (showedUp !== false && addressCorrect !== false ? true : reason.trim().length > 0) &&
      (addressCorrect !== false || evidence.length > 0) &&
      hasReservations !== null &&
      (!hasReservations || reservations.trim().length > 0);

  const handleSubmit = async () => {
    if (!valid || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      if (isPoster) {
        await submitInspectionFeedback(applicationId, {
          showedUp: showedUp!,
          hasComplaint: hasComplaint!,
          complaint: hasComplaint ? complaint.trim() : undefined,
          applicantDecision: decision!,
          hasReservations: hasReservations!,
          reservations: hasReservations ? reservations.trim() : undefined,
          rating: rating > 0 ? rating : undefined,
        });
      } else {
        await submitInspectionFeedback(applicationId, {
          showedUp: showedUp!,
          addressCorrect: addressCorrect!,
          mismatchReason: showedUp === false || addressCorrect === false ? reason.trim() : undefined,
          evidenceUrls: evidence,
          hasReservations: hasReservations!,
          reservations: hasReservations ? reservations.trim() : undefined,
          rating: rating > 0 ? rating : undefined,
        });
      }
      setSubmitted(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          {error && <div className="mb-2 text-center text-caption text-red">{error}</div>}
          <button
            onClick={handleSubmit}
            disabled={!valid || submitting || uploading}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-50 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting ? "Submitting…" : "Submit checklist"}
          </button>
        </div>
      }
    >
      <div className="px-5 pb-4 pt-5">
        <div className="mb-2 text-caption font-semibold uppercase tracking-[0.08em] text-primary">
          {isPoster ? "POSTER CHECKLIST" : "CUSTOMER CHECKLIST"}
        </div>
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">{ctx.listingTitle}</div>
        <div className="text-meta leading-relaxed text-muted">
          Inspection: {ctx.slotLabel}. A few quick questions so we can move things along.
        </div>
      </div>

      <Question title={isPoster ? `Did ${other} show up?` : "Did you show up for the inspection?"}>
        <YesNo value={showedUp} onChange={setShowedUp} />
      </Question>

      {isPoster ? (
        <>
          <Question title={`Do you have any complaint about ${other}?`}>
            <YesNo value={hasComplaint} onChange={setHasComplaint} />
            {hasComplaint && (
              <textarea
                value={complaint}
                onChange={(e) => setComplaint(e.target.value)}
                placeholder="State your complaint explicitly"
                className={textareaCls}
              />
            )}
          </Question>

          <Question title={`Did ${other} decide to take the apartment?`}>
            {(
              [
                ["taking_it", "Yes, they're taking it"],
                ["undecided", "They're undecided"],
                ["not_taking_it", "No, they're not taking it"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setDecision(id)}
                className={`mb-2 w-full rounded-xl border-[1.5px] px-3.5 py-2.5 text-left text-meta font-medium last:mb-0 ${
                  decision === id ? "border-blue bg-blue/5" : "border-line"
                }`}
              >
                {label}
              </button>
            ))}
          </Question>

          <Question title={`Do you have any reservations about ${other}'s manner or anything else?`}>
            <YesNo value={hasReservations} onChange={setHasReservations} />
            {hasReservations && (
              <textarea
                value={reservations}
                onChange={(e) => setReservations(e.target.value)}
                placeholder="Tell us what concerned you"
                className={textareaCls}
              />
            )}
          </Question>

          <Question title={`Rate ${other}'s conduct (optional)`}>
            <StarRating value={rating} onChange={setRating} />
          </Question>
        </>
      ) : (
        <>
          <Question title="Was the address correct, as shown on the map?">
            <YesNo value={addressCorrect} onChange={setAddressCorrect} />
            {ctx.address && (
              <div className="mt-2 text-caption text-muted">Listed address: {ctx.address}</div>
            )}
          </Question>

          {(showedUp === false || addressCorrect === false) && (
            <Question title="What's your reason? Attach evidence (photo or video)">
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  addressCorrect === false
                    ? "What didn't match the listing or the map pin?"
                    : "Why couldn't you attend?"
                }
                className={textareaCls.replace("mt-2.5 ", "")}
              />
              <label className="mt-2.5 block">
                <span className="mb-1 block text-caption font-medium text-ink/60">
                  Evidence {addressCorrect === false ? "(required)" : "(recommended)"} — keeps your deposit protected
                </span>
                <input
                  type="file"
                  accept="image/*,video/*,application/pdf"
                  multiple
                  onChange={(e) => handleFiles(e.target.files)}
                  className="w-full text-meta"
                />
              </label>
              {uploading && <div className="mt-1.5 text-caption text-muted">Uploading…</div>}
              {evidence.length > 0 && (
                <div className="mt-1.5 text-caption text-green-accent">{evidence.length} file(s) attached</div>
              )}
            </Question>
          )}

          <Question title="Do you have any reservations about the apartment or the poster?">
            <YesNo value={hasReservations} onChange={setHasReservations} />
            {hasReservations && (
              <textarea
                value={reservations}
                onChange={(e) => setReservations(e.target.value)}
                placeholder="Tell us what concerned you"
                className={textareaCls}
              />
            )}
          </Question>

          <Question title="Rate this listing experience (optional)">
            <StarRating value={rating} onChange={setRating} />
          </Question>
        </>
      )}
    </AppScreen>
  );
}

export default function InspectionFeedbackPage(props: { params: Promise<{ applicationId: string }> }) {
  return (
    <RequireAuth>
      <FeedbackContent {...props} />
    </RequireAuth>
  );
}
