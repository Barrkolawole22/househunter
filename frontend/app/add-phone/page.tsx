"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { verifyPhoneUrl, type AddPhoneResult, destinationForRole } from "@/lib/auth-routing";

// Shown after a correct password or Google sign-in when the phone saved on the
// account can't receive a text (some older accounts had an email in that field).
// The ticket in the URL is good for 15 minutes and only for this one step; it is
// not a login session. After this, the usual verify-phone screen takes over.
function AddPhoneContent() {
  const router = useRouter();
  const params = useSearchParams();
  const ticket = params.get("ticket") ?? "";
  const email = params.get("email") ?? "";
  const redirect = params.get("redirect") ?? "/";

  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const { skipPhone } = useAuth();

  if (!ticket) {
    return (
      <AppScreen>
        <div className="px-5 pt-16 text-center">
          <p className="mb-4 text-body text-muted">This step has expired. Please sign in again.</p>
          <Link href="/login" className="font-semibold text-primary">
            Go to sign in
          </Link>
        </div>
      </AppScreen>
    );
  }

  const canSubmit = phone.replace(/\D/g, "").length >= 10 && !submitting;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<AddPhoneResult>("/api/auth/add-phone", {
        method: "POST",
        body: { phoneTicket: ticket, phone: phone.trim() },
      });
      router.replace(verifyPhoneUrl(res, redirect));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
      setSubmitting(false);
    }
  };

  const handleSkip = async () => {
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
          {error && (
            <p role="alert" className="mb-2 text-center text-meta text-red">
              {error}
            </p>
          )}
          <button
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="pressable min-h-[52px] w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-40"
          >
            {submitting ? "Sending code…" : "Text me a code"}
          </button>
          <button
            onClick={handleSkip}
            disabled={skipping || submitting}
            className="mt-1 min-h-11 w-full text-center text-body font-medium text-primary disabled:opacity-60"
          >
            {skipping ? "Signing in…" : "Skip for now"}
          </button>
          <p className="pb-1 text-center text-caption text-muted">
            You can browse and apply without one. You&apos;ll need it to post a listing.
          </p>
        </div>
      }
    >
      <div className="px-5 pt-9">
        <div className="mb-1.5 text-caption font-semibold uppercase tracking-[0.08em] text-primary">
          One more step
        </div>
        <h1 className="mb-2 font-display text-heading font-semibold tracking-tight">Add your phone number</h1>
        <p className="mb-6 text-body leading-relaxed text-muted">
          {email ? <>Your account ({email}) </> : <>Your account </>}
          doesn&apos;t have a phone number we can text. Add one and we&apos;ll send a code to confirm it.
          Posters and renters use it to reach each other.
        </p>
      </div>

      <form
        className="mx-5"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
      >
        <label htmlFor="phone" className="mb-1.5 block text-meta font-medium text-ink">
          Phone number
        </label>
        <input
          id="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          autoFocus
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="0803 123 4567"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
        <p className="mt-1.5 text-caption text-muted">The code expires in a few minutes.</p>
      </form>
    </AppScreen>
  );
}

export default function AddPhonePage() {
  return (
    <Suspense fallback={null}>
      <AddPhoneContent />
    </Suspense>
  );
}
