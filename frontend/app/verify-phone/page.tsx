// frontend/app/verify-phone/page.tsx
"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { useAuth } from "@/lib/auth-context";
import { destinationForRole } from "@/lib/auth-routing";
import { ApiError } from "@/lib/api-client";

function VerifyPhoneContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const userId = searchParams.get("userId") ?? "";
  const phone = searchParams.get("phone") ?? "";
  const redirect = searchParams.get("redirect") ?? "/";
  // Present when this screen comes from sign-in: lets them skip verifying for now
  // (it's required before posting a listing). sendFailed: the text didn't go out.
  const ticket = searchParams.get("ticket");
  const [sendFailed, setSendFailed] = useState(searchParams.get("sendFailed") === "1");
  const [skipping, setSkipping] = useState(false);
  const { verifyPhoneOtp, resendPhoneOtp, skipPhone } = useAuth();

  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resent, setResent] = useState(false);
  const [resending, setResending] = useState(false);

  const handleSubmit = async () => {
    if (code.trim().length !== 6 || !userId) return;
    setError(null);
    setSubmitting(true);
    try {
      const role = await verifyPhoneOtp(userId, code.trim());
      router.push(destinationForRole(role, redirect));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!userId) return;
    setError(null);
    setResending(true);
    try {
      await resendPhoneOtp(userId);
      setSendFailed(false);
      setResent(true);
      setTimeout(() => setResent(false), 4000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't resend the code. Try again.");
    } finally {
      setResending(false);
    }
  };

  const handleSkip = async () => {
    if (!ticket) return;
    setError(null);
    setSkipping(true);
    try {
      const role = await skipPhone(ticket);
      router.replace(destinationForRole(role, redirect));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
      setSkipping(false);
    }
  };

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={handleSubmit}
            disabled={code.trim().length !== 6 || submitting}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting ? "Verifying…" : "Verify"}
          </button>
          <button
            onClick={handleResend}
            disabled={resending}
            className="mt-1 min-h-11 w-full text-center text-meta font-semibold text-primary disabled:opacity-40"
          >
            {resending ? "Sending…" : resent ? "Code sent" : "Resend code"}
          </button>
          {ticket && (
            <>
              <button
                onClick={handleSkip}
                disabled={skipping || submitting}
                className="min-h-11 w-full text-center text-meta font-medium text-muted underline-offset-2 hover:underline disabled:opacity-40"
              >
                {skipping ? "Signing in…" : "Skip for now"}
              </button>
              <p className="pb-1 text-center text-caption text-muted">
                You can browse and apply without verifying. You&apos;ll need it to post a listing.
              </p>
            </>
          )}
        </div>
      }
    >
      <div className="px-5 pt-9">
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Verify your phone</div>
        <div className="mb-6 text-body leading-relaxed text-muted">
          {sendFailed
            ? "Enter the 6-digit code once it arrives."
            : phone
              ? `Enter the 6-digit code we sent to ${phone}.`
              : "Enter the 6-digit code we sent you."}
        </div>
      </div>

      {sendFailed && (
        <div role="status" className="mx-5 mb-4 rounded-[var(--radius-control)] bg-paper-2 px-4 py-3 text-meta text-ink">
          We couldn&apos;t text a code to {phone || "your phone"} just now.{" "}
          {ticket ? "Tap Resend code, or skip for now." : "Tap Resend code to try again."}
        </div>
      )}

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Verification code</label>
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          placeholder="123456"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-center text-title tracking-[8px] outline-none placeholder:text-muted focus:border-primary"
        />
      </div>

      {error && (
        <div className="mx-5 mb-4 rounded-[var(--radius-control)] bg-red-soft px-4 py-3 text-meta text-red">{error}</div>
      )}
    </AppScreen>
  );
}

export default function VerifyPhonePage() {
  return (
    <Suspense>
      <VerifyPhoneContent />
    </Suspense>
  );
}
