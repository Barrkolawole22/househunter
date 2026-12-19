import { apiFetch } from "@/lib/api-client";

/** POST /api/auth/phone/send-code: for a signed-in user verifying their phone later.
 *  With `phone`, that number replaces the one on the account first. */
export function sendPhoneCode(phone?: string): Promise<{ otpRequired: true; userId: string; phone: string }> {
  return apiFetch("/api/auth/phone/send-code", { method: "POST", body: phone ? { phone } : {} });
}

/** Rough client-side check (the server has the real one): 10+ digits, no letters. */
export const looksLikePhone = (p: string | undefined | null) =>
  Boolean(p) && !/[a-z@]/i.test(p as string) && (p as string).replace(/\D/g, "").length >= 10 && !(p as string).startsWith("+000");
