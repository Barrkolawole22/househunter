"use client";

import { useEffect, useState } from "react";
import {
  getTwoFactorStatus,
  startTwoFactorSetup,
  enableTwoFactor,
  newRecoveryCodes,
  disableTwoFactor,
  type TwoFactorStatus,
} from "@/lib/api/twoFactor";
import { staffErrorMessage } from "@/lib/api/admin";

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-[14px] border border-line-admin bg-white p-5">
      <div className="mb-1 text-meta font-semibold">Save your recovery codes</div>
      <p className="mb-3 text-caption text-grey">
        If you lose your phone, each code gets you in once. Keep them somewhere safe that isn’t your phone (a password
        manager, or printed). They won’t be shown again.
      </p>
      <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-[10px] bg-paper p-3 font-data text-meta sm:grid-cols-5">
        {codes.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(codes.join("\n"));
              setCopied(true);
            } catch {}
          }}
          className="min-h-11 rounded-[9px] border border-line-admin bg-white px-4 text-meta font-semibold"
        >
          {copied ? "Copied" : "Copy codes"}
        </button>
        <button type="button" onClick={onDone} className="min-h-11 rounded-[9px] bg-navy px-4 text-meta font-semibold text-white">
          I’ve saved them
        </button>
      </div>
    </div>
  );
}

/**
 * Staff two-step sign-in settings (batch 16): turn on, new recovery codes, turn off.
 * Used on /admin/security and /cs/security, and by the gate when it's required.
 */
export function SecuritySettings({ onEnabled }: { onEnabled?: () => void }) {
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"idle" | "new-codes" | "disable">("idle");

  const load = () => getTwoFactorStatus().then(setStatus).catch((e) => setError(staffErrorMessage(e)));
  useEffect(() => {
    load();
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(staffErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (codes) {
    return (
      <RecoveryCodes
        codes={codes}
        onDone={() => {
          setCodes(null);
          load();
          onEnabled?.();
        }}
      />
    );
  }
  if (!status) return <div className="text-meta text-grey">{error ?? "Loading…"}</div>;

  const codeInput = (
    <input
      value={code}
      onChange={(e) => setCode(e.target.value)}
      inputMode="numeric"
      autoComplete="one-time-code"
      placeholder="6-digit code"
      maxLength={12}
      className="min-h-11 w-40 rounded-[10px] border border-line-admin px-3 font-data text-meta tracking-widest outline-none focus:border-blue"
    />
  );

  return (
    <div className="max-w-2xl space-y-4">
      <div className="rounded-[14px] border border-line-admin bg-white p-5">
        <div className="mb-1 flex items-center justify-between gap-3">
          <div className="text-meta font-semibold">Two-step sign-in</div>
          <span
            className={`rounded-full px-2.5 py-1 text-caption font-bold uppercase tracking-wide ${
              status.enabled ? "bg-green-soft text-green" : "bg-amber-soft text-accent-ink"
            }`}
          >
            {status.enabled ? "On" : "Off"}
          </span>
        </div>
        <p className="mb-4 text-caption text-grey">
          Staff can approve withdrawals, release payouts and refund money. With this on, a stolen password isn’t enough:
          the staff area also asks for a code from an authenticator app on your phone, every {status.sessionHours} hours.
          {status.required && !status.enabled && " It’s required for staff accounts on this server."}
        </p>

        {!status.enabled && !setup && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(async () => setSetup(await startTwoFactorSetup()))}
            className="min-h-11 rounded-[9px] bg-navy px-4 text-meta font-semibold text-white disabled:opacity-50"
          >
            Turn on
          </button>
        )}

        {!status.enabled && setup && (
          <ol className="list-decimal space-y-3 pl-5 text-meta">
            <li>
              Install an authenticator app if you don’t have one: Google Authenticator, Microsoft Authenticator or Authy.
            </li>
            <li>
              In the app, choose <b>Add account</b> → <b>Enter a setup key</b>, then type this key (time-based):
              <div className="mt-1.5 select-all rounded-[10px] bg-paper px-3 py-2 font-data text-meta tracking-wider">{setup.secret}</div>
              <a href={setup.otpauthUrl} className="mt-1 inline-block min-h-11 py-2 text-caption font-semibold text-blue">
                On this phone? Tap to add it to your authenticator app
              </a>
            </li>
            <li>
              Enter the 6-digit code the app shows:
              <form
                className="mt-1.5 flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    setCodes(await enableTwoFactor(code.trim()));
                    setCode("");
                    setSetup(null);
                  });
                }}
              >
                {codeInput}
                <button
                  type="submit"
                  disabled={busy || code.replace(/\s/g, "").length < 6}
                  className="min-h-11 rounded-[9px] bg-navy px-4 text-meta font-semibold text-white disabled:opacity-50"
                >
                  {busy ? "Checking…" : "Confirm and turn on"}
                </button>
              </form>
            </li>
          </ol>
        )}

        {status.enabled && (
          <div className="space-y-3">
            <div className="text-caption text-grey">Recovery codes left: {status.recoveryCodesLeft}</div>
            {mode === "idle" ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setMode("new-codes")}
                  className="min-h-11 rounded-[9px] border border-line-admin bg-white px-4 text-meta font-semibold"
                >
                  New recovery codes
                </button>
                <button
                  type="button"
                  onClick={() => setMode("disable")}
                  className="min-h-11 rounded-[9px] border border-red bg-white px-4 text-meta font-semibold text-red"
                >
                  Turn off
                </button>
              </div>
            ) : (
              <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    if (mode === "new-codes") setCodes(await newRecoveryCodes(code.trim()));
                    else {
                      await disableTwoFactor(code.trim());
                      await load();
                    }
                    setCode("");
                    setMode("idle");
                  });
                }}
              >
                <span className="text-meta">Enter a current code to {mode === "disable" ? "turn it off" : "make new codes"}:</span>
                {codeInput}
                <button
                  type="submit"
                  disabled={busy}
                  className={`min-h-11 rounded-[9px] px-4 text-meta font-semibold text-white disabled:opacity-50 ${mode === "disable" ? "bg-red" : "bg-navy"}`}
                >
                  {busy ? "…" : mode === "disable" ? "Turn off" : "Make new codes"}
                </button>
                <button type="button" onClick={() => setMode("idle")} className="min-h-11 px-2 text-meta text-grey">
                  Cancel
                </button>
              </form>
            )}
          </div>
        )}
        {error && <div role="alert" className="mt-3 rounded-lg bg-red-soft px-3 py-2 text-meta text-red">{error}</div>}
      </div>
    </div>
  );
}
