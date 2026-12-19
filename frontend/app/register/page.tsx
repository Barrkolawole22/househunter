"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { useAuth } from "@/lib/auth-context";
import { nextStepAfterAuth } from "@/lib/auth-routing";
import { ApiError } from "@/lib/api-client";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { rememberReferralCode, storedReferralCode } from "@/lib/api/referrals";

export default function RegisterPage() {
  const router = useRouter();
  const { register, loginWithGoogle } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmedAge18, setConfirmedAge18] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [invited, setInvited] = useState(false);

  // A friend's share link lands here as /register?ref=CODE. Remember it for this
  // session so it still applies if they sign up with Google instead of the form.
  useEffect(() => {
    rememberReferralCode(new URLSearchParams(window.location.search).get("ref"));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading a browser-only value once on mount
    setInvited(Boolean(storedReferralCode()));
  }, []);

  const handleGoogleToken = async (idToken: string) => {
    setError(null);
    setGoogleBusy(true);
    try {
      const result = await loginWithGoogle(idToken);
      if (!("newAccount" in result)) {
        router.push(nextStepAfterAuth(result, "/"));
        return;
      }
      const q = new URLSearchParams({
        googleId: result.google.googleId,
        email: result.google.email,
        name: result.google.name,
        ...(result.google.avatarUrl ? { avatarUrl: result.google.avatarUrl } : {}),
      });
      router.push(`/register/google-phone?${q.toString()}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Google sign-in failed. Try again.");
    } finally {
      setGoogleBusy(false);
    }
  };

  const valid =
    name.trim().length > 0 &&
    /\S+@\S+\.\S+/.test(email) &&
    phone.trim().length >= 7 &&
    password.length >= 8 &&
    confirmedAge18;

  const handleSubmit = async () => {
    if (!valid) return;
    setError(null);
    setSubmitting(true);
    try {
      const result = await register({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        confirmedAge18: true,
        referralCode: storedReferralCode(),
      });
      router.push(nextStepAfterAuth(result, "/"));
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
          <p className="mb-2.5 text-center text-caption leading-relaxed text-muted">
            By continuing you agree to our{" "}
            <Link href="/terms" className="font-semibold text-primary">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="font-semibold text-primary">
              Privacy Policy
            </Link>
            .
          </p>
          <button
            onClick={handleSubmit}
            disabled={!valid || submitting}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting ? "Creating account…" : "Create account"}
          </button>
          <div className="mt-3 text-center text-meta text-muted">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-primary">
              Sign in
            </Link>
          </div>
        </div>
      }
    >
      <div className="px-5 pt-9">
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Create your account</div>
        <div className="mb-6 text-body leading-relaxed text-muted">
          One account to browse homes, book inspections, and post your own place.
        </div>
        {invited && (
          <div className="mb-4 rounded-[var(--radius-control)] bg-primary-soft px-4 py-3 text-meta text-primary-ink">
            A friend invited you. Their invite is applied when you sign up.
          </div>
        )}
      </div>

      <div className="mx-5 mb-4">
        <GoogleSignInButton onIdToken={handleGoogleToken} text="signup_with" />
        {googleBusy && <div className="mt-2 text-center text-caption text-muted">Continuing…</div>}
      </div>
      <div className="mx-5 mb-4 flex items-center gap-3 text-caption text-muted">
        <div className="h-px flex-1 bg-line" />
        or
        <div className="h-px flex-1 bg-line" />
      </div>

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Full name</label>
        <input
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ifeoma Balogun"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>
      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Email</label>
        <input
          name="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>
      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Phone</label>
        <input
          name="phone"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+234 803 214 4471"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>
      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Password</label>
        <input
          name="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="At least 8 characters"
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

      {error && (
        <div className="mx-5 mb-4 rounded-[var(--radius-control)] bg-red-soft px-4 py-3 text-meta text-red">
          {error}
        </div>
      )}
    </AppScreen>
  );
}
