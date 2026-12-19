"use client";

import { use, useRef, useState } from "react";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useCachedData } from "@/lib/use-cached-data";
import { getApplication, confirmInspectionOutcome, uploadEvidenceFile } from "@/lib/api/applications";
import { LockIcon, CheckIcon, UploadIcon } from "@/components/icons/Icons";
import { formatNaira } from "@/lib/format";
import type { Application, ApplicationStatus } from "@/lib/types";

const VALID_FAULT_REASONS = [
  "Bedroom count didn't match the video",
  "No functioning water source",
  "Rent demanded differs from listing",
  "Structural damage not shown in video",
  "Landlord wasn't available to confirm",
  "Location doesn't match the map pin",
];

const OTHER_REASONS = [
  "Just not what I'm looking for",
  "Already found another house",
  "Other (please specify)",
];

function ConfirmInspectionContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: application } = useCachedData<Application | null>(`application-${id}`, () =>
    getApplication(id)
  );

  const [proceed, setProceed] = useState<boolean | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [evidenceUrl, setEvidenceUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<ApplicationStatus | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showEvidence = proceed === false && reason && VALID_FAULT_REASONS.includes(reason);

  const handleFileChosen = async (file: File) => {
    setUploading(true);
    try {
      const res = await uploadEvidenceFile(id, file);
      setEvidenceUrl(res.url);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    const res = await confirmInspectionOutcome(id, {
      proceed: !!proceed,
      reason: reason ?? undefined,
      evidenceUrls: evidenceUrl ? [evidenceUrl] : [],
    });
    setResult(res.resultingStatus);
    setSubmitting(false);
  };

  const ctaLabel =
    proceed === true
      ? "Confirm & proceed with the house"
      : proceed === false
      ? "Confirm & keep house-hunting"
      : "Confirm & continue";

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={handleSubmit}
            disabled={proceed === null || (proceed === false && !reason) || submitting}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting ? "Submitting…" : ctaLabel}
          </button>
        </div>
      }
    >
      <div className="px-5 pt-5">
        <div className="mb-2 text-caption font-semibold uppercase tracking-[0.08em] text-primary">
          AFTER YOUR SCHEDULED SLOT
        </div>
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">
          Did you go for the inspection?
        </div>
        <div className="mb-5 text-body leading-relaxed text-muted">
          {application?.slotLabel ? `Confirmed you visited on ${application.slotLabel}. ` : ""}
          Tell us what happened.
        </div>
      </div>

      <div className="mx-5 mb-4 rounded-[var(--radius-card)] border border-line bg-card p-4">
        <div className="mb-2.5 text-meta font-semibold">
          Do you want to proceed with this house?
        </div>
        <button
          onClick={() => setProceed(true)}
          className={`mb-2 w-full rounded-xl border-[1.5px] px-3.5 py-2.5 text-left text-meta font-medium ${
            proceed === true ? "border-blue bg-blue/5" : "border-line"
          }`}
        >
          Yes, I want it
        </button>
        <button
          onClick={() => setProceed(false)}
          className={`w-full rounded-xl border-[1.5px] px-3.5 py-2.5 text-left text-meta font-medium ${
            proceed === false ? "border-blue bg-blue/5" : "border-line"
          }`}
        >
          No, I&apos;m passing
        </button>
      </div>

      {proceed === false && (
        <div className="mx-5 mb-4 rounded-[var(--radius-card)] border border-line bg-card p-4">
          <div className="mb-2.5 text-meta font-semibold">Why are you passing?</div>
          {[...VALID_FAULT_REASONS, ...OTHER_REASONS].map((r) => (
            <button
              key={r}
              onClick={() => setReason(r)}
              className={`mb-1.5 w-full rounded-[10px] px-3 py-2.5 text-left text-caption ${
                OTHER_REASONS.includes(r) ? "font-semibold" : ""
              } ${reason === r ? "bg-blue/10 ring-1 ring-blue" : "bg-paper"}`}
            >
              {r}
            </button>
          ))}
        </div>
      )}

      {showEvidence && (
        <div className="mx-5 mb-4 rounded-[var(--radius-card)] border border-line bg-card p-4">
          <div className="mb-2.5 text-meta font-semibold">Upload evidence for your claim</div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileChosen(file);
            }}
          />
          {evidenceUrl ? (
            <div className="flex items-center gap-2.5 rounded-2xl bg-primary p-3.5 text-on-primary">
              <div className="h-[34px] w-[34px] flex-shrink-0 rounded-lg bg-white/20" />
              <div className="text-caption">Evidence uploaded</div>
            </div>
          ) : (
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="w-full rounded-2xl border-[1.5px] border-dashed border-ink/25 py-5 text-center disabled:opacity-60"
            >
              <div className="mx-auto mb-2 flex h-[34px] w-[34px] items-center justify-center rounded-[10px] bg-paper-2">
                <UploadIcon size={16} />
              </div>
              <div className="text-meta font-medium text-muted">
                {uploading ? "Uploading…" : "Add a photo or short video"}
              </div>
            </button>
          )}
        </div>
      )}

      {result && (
        <div
          className={`mx-5 mb-4 flex items-center gap-3 rounded-2xl p-3.5 ${
            result === "passed_valid_fault" || result === "proceeding" ? "bg-green/12" : "bg-amber/[0.14]"
          }`}
        >
          <div
            className={`flex h-[30px] w-[30px] flex-shrink-0 items-center justify-center rounded-full ${
              result === "passed_valid_fault" || result === "proceeding" ? "bg-green" : "bg-amber"
            }`}
          >
            {result === "passed_valid_fault" || result === "proceeding" ? (
              <CheckIcon size={14} className="text-white" />
            ) : (
              <LockIcon size={14} className="text-white" />
            )}
          </div>
          <div>
            <div className="text-meta font-semibold">
              {result === "passed_valid_fault"
                ? `${formatNaira(application?.depositAmount ?? 0)} refunded and withdrawable`
                : result === "proceeding"
                ? "You're moving forward with this house"
                : `${formatNaira(application?.depositAmount ?? 0)} stays in your wallet`}
            </div>
            <div className="text-caption text-ink/60">
              {result === "passed_valid_fault"
                ? "A valid fault was found. Your deposit is now free to withdraw."
                : result === "proceeding"
                ? "Next: pay the Balance Payment to secure it."
                : "Not withdrawable, since no valid fault was found. Use it to apply to another listing anytime."}
            </div>
          </div>
        </div>
      )}

      {result === "proceeding" && (
        <div className="mx-5 mb-4">
          <Link
            href={`/applications/${id}/balance-payment`}
            className="pressable block w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary min-h-[52px] hover:bg-primary-hover"
          >
            Continue to Balance Payment
          </Link>
        </div>
      )}
    </AppScreen>
  );
}

export default function ConfirmInspectionPage(props: { params: Promise<{ id: string }> }) {
  return (
    <RequireAuth>
      <ConfirmInspectionContent {...props} />
    </RequireAuth>
  );
}
