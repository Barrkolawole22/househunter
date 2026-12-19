"use client";

import { useEffect } from "react";
import { TwoFactorPrompt } from "./TwoFactorPrompt";

/**
 * Error screen for the admin and CS areas. Lives in app/admin/error.tsx and
 * app/cs/error.tsx, so a failed screen keeps the staff sidebar and its navigation
 * instead of being replaced by the customer-facing error page.
 */
export function StaffError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const loadFailed = error.name === "LoadError";
  // Batch 16: the code check expired while this screen was open. Ask for a new code
  // here instead of showing an error, then reload the screen.
  if (error.message === "2fa_required" || (error as { cause?: Error }).cause?.message === "2fa_required") {
    return <TwoFactorPrompt onVerified={reset} />;
  }

  return (
    <div role="alert" className="rounded-[14px] border border-line-admin bg-white p-6">
      <div className="mb-1 font-display text-title font-semibold">
        {loadFailed ? "This screen couldn’t load" : "Something went wrong on this screen"}
      </div>
      <p className="mb-4 text-meta text-grey">
        {loadFailed
          ? "The server didn’t answer, or sent back something unexpected. Other screens may still work."
          : "Try again. If it keeps happening, note the reference below for whoever looks into it."}
      </p>
      <button
        onClick={reset}
        className="min-h-11 rounded-[9px] bg-navy px-4 py-2 text-meta font-semibold text-white"
      >
        Try again
      </button>
      {(error.digest || error.message) && (
        <div className="mt-4 break-all text-caption text-grey">
          {error.digest ? `Ref: ${error.digest}` : error.message}
        </div>
      )}
    </div>
  );
}
