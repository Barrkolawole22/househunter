// frontend/app/reset-password/page.tsx
"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { resetPassword } from "@/lib/auth-context";
import { ApiError } from "@/lib/api-client";

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState(searchParams.get("email") ?? "");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const valid = email.trim() && code.trim().length === 6 && newPassword.length >= 8;

  const handleSubmit = async () => {
    if (!valid) return;
    setError(null);
    setSubmitting(true);
    try {
      await resetPassword(email.trim(), code.trim(), newPassword);
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <AppScreen
        cta={
          <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
            <button
              onClick={() => router.push("/login")}
              className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary min-h-[52px] hover:bg-primary-hover"
            >
              Back to sign in
            </button>
          </div>
        }
      >
        <div className="px-5 pt-9 text-center">
          <div className="mb-2 font-display text-heading font-semibold tracking-tight">Password updated</div>
          <div className="text-meta leading-relaxed text-muted">
            You can now sign in with your new password.
          </div>
        </div>
      </AppScreen>
    );
  }

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={handleSubmit}
            disabled={!valid || submitting}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting ? "Resetting…" : "Reset password"}
          </button>
        </div>
      }
    >
      <div className="px-5 pt-9">
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Enter your code</div>
        <div className="mb-6 text-body leading-relaxed text-muted">
          Enter the code we emailed you along with your new password.
        </div>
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
        <label className="mb-1.5 block text-meta font-medium text-ink">Reset code</label>
        <input
          inputMode="numeric"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          placeholder="123456"
          className="w-full rounded-2xl border border-line bg-card px-3.5 py-3 text-center text-title tracking-[6px] outline-none placeholder:text-ink/35"
        />
      </div>

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">New password</label>
        <input
          name="newPassword"
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="At least 8 characters"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>

      {error && (
        <div className="mx-5 mb-4 rounded-[var(--radius-control)] bg-red-soft px-4 py-3 text-meta text-red">{error}</div>
      )}

      <div className="mx-5 mb-3.5 text-center">
        <Link href="/forgot-password" className="text-caption font-semibold text-primary">
          Didn&apos;t get a code? Request a new one
        </Link>
      </div>
    </AppScreen>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordContent />
    </Suspense>
  );
}
