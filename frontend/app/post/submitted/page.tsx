"use client";

import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { CheckIcon } from "@/components/icons/Icons";

function PostSubmittedPage() {
  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <Link
            href="/post/verify-nin?redirect=%2F"
            className="pressable mb-2.5 block w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary min-h-[52px] hover:bg-primary-hover"
          >
            Get verified — reach more renters
          </Link>
          <Link
            href="/"
            className="block w-full rounded-2xl border border-line py-3.5 text-center text-meta font-semibold text-ink/70"
          >
            Back to home
          </Link>
        </div>
      }
    >
      <div className="px-5 pb-2 pt-9 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green">
          <CheckIcon size={28} className="text-white" />
        </div>
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Submitted for review</div>
        <div className="mx-auto mb-[22px] max-w-[260px] text-meta leading-relaxed text-muted">
          We&apos;re checking your tenancy agreement, photos, and location pin. You&apos;ll get a
          notification once your listing is live — usually within a few hours.
        </div>
      </div>

      <div className="mx-5 rounded-2xl bg-paper p-3.5 text-caption leading-relaxed text-ink/60">
        You can track review status anytime from your profile. Verifying your NIN is optional
        but gets your listing a badge and higher placement in search.
      </div>
    </AppScreen>
  );
}

export default function PostSubmittedPageWrapper() {
  return (
    <RequireAuth>
      <PostSubmittedPage />
    </RequireAuth>
  );
}
