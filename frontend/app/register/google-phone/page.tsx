"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/api-client";
import { storedReferralCode } from "@/lib/api/referrals";
import { verifyPhoneUrl } from "@/lib/auth-routing";

// Landing spot after "Continue with Google" for someone with no existing account.
// Google already verified name + email; the schema still requires a phone number
// (the whole inspection flow depends on one), so this is the one field left to
// collect before the account can be created — see routes/auth.ts google/complete.
function GooglePhoneContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { completeGoogleSignup } = useAuth();

  const googleId = params.get("googleId") ?? "";
  const email = params.get("email") ?? "";
  const name = params.get("name") ?? "";
  const avatarUrl = params.get("avatarUrl") ?? undefined;

  const [phone, setPhone] = useState("");
  const [confirmedAge18, setConfirmedAge18] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!googleId || !email) {
    return (
      <AppScreen>
        <div className="px-5 pt-10 text-center text-meta text-ink/60">
          This link has expired. Please try &quot;Continue with Google&quot; again.
        </div>
      </AppScreen>
    );
  }

  const handleSubmit = async () => {
    if (!confirmedAge18 || phone.trim().length < 7) return;
    setError(null);
    setSubmitting(true);
    try {
      const result = await completeGoogleSignup({
        googleId,
        email,
        name,
        avatarUrl,
        phone: phone.trim(),
        confirmedAge18: true,
        referralCode: storedReferralCode(),
      });
      router.push(verifyPhoneUrl(result, "/"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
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
            disabled={submitting || !confirmedAge18 || phone.trim().length < 7}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting ? "Continuing…" : "Continue"}
          </button>
          <div className="mt-2.5 text-center text-caption leading-relaxed text-muted">
            By continuing you agree to our{" "}
            <Link href="/terms" className="font-semibold text-primary">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="font-semibold text-primary">
              Privacy Policy
            </Link>
            .
          </div>
        </div>
      }
    >
      <div className="px-5 pt-9">
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">One more step</div>
        <div className="mb-5 text-meta leading-relaxed text-muted">
          Signed in as {name || email}. We need a phone number to finish setting up your account — it&apos;s how
          posters and customers reach each other and how we verify you.
        </div>
      </div>

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Phone</label>
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+234 803 214 4471"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>

      <div className="mx-5 mb-3.5">
        <label className="flex items-start gap-2.5 text-meta text-ink/65">
          <input
            type="checkbox"
            checked={confirmedAge18}
            onChange={(e) => setConfirmedAge18(e.target.checked)}
            className="mt-0.5"
          />
          I confirm I am 18 years of age or older
        </label>
      </div>
    </AppScreen>
  );
}

export default function GooglePhonePage() {
  return (
    <Suspense fallback={null}>
      <GooglePhoneContent />
    </Suspense>
  );
}
