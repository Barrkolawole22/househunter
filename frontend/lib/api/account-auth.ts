import { apiFetch } from "@/lib/api-client";

/** GET /api/auth/verify-email?token= */
export async function verifyEmail(token: string): Promise<{ success: boolean }> {
  return apiFetch(`/api/auth/verify-email?token=${encodeURIComponent(token)}`);
}

/** POST /api/auth/resend-verification (requires login) */
export async function resendVerification(): Promise<{ success: boolean; alreadyVerified: boolean }> {
  return apiFetch("/api/auth/resend-verification", { method: "POST" });
}

/** POST /api/auth/forgot-password { email } — always "succeeds" whether or not the
 *  email has an account, so the response never confirms which emails are registered. */
export async function forgotPassword(email: string): Promise<{ success: boolean }> {
  return apiFetch("/api/auth/forgot-password", { method: "POST", body: { email } });
}

/** POST /api/auth/reset-password { email, otp, newPassword } */
export async function resetPassword(
  email: string,
  otp: string,
  newPassword: string
): Promise<{ success: boolean }> {
  return apiFetch("/api/auth/reset-password", { method: "POST", body: { email, otp, newPassword } });
}
