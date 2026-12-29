import { apiFetch } from "@/lib/api-client";
import type { WalletBreakdown } from "@/lib/types";

/** GET /api/wallet */
export async function getWallet(): Promise<{ totalBalance: number; walletBreakdown: WalletBreakdown }> {
  return apiFetch("/api/wallet");
}

/** POST /api/wallet/fund { amount } — returns a Paystack checkout URL; the wallet
 *  itself is only credited once Paystack's webhook confirms payment. */
export async function fundWallet(
  amount: number,
  redirectPath?: string
): Promise<{ success: boolean; authorizationUrl: string; reference: string }> {
  return apiFetch("/api/wallet/fund", { method: "POST", body: { amount, redirectPath } });
}

/** POST /api/wallet/withdraw { amount }. Paid to the linked bank account. */
export async function withdrawFromWallet(payload: { amount: number }): Promise<{ success: boolean; requestId: string; status: string }> {
  return apiFetch("/api/wallet/withdraw", { method: "POST", body: payload });
}

export async function getBanks(): Promise<{ name: string; code: string }[]> {
  return apiFetch("/api/wallet/banks");
}

export async function linkBankAccount(payload: { bankCode: string; accountNumber: string }) {
  return apiFetch<{ success: boolean }>("/api/wallet/bank-account", { method: "PUT", body: payload });
}

/**
 * GET /api/payments/verify?reference= — call this from whatever page Paystack's
 * callback_url redirects back to. Fallback for local dev (no reachable webhook) and
 * a safety net everywhere else (idempotent even if the webhook already settled it).
 */
export async function verifyPayment(
  reference: string
): Promise<{ success: boolean; type?: string; alreadyProcessed?: boolean; reason?: string }> {
  return apiFetch(`/api/payments/verify?reference=${encodeURIComponent(reference)}`);
}

/** POST /api/wallet/accept-viewing-terms — records consent to the viewing deposit
 *  terms (non-refundable if inspected without a valid reason for walking away). */
export async function acceptViewingTerms(): Promise<{ success: boolean }> {
  return apiFetch("/api/wallet/accept-viewing-terms", { method: "POST" });
}
