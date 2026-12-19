"use client";

import { useEffect, useState, type ReactNode } from "react";
import { getTwoFactorStatus, type TwoFactorStatus } from "@/lib/api/twoFactor";
import { TwoFactorPrompt } from "./TwoFactorPrompt";
import { SecuritySettings } from "./SecuritySettings";

/**
 * Wraps the admin and CS areas (batch 16). Asks for the authenticator code when the
 * account has two-step sign-in on and the last check has expired, or asks staff to
 * set it up when the server requires it (REQUIRE_STAFF_2FA=true). Otherwise renders
 * the page as before. The backend enforces the same rules on every staff route; this
 * just shows the right screen instead of an error.
 */
export function StaffSecurityGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [unlocks, setUnlocks] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getTwoFactorStatus()
      .then((s) => !cancelled && setStatus(s))
      .catch(() => !cancelled && setFailed(true)); // older backend: don't block the area
    return () => {
      cancelled = true;
    };
  }, [unlocks]);

  if (failed) return <>{children}</>;
  if (!status) return <div className="p-6 text-meta text-grey">Checking your sign-in…</div>;

  if (status.enabled && !status.verified) {
    return <TwoFactorPrompt onVerified={() => setUnlocks((n) => n + 1)} />;
  }
  if (status.required && !status.enabled) {
    return (
      <div>
        <div className="mb-4">
          <div className="font-display text-title font-semibold">Set up two-step sign-in</div>
          <div className="mt-0.5 text-caption text-grey">Staff accounts need it before the staff area opens.</div>
        </div>
        <SecuritySettings onEnabled={() => setUnlocks((n) => n + 1)} />
      </div>
    );
  }
  return <div key={unlocks}>{children}</div>;
}
