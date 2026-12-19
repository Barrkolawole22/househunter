import { apiFetch, setToken } from "@/lib/api-client";

/** Staff two-step sign-in (batch 16). See backend routes/twoFactor.ts. */
export interface TwoFactorStatus {
  isStaff: boolean;
  enabled: boolean;
  verified: boolean;
  required: boolean;
  recoveryCodesLeft: number;
  sessionHours: number;
}

export const getTwoFactorStatus = () => apiFetch<TwoFactorStatus>("/api/auth/2fa/status");

export const startTwoFactorSetup = () =>
  apiFetch<{ secret: string; otpauthUrl: string }>("/api/auth/2fa/setup", { method: "POST" });

export async function enableTwoFactor(code: string): Promise<string[]> {
  const res = await apiFetch<{ recoveryCodes: string[]; token: string }>("/api/auth/2fa/enable", { method: "POST", body: { code } });
  setToken(res.token);
  return res.recoveryCodes;
}

export async function verifyTwoFactor(code: string) {
  const res = await apiFetch<{ token: string; usedRecoveryCode: boolean; recoveryCodesLeft?: number }>("/api/auth/2fa/verify", {
    method: "POST",
    body: { code },
  });
  setToken(res.token);
  return res;
}

export const newRecoveryCodes = (code: string) =>
  apiFetch<{ recoveryCodes: string[] }>("/api/auth/2fa/recovery-codes", { method: "POST", body: { code } }).then((r) => r.recoveryCodes);

export const disableTwoFactor = (code: string) =>
  apiFetch<{ success: boolean }>("/api/auth/2fa/disable", { method: "POST", body: { code } });
