"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { useAuth } from "@/lib/auth-context";
import { submitOnboardingConsent } from "@/lib/api/post";
import { RequireAuth } from "@/components/app/RequireAuth";
import { usePublicConfig } from "@/lib/api/config";
import { formatNaira } from "@/lib/format";

const CONSENT_ITEMS = [
  {
    id: "contact",
    title: "Provide the landlord's contact",
    body: "Share the landlord's number, or personally introduce the renter, once someone accepts.",
  },
  {
    id: "handover",
    title: "Support the first handover contact",
    body: "Be reachable to help the renter's first conversation with the landlord go smoothly.",
  },
  {
    id: "moveout",
    title: "Keep your move-out date accurate",
    body: "Confirm it when GoodNeighbour checks in, and tell us immediately if it changes.",
  },
  {
    id: "incentive",
    title: "Incentive held until confirmed",
    body: "Your {incentive} releases only after the renter confirms the above in-app.",
  },
];

function ConsentPage() {
  const { posterIncentive } = usePublicConfig();
  const { user } = useAuth();
  const router = useRouter();
  const [checked, setChecked] = useState<Set<string>>(
    new Set(CONSENT_ITEMS.map((c) => c.id))
  );
  const [submitting, setSubmitting] = useState(false);

  const toggle = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });

  const allChecked = checked.size === CONSENT_ITEMS.length;

  const handleContinue = async () => {
    setSubmitting(true);
    await submitOnboardingConsent(Array.from(checked));
    router.push("/post/location");
  };

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={handleContinue}
            disabled={!allChecked || submitting}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting ? "Saving…" : "Agree & continue to posting"}
          </button>
        </div>
      }
    >
      {user && !user.phoneVerified && (
        // Heads-up for people who skipped adding a phone at sign-in, so the request
        // at the last step doesn't come as a surprise.
        <div className="mx-5 mt-5 rounded-[var(--radius-control)] bg-paper-2 px-3.5 py-3 text-meta text-ink">
          You&apos;ll need to verify your phone number before you can submit this listing. We&apos;ll ask at
          the last step.
        </div>
      )}
      <div className="px-5 pt-5">
        <div className="mb-2 text-caption font-semibold uppercase tracking-[0.08em] text-primary">
          BEFORE YOU POST
        </div>
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">
          Your role after a renter accepts
        </div>
        <div className="mb-5 text-body leading-relaxed text-muted">
          These aren&apos;t optional extras. Your {formatNaira(posterIncentive)} incentive is held until each item
          below is marked complete.
        </div>
      </div>

      {CONSENT_ITEMS.map((item) => {
        const isChecked = checked.has(item.id);
        return (
          <button
            key={item.id}
            onClick={() => toggle(item.id)}
            className={`mx-5 mb-3 flex w-[calc(100%-40px)] gap-3 rounded-2xl border-[1.5px] p-3.5 text-left ${
              isChecked ? "border-blue bg-blue/[0.04]" : "border-line"
            }`}
          >
            <span
              className={`mt-0.5 flex h-[18px] w-[18px] flex-shrink-0 items-center justify-center rounded-md border-[1.5px] ${
                isChecked ? "border-blue bg-blue" : "border-blue"
              }`}
            />
            <div>
              <div className="mb-1 text-meta font-semibold">{item.title}</div>
              <div className="text-caption leading-snug text-ink/60">{item.body.replace("{incentive}", formatNaira(posterIncentive))}</div>
            </div>
          </button>
        );
      })}
    </AppScreen>
  );
}

export default function ConsentPageWrapper() {
  return (
    <RequireAuth>
      <ConsentPage />
    </RequireAuth>
  );
}
