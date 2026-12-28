"use client";

import { useState } from "react";
import { verifyTwoFactor } from "@/lib/api/twoFactor";
import { staffErrorMessage } from "@/lib/api/admin";

/**
 * "Enter the 6-digit code from your authenticator app" — shown before the admin or
 * CS area opens, and again when the check expires (STAFF_2FA_HOURS). Batch 16.
 */
export function TwoFactorPrompt({ onVerified }: { onVerified: () => void }) {
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await verifyTwoFactor(code.trim());
      if (res.usedRecoveryCode) {
        setNotice(
          `Recovery code used. ${res.recoveryCodesLeft ?? 0} left. Set up your authenticator again or make new codes under Security.`
        );
        setTimeout(onVerified, 2500);
      } else {
        onVerified();
      }
    } catch (err) {
      setError(staffErrorMessage(err));
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto mt-10 max-w-sm rounded-[14px] border border-line-admin bg-white p-6">
      <div className="mb-1 font-display text-title font-semibold">Confirm it’s you</div>
      <p className="mb-4 text-meta text-grey">
        {useRecovery
          ? "Enter one of the recovery codes you saved when you set this up. Each one works once."
          : "Open your authenticator app and enter the 6-digit code for GoodNeighbour."}
      </p>
      <form onSubmit={submit}>
        <label className="sr-only" htmlFor="staff-2fa-code">
          {useRecovery ? "Recovery code" : "6-digit code"}
        </label>
        <input
          id="staff-2fa-code"
          value={code}
          onChange={(e) => setCode(useRecovery ? e.target.value : e.target.value.replace(/[^\d ]/g, ""))}
          inputMode={useRecovery ? "text" : "numeric"}
          autoComplete="one-time-code"
          autoFocus
          placeholder={useRecovery ? "xxxx-xxxx" : "123 456"}
          maxLength={useRecovery ? 12 : 7}
          className="mb-3 min-h-12 w-full rounded-[10px] border border-line-admin px-3 text-center font-data text-title tracking-[0.3em] outline-none focus:border-blue focus:ring-1 focus:ring-blue"
        />
        {error && <div role="alert" className="mb-3 rounded-lg bg-red-soft px-3 py-2 text-meta text-red">{error}</div>}
        {notice && <div role="status" className="mb-3 rounded-lg bg-amber-soft px-3 py-2 text-meta">{notice}</div>}
        <button
          type="submit"
          disabled={busy || code.replace(/\s/g, "").length < 6}
          className="min-h-11 w-full rounded-[9px] bg-navy px-4 text-meta font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Checking…" : "Continue"}
        </button>
      </form>
      <button
        type="button"
        onClick={() => {
          setUseRecovery(!useRecovery);
          setCode("");
          setError(null);
        }}
        className="mt-3 min-h-11 w-full text-caption font-semibold text-blue"
      >
        {useRecovery ? "Use a code from the app instead" : "Lost your phone? Use a recovery code"}
      </button>
    </div>
  );
}
