import { createHash, randomInt } from "node:crypto";
import { env } from "../config/env.js";
import type { IOtpChallenge } from "../models/User.js";

export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashOtpCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export function buildOtpChallenge(code: string): IOtpChallenge {
  const expiresAt = new Date();
  expiresAt.setMinutes(expiresAt.getMinutes() + env.otpExpiryMinutes);
  return { codeHash: hashOtpCode(code), expiresAt, attempts: 0 };
}

export type OtpCheckResult = "ok" | "expired" | "too_many_attempts" | "no_challenge" | "mismatch";

/**
 * Pure check — does NOT mutate or persist anything. Callers are responsible for
 * incrementing `attempts` and clearing/consuming the challenge on success, since
 * that's a document write specific to whichever field (phoneOtp/emailOtp/
 * passwordResetOtp) is being checked.
 */
export function checkOtpChallenge(
  challenge: IOtpChallenge | null | undefined,
  submittedCode: string
): OtpCheckResult {
  if (!challenge) return "no_challenge";
  if (challenge.expiresAt.getTime() < Date.now()) return "expired";
  if (challenge.attempts >= env.otpMaxAttempts) return "too_many_attempts";
  return challenge.codeHash === hashOtpCode(submittedCode) ? "ok" : "mismatch";
}
