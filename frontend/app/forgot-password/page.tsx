// frontend/app/forgot-password/page.tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { requestPasswordReset } from "@/lib/auth-context";
import { ApiError } from "@/lib/api-client";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!email.trim()) return;
    setError(null);
    setSubmitting(true);
    try {
      await requestPasswordReset(email.trim());
      router.push(`/reset-password?email=${encodeURIComponent(email.trim())}`);
    } catch (err) {
      // Same message regardless of outcome — the backend never reveals whether an
      // email exists, so the frontend shouldn't either.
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
            disabled={!email.trim() || submitting}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting ? "Sending…" : "Send reset code"}
          </button>
        </div>
      }
    >
      <div className="px-5 pt-9">
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Reset your password</div>
        <div className="mb-6 text-body leading-relaxed text-muted">
          Enter the email on your account and we&apos;ll send a code to reset your password.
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

      {error && (
        <div className="mx-5 mb-4 rounded-[var(--radius-control)] bg-red-soft px-4 py-3 text-meta text-red">{error}</div>
      )}
    </AppScreen>
  );
}
