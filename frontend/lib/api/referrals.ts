import { apiFetch } from "@/lib/api-client";

export interface ReferralSummary {
  code: string;
  shareUrl: string;
  joined: number; // people who signed up with your code
  leased: number; // of those, how many have completed a lease
  rewardAmount: number; // naira of viewing credit per completed lease; 0 = no reward
}

export function getMyReferral(): Promise<ReferralSummary> {
  return apiFetch("/api/referrals/me");
}

const REF_KEY = "hh_ref";

/** Remembers ?ref=CODE from a share link so either signup path (email or Google) can send it. */
export function rememberReferralCode(code: string | null) {
  if (typeof window === "undefined" || !code) return;
  const clean = code.trim().toUpperCase();
  if (/^[A-Z0-9]{6,12}$/.test(clean)) {
    try {
      window.sessionStorage.setItem(REF_KEY, clean);
    } catch {}
  }
}

export function storedReferralCode(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.sessionStorage.getItem(REF_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}
