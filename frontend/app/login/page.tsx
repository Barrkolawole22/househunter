"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { useAuth } from "@/lib/auth-context";
import { nextStepAfterAuth } from "@/lib/auth-routing";
import { ApiError } from "@/lib/api-client";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") ?? "/";
  const { login, loginWithGoogle } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const handleGoogleToken = async (idToken: string) => {
    setError(null);
    setGoogleBusy(true);
    try {
      const result = await loginWithGoogle(idToken);
      if (!("newAccount" in result)) {
        router.push(nextStepAfterAuth(result, redirect));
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

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const result = await login(email.trim(), password);
      router.push(nextStepAfterAuth(result, redirect));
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
          <button
            onClick={handleSubmit}
            disabled={!email.trim() || !password || submitting}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting ? "Signing in…" : "Sign in"}
          </button>
          <div className="mt-3 text-center text-meta text-muted">
            New here?{" "}
            <Link href="/register" className="font-semibold text-primary">
              Create an account
            </Link>
          </div>
        </div>
      }
    >
      <div className="px-5 pt-9">
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Welcome back</div>
        <div className="mb-6 text-body leading-relaxed text-muted">
          Sign in to apply, post a listing, or manage your account.
        </div>
      </div>

      <div className="mx-5 mb-4">
        <GoogleSignInButton onIdToken={handleGoogleToken} text="signin_with" />
        {googleBusy && <div className="mt-2 text-center text-caption text-muted">Signing in…</div>}
      </div>
      <div className="mx-5 mb-4 flex items-center gap-3 text-caption text-muted">
        <div className="h-px flex-1 bg-line" />
        or
        <div className="h-px flex-1 bg-line" />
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
      <div className="mx-5 mb-1.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Password</label>
        <input
          name="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>
      <div className="mx-5 mb-3.5 text-right">
        <Link href="/forgot-password" className="text-caption font-semibold text-primary">
          Forgot password?
        </Link>
      </div>

      {error && (
        <div className="mx-5 mb-4 rounded-[var(--radius-control)] bg-red-soft px-4 py-3 text-meta text-red">
          {error}
        </div>
      )}
    </AppScreen>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}
