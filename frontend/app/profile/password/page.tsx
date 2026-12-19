"use client";

import { useState } from "react";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { ApiError, setToken } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { changePassword } from "@/lib/api/account";

const inputCls =
  "w-full rounded-2xl border border-line bg-card px-3.5 py-3 text-meta outline-none focus:border-primary";

function ChangePasswordContent() {
  const { refreshSession } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const valid = current.length > 0 && next.length >= 8 && next === confirm && next !== current;

  const handleSubmit = async () => {
    if (!valid || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await changePassword(current, next);
      // Changing the password signs every OTHER device out; this fresh token keeps
      // this one signed in.
      setToken(res.token);
      await refreshSession();
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <AppScreen>
        <div className="px-5 pt-14 text-center">
          <div className="mb-2 font-display text-title font-semibold">Password changed</div>
          <div className="mb-6 text-meta leading-relaxed text-muted">
            You&apos;re still signed in here. Any other device you were signed in on has been logged out.
          </div>
          <Link href="/profile" className="text-meta font-semibold text-primary">
            Back to profile
          </Link>
        </div>
      </AppScreen>
    );
  }

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          {error && <div className="mb-2 text-center text-caption text-red">{error}</div>}
          <button
            onClick={handleSubmit}
            disabled={!valid || submitting}
            className="w-full rounded-2xl bg-primary py-3.5 text-center text-meta font-semibold text-on-primary disabled:opacity-40"
          >
            {submitting ? "Updating…" : "Change password"}
          </button>
        </div>
      }
    >
      <div className="px-5 pb-4 pt-6">
        <Link href="/profile" className="mb-1.5 inline-block text-caption font-semibold text-primary">
          ← Profile
        </Link>
        <div className="font-display text-title font-semibold">Change password</div>
        <div className="mt-1 text-meta leading-relaxed text-muted">
          Signed up with Google and never set a password?{" "}
          <Link href="/forgot-password" className="font-semibold text-primary">
            Set one here
          </Link>{" "}
          first.
        </div>
      </div>

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Current password</label>
        <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} className={inputCls} autoComplete="current-password" />
      </div>
      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">New password (at least 8 characters)</label>
        <input type="password" value={next} onChange={(e) => setNext(e.target.value)} className={inputCls} autoComplete="new-password" />
      </div>
      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Confirm new password</label>
        <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputCls} autoComplete="new-password" />
        {confirm.length > 0 && next !== confirm && (
          <div className="mt-1 text-caption text-red">Passwords don&apos;t match.</div>
        )}
      </div>
    </AppScreen>
  );
}

export default function ChangePasswordPage() {
  return (
    <RequireAuth>
      <ChangePasswordContent />
    </RequireAuth>
  );
}
