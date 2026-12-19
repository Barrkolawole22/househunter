/**
 * Progress through a multi-step flow (posting a listing, confirming an inspection).
 * Replaces hand-drawn 3px bars plus a separate "STEP 2 OF 5" line on each page:
 * one component, a thicker bar people can actually see, and screen readers hear
 * "Step 2 of 5" from the progressbar role.
 */
export function StepProgress({ step, total, label }: { step: number; total: number; label?: string }) {
  return (
    <div className="mb-5">
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={step}
        aria-label={`Step ${step} of ${total}`}
        className="flex gap-1.5"
      >
        {Array.from({ length: total }).map((_, i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full ${i < step ? "bg-primary" : "bg-paper-2"}`} />
        ))}
      </div>
      <div className="mt-2.5 text-caption font-semibold uppercase tracking-[0.08em] text-primary">
        Step {step} of {total}
        {label ? ` · ${label}` : ""}
      </div>
    </div>
  );
}
