"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/api-client";
import { sendPhoneCode, looksLikePhone } from "@/lib/api/phone";

/**
 * Shown in the posting flow to someone who skipped adding a phone at sign-in.
 * A listing can't be paid for or submitted until the poster's phone is verified
 * (the server enforces it too). Sends a code, then the usual verify-phone screen
 * brings them back to `returnTo`.
 */
export function VerifyPhoneCard({ returnTo, title = "Verify your phone to submit" }: { returnTo: string; title?: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const [phone, setPhone] = useState(looksLikePhone(user?.phone) ? (user?.phone ?? "") : "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSend = phone.replace(/\D/g, "").length >= 10 && !sending;

  const send = async () => {
    if (!canSend) return;
    setError(null);
    setSending(true);
    try {
      const res = await sendPhoneCode(phone.trim());
      const q = new URLSearchParams({ userId: res.userId, phone: res.phone, redirect: returnTo });
      router.push(`/verify-phone?${q.toString()}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send the code. Try again.");
      setSending(false);
    }
  };

  return (
    <section
      aria-labelledby="verify-phone-title"
      className="mx-5 mb-4 rounded-[var(--radius-card)] border border-accent-ink/30 bg-card p-4"
    >
      <h2 id="verify-phone-title" className="mb-1 text-title font-semibold">
        {title}
      </h2>
      <p className="mb-3 text-meta leading-relaxed text-muted">
        Renters and our team use it to reach you. We&apos;ll text you a 6-digit code.
      </p>
      <label htmlFor="verify-phone-input" className="mb-1.5 block text-meta font-medium text-ink">
        Phone number
      </label>
      <div className="flex gap-2">
        <input
          id="verify-phone-input"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="0803 123 4567"
          className="min-w-0 flex-1 rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
        <button
          onClick={send}
          disabled={!canSend}
          className="pressable min-h-[48px] shrink-0 rounded-[var(--radius-control)] bg-primary px-4 text-meta font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-40"
        >
          {sending ? "Sending…" : "Send code"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-meta text-red">
          {error}
        </p>
      )}
    </section>
  );
}
