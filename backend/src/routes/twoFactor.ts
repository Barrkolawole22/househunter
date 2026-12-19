import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { UserModel } from "../models/User.js";
import { env } from "../config/env.js";
import { badRequest, forbidden, unauthorized } from "../utils/errors.js";
import {
  generateSecret,
  verifyCode,
  otpauthUrl,
  encryptSecret,
  decryptSecret,
  generateRecoveryCodes,
  hashRecoveryCode,
} from "../services/totp.js";

/**
 * Staff two-step sign-in (batch 16). Flow:
 *  1. Staff signs in with their password as usual.
 *  2. Opening the admin/CS area returns 403 "2fa_required"; the screen asks for the
 *     6-digit code and calls POST /api/auth/2fa/verify, which returns a new login
 *     token marked with the time of the check (`mfa`). That unlocks the staff area for
 *     STAFF_2FA_HOURS (12 by default).
 * Set up from Admin > Security: setup -> scan the key -> enable with a first code.
 * Lost phone: a recovery code works once in place of a code, another admin can reset
 * it from Users, or on the server: npx tsx src/scripts/reset-2fa.ts email
 */
const MAX_FAILED = 8;
const LOCK_MINUTES = 15;
const codeLimit = { config: { rateLimit: { max: 10, timeWindow: "15 minutes" } } };

export default async function twoFactorRoutes(app: FastifyInstance) {
  const isStaff = (role: string) => role === "admin" || role === "cs";

  function signWithMfa(user: { _id: { toString(): string }; role: string; tokenVersion: number }) {
    return app.jwt.sign({ sub: user._id.toString(), role: user.role, tv: user.tokenVersion, mfa: Math.floor(Date.now() / 1000) });
  }

  /**
   * Checks a 6-digit code or a recovery code against the account's active secret.
   * Counts failures per account (on top of the per-IP rate limit), and consumes the
   * code: the step is recorded, a recovery code is removed.
   */
  async function checkAndConsume(userId: string, input: string): Promise<"code" | "recovery"> {
    const user = await UserModel.findById(userId);
    if (!user?.totp?.enabled || !user.totp.secretEnc) throw badRequest("Two-step sign-in isn't turned on for this account");
    if (user.totp.lockedUntil && user.totp.lockedUntil.getTime() > Date.now()) {
      const mins = Math.ceil((user.totp.lockedUntil.getTime() - Date.now()) / 60_000);
      throw unauthorized(`Too many wrong codes. Try again in ${mins} minute(s).`);
    }
    const trimmed = input.trim();
    if (/^\d{3}\s?\d{3}$/.test(trimmed)) {
      const step = verifyCode(decryptSecret(user.totp.secretEnc), trimmed, user.totp.lastStep ?? -1);
      if (step !== null) {
        // Conditional on lastStep so two simultaneous uses of one code can't both pass.
        const claimed = await UserModel.updateOne(
          { _id: user._id, $or: [{ "totp.lastStep": { $lt: step } }, { "totp.lastStep": { $exists: false } }] },
          { $set: { "totp.lastStep": step, "totp.failedAttempts": 0 }, $unset: { "totp.lockedUntil": "" } }
        );
        if (claimed.modifiedCount === 1) return "code";
      }
    } else {
      const hash = hashRecoveryCode(trimmed);
      const used = await UserModel.updateOne(
        { _id: user._id, "totp.recoveryHashes": hash },
        { $pull: { "totp.recoveryHashes": hash }, $set: { "totp.failedAttempts": 0 }, $unset: { "totp.lockedUntil": "" } }
      );
      if (used.modifiedCount === 1) return "recovery";
    }
    const failed = (user.totp.failedAttempts ?? 0) + 1;
    await UserModel.updateOne(
      { _id: user._id },
      failed >= MAX_FAILED
        ? { $set: { "totp.failedAttempts": 0, "totp.lockedUntil": new Date(Date.now() + LOCK_MINUTES * 60_000) } }
        : { $set: { "totp.failedAttempts": failed } }
    );
    throw badRequest("That code didn't work. Check the time on your phone and try the newest code.");
  }

  // GET /api/auth/2fa/status — what the staff screens need to decide what to show.
  app.get("/api/auth/2fa/status", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    const mfa = req.user.mfa;
    return {
      isStaff: isStaff(user.role),
      enabled: Boolean(user.totp?.enabled),
      verified: Boolean(user.totp?.enabled && mfa && Date.now() / 1000 - mfa < env.staff2faHours * 3600),
      required: env.requireStaff2fa && isStaff(user.role),
      recoveryCodesLeft: user.totp?.recoveryHashes?.length ?? 0,
      sessionHours: env.staff2faHours,
    };
  });

  // POST /api/auth/2fa/setup — starts setup: a new secret to put in the app.
  // Nothing changes until /enable confirms it with a working code.
  app.post("/api/auth/2fa/setup", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    if (!isStaff(user.role)) throw forbidden("Two-step sign-in is for staff accounts");
    if (user.totp?.enabled) throw badRequest("Two-step sign-in is already on. Turn it off first to set up a new phone.");
    const secret = generateSecret();
    await UserModel.updateOne({ _id: user._id }, { $set: { "totp.pendingSecretEnc": encryptSecret(secret), "totp.enabled": false } });
    return { secret: secret.replace(/(.{4})/g, "$1 ").trim(), otpauthUrl: otpauthUrl(secret, user.email) };
  });

  // POST /api/auth/2fa/enable { code } — confirms setup with the first code from the app.
  // Returns the recovery codes (shown once) and a login token that already counts as checked.
  app.post("/api/auth/2fa/enable", { preHandler: app.authenticate, ...codeLimit }, async (req) => {
    const { code } = z.object({ code: z.string().min(6).max(12) }).parse(req.body);
    const user = (req as any).currentUser;
    if (!isStaff(user.role)) throw forbidden("Two-step sign-in is for staff accounts");
    const fresh = await UserModel.findById(user._id);
    if (!fresh?.totp?.pendingSecretEnc) throw badRequest("Start setup again: no key is waiting to be confirmed");
    const secret = decryptSecret(fresh.totp.pendingSecretEnc);
    const step = verifyCode(secret, code);
    if (step === null) throw badRequest("That code didn't match. Make sure you added the key shown on this screen, then try the newest code.");
    const { codes, hashes } = generateRecoveryCodes();
    await UserModel.updateOne(
      { _id: user._id },
      {
        $set: {
          "totp.enabled": true,
          "totp.secretEnc": fresh.totp.pendingSecretEnc,
          "totp.lastStep": step,
          "totp.recoveryHashes": hashes,
          "totp.enabledAt": new Date(),
          "totp.failedAttempts": 0,
        },
        $unset: { "totp.pendingSecretEnc": "", "totp.lockedUntil": "" },
      }
    );
    return { success: true, recoveryCodes: codes, token: signWithMfa(fresh) };
  });

  // POST /api/auth/2fa/verify { code } — a 6-digit code or a recovery code. Returns a
  // new login token that unlocks the staff area for STAFF_2FA_HOURS.
  app.post("/api/auth/2fa/verify", { preHandler: app.authenticate, ...codeLimit }, async (req) => {
    const { code } = z.object({ code: z.string().min(6).max(20) }).parse(req.body);
    const user = (req as any).currentUser;
    const used = await checkAndConsume(user._id.toString(), code);
    const left = used === "recovery" ? ((await UserModel.findById(user._id, { "totp.recoveryHashes": 1 }))?.totp?.recoveryHashes?.length ?? 0) : undefined;
    return { success: true, token: signWithMfa(user), usedRecoveryCode: used === "recovery", recoveryCodesLeft: left };
  });

  // POST /api/auth/2fa/recovery-codes { code } — new set of recovery codes; old ones stop working.
  app.post("/api/auth/2fa/recovery-codes", { preHandler: app.authenticate, ...codeLimit }, async (req) => {
    const { code } = z.object({ code: z.string().min(6).max(20) }).parse(req.body);
    const user = (req as any).currentUser;
    await checkAndConsume(user._id.toString(), code);
    const { codes, hashes } = generateRecoveryCodes();
    await UserModel.updateOne({ _id: user._id }, { $set: { "totp.recoveryHashes": hashes } });
    return { success: true, recoveryCodes: codes };
  });

  // POST /api/auth/2fa/disable { code } — needs a working code, so a borrowed laptop
  // with an open session can't switch it off.
  app.post("/api/auth/2fa/disable", { preHandler: app.authenticate, ...codeLimit }, async (req) => {
    const { code } = z.object({ code: z.string().min(6).max(20) }).parse(req.body);
    const user = (req as any).currentUser;
    await checkAndConsume(user._id.toString(), code);
    await UserModel.updateOne({ _id: user._id }, { $unset: { totp: "" } });
    return { success: true };
  });
}
