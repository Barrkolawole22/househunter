import type { FastifyInstance, FastifyReply } from "fastify";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { z } from "zod";
import { UserModel } from "../models/User.js";
import { toUserDTO } from "../utils/dto.js";
import { HttpError, badRequest, unauthorized, notFound } from "../utils/errors.js";
import { generateOtpCode, buildOtpChallenge, checkOtpChallenge } from "../services/otp.js";
import { sendOtpSms } from "../services/sms.js";
import { sendEmail, emailVerificationOtpEmail, passwordResetOtpEmail } from "../services/email.js";
import { saveUpload } from "../services/fileStorage.js";
import { validateUpload } from "../utils/fileValidation.js";
import { normalizePhone, isDialablePhone, PHONE_HINT } from "../utils/phone.js";
import { OAuth2Client } from "google-auth-library";
import { resolveReferrer } from "../services/referralService.js";
import { env } from "../config/env.js";

// Tighter than the app-wide default (100/min) — these are exactly the endpoints a
// brute-force or OTP-guessing/spamming script would hit. Keyed by IP by default,
// which is what @fastify/rate-limit does out of the box.
const strictAuthLimit = { config: { rateLimit: { max: 5, timeWindow: "15 minutes" } } };

const ADD_PHONE_TICKET_MINUTES = 15;

const registerSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().min(7).refine(isDialablePhone, PHONE_HINT),
  password: z.string().min(8),
  // One account type for everyone (browse, apply, and post). Kept optional so older
  // clients that still send a role keep working; the value no longer gates anything.
  role: z.enum(["renter", "occupant"]).optional().default("renter"),
  // A-fix: minimum age gate (doc §2) — self-attestation rather than collecting a date
  // of birth, since this app handles financial transactions and tenancy. Must be
  // explicitly true; omitting it or sending false both fail validation.
  confirmedAge18: z.literal(true, {
    errorMap: () => ({ message: "You must confirm you are 18 or older to register" }),
  }),
  // From a share link (/register?ref=CODE). An unknown or malformed code is ignored
  // rather than rejected: a typo in a friend's link shouldn't block signing up.
  referralCode: z.string().max(20).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const googleClient = env.googleClientId ? new OAuth2Client(env.googleClientId) : null;

export default async function authRoutes(app: FastifyInstance) {
  /**
   * The next step for someone who proved who they are (right password, or Google)
   * but whose phone isn't verified yet: text them a code. If the phone on the
   * account isn't a number that can receive a text (an email in the phone field, as
   * happened with old accounts), ask them for a number instead of crashing: they get
   * a 15-minute ticket that lets them set it, via POST /api/auth/add-phone.
   */
  async function startPhoneVerification(user: { _id: { toString(): string }; phone: string; email: string }, reply: FastifyReply) {
    if (!isDialablePhone(user.phone)) {
      reply.send({ phoneRequired: true, phoneTicket: phoneTicketFor(user), email: user.email });
      return;
    }
    const code = generateOtpCode();
    await UserModel.findByIdAndUpdate(user._id, { $set: { phoneOtp: buildOtpChallenge(code) } });
    await textCodeAndReply(user, user.phone, code, reply);
  }

  function phoneTicketFor(user: { _id: { toString(): string } }) {
    return app.jwt.sign({ sub: user._id.toString(), purpose: "add-phone" }, { expiresIn: `${ADD_PHONE_TICKET_MINUTES}m` });
  }

  /**
   * Texts the code and sends the "enter your code" response. The response always
   * carries a phoneTicket so the code screen can offer "Skip for now": verifying
   * the phone is only required before posting a listing (routes/post.ts). If the
   * text can't be sent (SMS provider down, sender ID not approved yet), that's
   * reported as sendFailed instead of an error, so the person can still skip and
   * get in, rather than being locked out by an SMS problem.
   */
  async function textCodeAndReply(user: { _id: { toString(): string } }, phone: string, code: string, reply: FastifyReply) {
    let sendFailed = false;
    try {
      await sendOtpSms({ phone, code });
    } catch (err) {
      if (!(err instanceof HttpError) || err.statusCode !== 502) throw err;
      sendFailed = true;
    }
    reply.send({
      otpRequired: true,
      userId: user._id.toString(),
      phone,
      phoneTicket: phoneTicketFor(user),
      ...(sendFailed ? { sendFailed: true } : {}),
    });
  }

  /** Checks a ticket from startPhoneVerification and returns its account. */
  async function userFromPhoneTicket(phoneTicket: string) {
    let ticket: { sub: string; purpose?: string };
    try {
      ticket = app.jwt.verify(phoneTicket);
    } catch {
      throw unauthorized("This step timed out. Please sign in again.");
    }
    if (ticket.purpose !== "add-phone") throw unauthorized("This step timed out. Please sign in again.");
    const user = await UserModel.findById(ticket.sub);
    if (!user || user.suspended || user.deletedAt) throw unauthorized("Please sign in again.");
    return user;
  }

  // POST /api/auth/skip-phone { phoneTicket } — "Skip for now" on the add-phone
  // screen: sign in without a verified phone. Browsing, saving and applying work as
  // usual; posting a listing asks for a verified phone before it can be submitted
  // (requireVerifiedPhone in routes/post.ts). The next sign-in asks again.
  app.post("/api/auth/skip-phone", strictAuthLimit, async (req, reply) => {
    const { phoneTicket } = z.object({ phoneTicket: z.string().min(10) }).parse(req.body);
    const user = await userFromPhoneTicket(phoneTicket);
    const token = app.jwt.sign({ sub: user._id.toString(), role: user.role, tv: user.tokenVersion });
    reply.send({ token, user: toUserDTO(user) });
  });

  // POST /api/auth/phone/send-code { phone? } — for a signed-in user verifying their
  // phone later (the posting flow asks for this). With `phone`, that number replaces
  // the one on the account first. Then the usual /api/auth/verify-phone finishes it.
  app.post("/api/auth/phone/send-code", { preHandler: app.authenticate, ...strictAuthLimit }, async (req, reply) => {
    const body = z.object({ phone: z.string().min(7).refine(isDialablePhone, PHONE_HINT).optional() }).parse(req.body ?? {});
    const user = (req as any).currentUser;
    if (body.phone) {
      const phone = normalizePhone(body.phone);
      if (phone !== user.phone) {
        if (await UserModel.exists({ phone, _id: { $ne: user._id } })) {
          throw badRequest("An account with this phone number already exists");
        }
        user.phone = phone;
        user.phoneVerified = false;
      }
    }
    if (user.phoneVerified) throw badRequest("Your phone number is already verified");
    if (!isDialablePhone(user.phone)) throw badRequest("Add a phone number first");
    const code = generateOtpCode();
    user.phoneOtp = buildOtpChallenge(code) as any;
    await user.save();
    await sendOtpSms({ phone: user.phone, code });
    reply.send({ otpRequired: true, userId: user._id.toString(), phone: user.phone });
  });

  // POST /api/auth/add-phone { phoneTicket, phone } — second half of the above: saves
  // the number and texts a code to it, then the usual verify-phone screen takes over.
  app.post("/api/auth/add-phone", strictAuthLimit, async (req, reply) => {
    const body = z
      .object({ phoneTicket: z.string().min(10), phone: z.string().min(7).refine(isDialablePhone, PHONE_HINT) })
      .parse(req.body);
    const user = await userFromPhoneTicket(body.phoneTicket);
    if (user.phoneVerified) throw badRequest("This account already has a verified phone. Sign in again.");

    const phone = normalizePhone(body.phone);
    if (await UserModel.exists({ phone, _id: { $ne: user._id } })) {
      throw badRequest("An account with this phone number already exists");
    }
    const code = generateOtpCode();
    user.phone = phone;
    user.phoneOtp = buildOtpChallenge(code) as any;
    await user.save();
    await textCodeAndReply(user, phone, code, reply);
  });

  // POST /api/auth/register — creates the account but does NOT issue a session token.
  // Phone OTP is the primary account-verification gate: the account exists in the DB
  // but is unusable (login also blocked, see below) until POST /api/auth/verify-phone
  // succeeds. This replaces NIN in that role — NIN is now an optional post-publish
  // "Verified" badge (see models/Listing.ts).
  app.post("/api/auth/register", strictAuthLimit, async (req, reply) => {
    const body = registerSchema.parse(req.body);
    const existing = await UserModel.findOne({ email: body.email.toLowerCase() });
    if (existing) throw badRequest("An account with this email already exists");
    const phone = normalizePhone(body.phone);
    if (await UserModel.findOne({ phone })) {
      throw badRequest("An account with this phone number already exists");
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const code = generateOtpCode();
    const referredBy = await resolveReferrer(body.referralCode);
    const user = await UserModel.create({
      name: body.name,
      email: body.email.toLowerCase(),
      phone,
      passwordHash,
      referredBy,
      role: body.role,
      phoneVerified: false,
      phoneOtp: buildOtpChallenge(code),
      ageConfirmedAt: new Date(),
    });
    await textCodeAndReply(user, user.phone, code, reply);
  });

  // POST /api/auth/verify-phone { userId, code } — on success, activates the account
  // and issues the session token for the first time.
  app.post("/api/auth/verify-phone", strictAuthLimit, async (req, reply) => {
    const { userId, code } = z.object({ userId: z.string(), code: z.string() }).parse(req.body);
    const user = await UserModel.findById(userId);
    if (!user) throw notFound("Account not found");
    if (user.phoneVerified) throw badRequest("This account is already verified");

    const result = checkOtpChallenge(user.phoneOtp, code);
    if (result === "mismatch") {
      await UserModel.findByIdAndUpdate(userId, { $inc: { "phoneOtp.attempts": 1 } });
    }
    if (result === "expired") throw badRequest("This code has expired — request a new one");
    if (result === "too_many_attempts") throw badRequest("Too many attempts — request a new code");
    if (result === "no_challenge") throw badRequest("No verification in progress — request a new code");
    if (result === "mismatch") throw badRequest("Incorrect code");

    await UserModel.findByIdAndUpdate(userId, { $set: { phoneVerified: true, phoneOtp: null } });
    const verifiedUser = await UserModel.findById(userId);
    if (!verifiedUser) throw notFound("Account not found");

    const token = app.jwt.sign({ sub: verifiedUser._id.toString(), role: verifiedUser.role, tv: verifiedUser.tokenVersion });
    reply.send({ token, user: toUserDTO(verifiedUser) });
  });

  // POST /api/auth/resend-phone-otp { userId }
  app.post("/api/auth/resend-phone-otp", strictAuthLimit, async (req, reply) => {
    const { userId } = z.object({ userId: z.string() }).parse(req.body);
    const user = await UserModel.findById(userId);
    if (!user) throw notFound("Account not found");
    if (user.phoneVerified) throw badRequest("This account is already verified");

    const code = generateOtpCode();
    await UserModel.findByIdAndUpdate(userId, { $set: { phoneOtp: buildOtpChallenge(code) } });
    await sendOtpSms({ phone: user.phone, code });
    reply.send({ success: true });
  });

  // Account-level lockout: 5 wrong passwords locks the account for 15 minutes,
  // regardless of which IP they're coming from — layered on top of the per-IP rate
  // limit above, which alone can't stop a distributed attack on one account.
  const MAX_LOGIN_ATTEMPTS = 5;
  const LOCKOUT_MINUTES = 15;

  app.post("/api/auth/login", strictAuthLimit, async (req, reply) => {
    const body = loginSchema.parse(req.body);
    const user = await UserModel.findOne({ email: body.email.toLowerCase() });
    if (!user) throw unauthorized("Invalid email or password");

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      const minutesLeft = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
      throw unauthorized(`Too many failed attempts. Try again in ${minutesLeft} minute(s).`);
    }

    const ok = await bcrypt.compare(body.password, user.passwordHash);
    if (!ok) {
      const attempts = (user.failedLoginAttempts ?? 0) + 1;
      const update: Record<string, unknown> = { failedLoginAttempts: attempts };
      if (attempts >= MAX_LOGIN_ATTEMPTS) {
        update.lockedUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60_000);
        update.failedLoginAttempts = 0;
      }
      await UserModel.findByIdAndUpdate(user._id, { $set: update });
      if (attempts >= MAX_LOGIN_ATTEMPTS) {
        throw unauthorized(`Too many failed attempts. Try again in ${LOCKOUT_MINUTES} minute(s).`);
      }
      throw unauthorized("Invalid email or password");
    }
    if (user.suspended) throw unauthorized("Account suspended");
    if (user.deletedAt) throw unauthorized("Invalid email or password");

    if (user.failedLoginAttempts || user.lockedUntil) {
      await UserModel.findByIdAndUpdate(user._id, {
        $set: { failedLoginAttempts: 0 },
        $unset: { lockedUntil: "" },
      });
    }

    if (!user.phoneVerified) {
      // Password was correct, so this is genuinely their account — recover them into
      // the OTP flow instead of a dead end, with a fresh code in case the original expired.
      await startPhoneVerification(user, reply);
      return;
    }

    const token = app.jwt.sign({ sub: user._id.toString(), role: user.role, tv: user.tokenVersion });
    reply.send({ token, user: toUserDTO(user) });
  });

  // POST /api/auth/google { idToken } — "Continue with Google". idToken comes from
  // Google Identity Services on the frontend (ID-token flow, no client secret needed).
  //  - googleId already linked to an account -> log straight in (send an OTP first if
  //    that account's phone still isn't verified, same as normal login).
  //  - no googleId match, but the Google email matches an existing account -> link
  //    googleId to it (safe because Google itself verified the email) and log in.
  //  - neither -> this is a brand-new signup. We still require a phone number (the
  //    schema requires one, and the whole inspection flow depends on it), so instead
  //    of creating the account here we hand back the verified Google identity and let
  //    the frontend collect a phone number, then call google/complete below.
  app.post("/api/auth/google", strictAuthLimit, async (req, reply) => {
    if (!googleClient) throw badRequest("Google sign-in isn't configured on this server");
    const { idToken } = z.object({ idToken: z.string().min(10) }).parse(req.body);

    const ticket = await googleClient.verifyIdToken({ idToken, audience: env.googleClientId }).catch(() => null);
    const payload = ticket?.getPayload();
    if (!payload?.sub || !payload.email) throw unauthorized("Invalid Google sign-in");
    if (!payload.email_verified) throw unauthorized("Your Google account's email isn't verified");

    let user = await UserModel.findOne({ googleId: payload.sub });
    if (!user) {
      const byEmail = await UserModel.findOne({ email: payload.email.toLowerCase() });
      if (byEmail) {
        user = await UserModel.findByIdAndUpdate(byEmail._id, { $set: { googleId: payload.sub } }, { new: true });
      }
    }

    if (!user) {
      reply.send({
        newAccount: true,
        google: { googleId: payload.sub, email: payload.email.toLowerCase(), name: payload.name ?? "", avatarUrl: payload.picture },
      });
      return;
    }

    if (user.suspended) throw unauthorized("Account suspended");
    if (user.deletedAt) throw unauthorized("Invalid email or password");

    if (!user.phoneVerified) {
      await startPhoneVerification(user, reply);
      return;
    }

    const token = app.jwt.sign({ sub: user._id.toString(), role: user.role, tv: user.tokenVersion });
    reply.send({ token, user: toUserDTO(user) });
  });

  // POST /api/auth/google/complete { googleId, email, name, phone, confirmedAge18 } —
  // finishes a brand-new Google signup once the frontend has collected a phone
  // number. Creates the account (random password — see IUser.googleId comment) and
  // sends the same phone OTP challenge as normal registration, so it reuses the
  // existing verify-phone screen.
  app.post("/api/auth/google/complete", strictAuthLimit, async (req, reply) => {
    const body = z
      .object({
        googleId: z.string().min(5),
        email: z.string().email(),
        name: z.string().min(1),
        avatarUrl: z.string().optional(),
        phone: z.string().min(7).refine(isDialablePhone, PHONE_HINT),
        confirmedAge18: z.literal(true, {
          errorMap: () => ({ message: "You must confirm you are 18 or older to register" }),
        }),
        referralCode: z.string().max(20).optional(),
      })
      .parse(req.body);

    if (await UserModel.exists({ googleId: body.googleId })) {
      throw badRequest("This Google account is already registered");
    }
    if (await UserModel.exists({ email: body.email.toLowerCase() })) {
      throw badRequest("An account with this email already exists");
    }
    const phone = normalizePhone(body.phone);
    if (await UserModel.exists({ phone })) {
      throw badRequest("An account with this phone number already exists");
    }

    const passwordHash = await bcrypt.hash(crypto.randomUUID(), 10);
    const code = generateOtpCode();
    const user = await UserModel.create({
      name: body.name,
      email: body.email.toLowerCase(),
      phone,
      passwordHash,
      googleId: body.googleId,
      referredBy: await resolveReferrer(body.referralCode),
      role: "renter",
      emailVerified: true, // Google already verified this address
      avatarUrl: body.avatarUrl,
      phoneOtp: buildOtpChallenge(code),
      ageConfirmedAt: new Date(),
    });
    await textCodeAndReply(user, phone, code, reply); // the normalized number, same as what was saved
  });

  // POST /api/auth/change-password { currentPassword, newPassword } — for a logged-in
  // user who knows their current password (forgot-password was the only way before).
  // Bumps tokenVersion so every OTHER device is logged out, and returns a fresh token so
  // THIS device stays signed in. Accounts created with Google have an unknown random
  // password — they set one through forgot-password instead.
  app.post("/api/auth/change-password", { preHandler: app.authenticate, config: strictAuthLimit.config }, async (req, reply) => {
    const { currentPassword, newPassword } = z
      .object({ currentPassword: z.string().min(1), newPassword: z.string().min(8) })
      .parse(req.body);
    const user = (req as any).currentUser;
    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw badRequest("Your current password is incorrect");
    }
    if (currentPassword === newPassword) throw badRequest("Choose a password different from your current one");

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const updated = await UserModel.findByIdAndUpdate(
      user._id,
      { $set: { passwordHash }, $inc: { tokenVersion: 1 } },
      { new: true }
    );
    if (!updated) throw badRequest("Could not update your password");
    const token = app.jwt.sign({ sub: updated._id.toString(), role: updated.role, tv: updated.tokenVersion });
    reply.send({ success: true, token });
  });

  // POST /api/auth/logout-all — bumps tokenVersion so every token issued before this
  // moment (every other logged-in device/browser) stops working immediately, without
  // needing a server-side token blocklist. This device must log in again too.
  app.post("/api/auth/logout-all", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    await UserModel.findByIdAndUpdate(user._id, { $inc: { tokenVersion: 1 } });
    reply.send({ success: true });
  });

  app.get("/api/auth/session", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    reply.send({ user: toUserDTO(user) });
  });

  // PATCH /api/auth/profile — name, email, phone, and social links (whatsapp/
  // instagram/facebook/x). Changing email or phone resets that field's verified
  // flag — the OLD number/address was verified, not the new one — and a changed
  // phone immediately gets a fresh OTP sent so re-verifying is one step away. This
  // does NOT invalidate the current session (JWTs aren't re-checked against
  // phoneVerified per-request, only at login/register), so editing your phone
  // won't lock you out mid-session — only a future login enforces it.
  app.patch("/api/auth/profile", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    const body = z
      .object({
        name: z.string().min(1).optional(),
        email: z.string().email().optional(),
        phone: z.string().min(7).refine(isDialablePhone, PHONE_HINT).optional(),
        socialLinks: z
          .object({
            whatsapp: z.string().max(200).optional(),
            instagram: z.string().max(200).optional(),
            facebook: z.string().max(200).optional(),
            x: z.string().max(200).optional(),
          })
          .partial()
          .optional(),
      })
      .parse(req.body);

    const updates: Record<string, unknown> = {};
    if (body.name) updates.name = body.name;
    if (body.socialLinks) {
      updates.socialLinks = { ...(user.socialLinks ?? {}), ...body.socialLinks };
    }

    let phoneOtpJustSent = false;
    if (body.email && body.email.toLowerCase() !== user.email) {
      const existing = await UserModel.findOne({ email: body.email.toLowerCase() });
      if (existing) throw badRequest("That email is already in use by another account");
      updates.email = body.email.toLowerCase();
      updates.emailVerified = false;
    }
    if (body.phone) {
      const phone = normalizePhone(body.phone);
      if (phone !== user.phone) {
        const existingPhone = await UserModel.findOne({ phone });
        if (existingPhone) throw badRequest("That phone number is already in use by another account");
        updates.phone = phone;
        updates.phoneVerified = false;
        const code = generateOtpCode();
        updates.phoneOtp = buildOtpChallenge(code);
        await sendOtpSms({ phone, code });
        phoneOtpJustSent = true;
      }
    }

    const updated = await UserModel.findByIdAndUpdate(user._id, { $set: updates }, { new: true });
    if (!updated) throw notFound("Account not found");
    reply.send({ user: toUserDTO(updated), phoneOtpJustSent });
  });

  // POST /api/auth/avatar — multipart, single image file.
  app.post("/api/auth/avatar", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    const file = await req.file();
    if (!file) throw badRequest("A file is required");
    const buffer = await file.toBuffer();
    validateUpload(buffer, { maxBytes: 5 * 1024 * 1024, kind: "image" });
    const url = await saveUpload("avatars", file.filename, buffer);
    const updated = await UserModel.findByIdAndUpdate(user._id, { $set: { avatarUrl: url } }, { new: true });
    reply.send({ user: toUserDTO(updated!) });
  });

  // POST /api/auth/send-email-otp — authenticated, non-blocking (doesn't gate login).
  // Confirms the email address is real; separate from phone OTP, which is the
  // account-activation gate.
  app.post("/api/auth/send-email-otp", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    if (user.emailVerified) throw badRequest("Your email is already verified");
    const code = generateOtpCode();
    await UserModel.findByIdAndUpdate(user._id, { $set: { emailOtp: buildOtpChallenge(code) } });
    const { subject, html } = emailVerificationOtpEmail({
      name: user.name,
      code,
      expiryMinutes: 10,
    });
    await sendEmail({ to: user.email, subject, html });
    reply.send({ success: true });
  });

  // POST /api/auth/verify-email { code }
  app.post("/api/auth/verify-email", { preHandler: app.authenticate }, async (req, reply) => {
    const { code } = z.object({ code: z.string() }).parse(req.body);
    const user = (req as any).currentUser;
    const result = checkOtpChallenge(user.emailOtp, code);
    if (result === "mismatch") {
      await UserModel.findByIdAndUpdate(user._id, { $inc: { "emailOtp.attempts": 1 } });
    }
    if (result === "expired") throw badRequest("This code has expired — request a new one");
    if (result === "too_many_attempts") throw badRequest("Too many attempts — request a new code");
    if (result === "no_challenge") throw badRequest("No verification in progress — request a new code");
    if (result === "mismatch") throw badRequest("Incorrect code");

    await UserModel.findByIdAndUpdate(user._id, { $set: { emailVerified: true, emailOtp: null } });
    reply.send({ success: true });
  });

  // POST /api/auth/forgot-password { email } — always responds success, regardless of
  // whether the email exists, to avoid leaking which emails are registered.
  app.post("/api/auth/forgot-password", strictAuthLimit, async (req, reply) => {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const user = await UserModel.findOne({ email: email.toLowerCase() });
    if (user && !user.deletedAt) {
      const code = generateOtpCode();
      await UserModel.findByIdAndUpdate(user._id, { $set: { passwordResetOtp: buildOtpChallenge(code) } });
      const { subject, html } = passwordResetOtpEmail({ name: user.name, code, expiryMinutes: 10 });
      await sendEmail({ to: user.email, subject, html });
    }
    reply.send({ success: true });
  });

  // POST /api/auth/reset-password { email, code, newPassword }
  app.post("/api/auth/reset-password", strictAuthLimit, async (req, reply) => {
    const { email, code, newPassword } = z
      .object({ email: z.string().email(), code: z.string(), newPassword: z.string().min(8) })
      .parse(req.body);
    const user = await UserModel.findOne({ email: email.toLowerCase() });
    if (!user) throw badRequest("Invalid or expired code");

    const result = checkOtpChallenge(user.passwordResetOtp, code);
    if (result === "mismatch") {
      await UserModel.findByIdAndUpdate(user._id, { $inc: { "passwordResetOtp.attempts": 1 } });
    }
    if (result !== "ok") throw badRequest("Invalid or expired code");

    const passwordHash = await bcrypt.hash(newPassword, 10);
    // Bump tokenVersion too — a password reset should also log out anyone who might
    // be using a stolen session, and it clears any active lockout.
    await UserModel.findByIdAndUpdate(user._id, {
      $set: { passwordHash, passwordResetOtp: null, failedLoginAttempts: 0 },
      $unset: { lockedUntil: "" },
      $inc: { tokenVersion: 1 },
    });
    reply.send({ success: true });
  });

  // GET /api/auth/export — doc §7 NDPC compliance: the user's own data, reachable
  // from account settings, not just a policy on paper.
  app.get("/api/auth/export", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    const [ApplicationModel, ListingModel, WalletTransactionModel] = await Promise.all([
      import("../models/Application.js").then((m) => m.ApplicationModel),
      import("../models/Listing.js").then((m) => m.ListingModel),
      import("../models/WalletTransaction.js").then((m) => m.WalletTransactionModel),
    ]);
    const [applications, listings, transactions] = await Promise.all([
      ApplicationModel.find({ renterId: user._id }),
      ListingModel.find({ occupantId: user._id }),
      WalletTransactionModel.find({ userId: user._id }),
    ]);
    reply.send({
      exportedAt: new Date().toISOString(),
      profile: toUserDTO(user),
      email: user.email,
      phone: user.phone,
      consentHistory: user.consentHistory,
      applications,
      listings,
      walletTransactions: transactions,
    });
  });

  // DELETE /api/auth/account — doc §2/§7: reachable account deletion. Anonymizes PII
  // rather than hard-deleting, since the user is referenced by Listing/Application/
  // WalletTransaction records that must survive for financial audit and other users'
  // transaction history — a hard delete would either orphan those records or force
  // cascading deletes that destroy other people's legitimate records too. Blocked
  // while funds are actively held/committed, since that money needs to resolve first.
  app.delete("/api/auth/account", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    if (user.wallet.held > 0) {
      throw badRequest("You have funds committed to an active application — resolve it before deleting your account");
    }
    const { ListingModel } = await import("../models/Listing.js");
    const activeListing = await ListingModel.exists({
      occupantId: user._id,
      status: { $in: ["pending_review", "live", "flagged"] },
    });
    if (activeListing) {
      throw badRequest("You have an active listing — take it down before deleting your account");
    }

    await UserModel.findByIdAndUpdate(user._id, {
      $set: {
        name: "Deleted user",
        email: `deleted-${user._id}@househunter.invalid`,
        phone: "",
        passwordHash: await bcrypt.hash(crypto.randomUUID(), 10),
        deletedAt: new Date(),
        avatarColor: undefined,
      },
    });
    reply.send({ success: true });
  });
}
