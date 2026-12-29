import type { MediaMeta } from "../utils/liveMedia.js";
import { Schema, model, Types } from "mongoose";

// "cs" = Customer Support: an employee role, distinct from admin. See each admin
// route's guard (app.requireRole(...)) for exactly what cs can and can't touch —
// adding another employee-level role later just means adding it to this union and
// to the specific route guards it should pass, not restructuring anything.
export type UserRole = "renter" | "occupant" | "admin" | "cs";

/** codeHash is always a SHA-256 hash of the OTP — the plaintext code is never stored. */
export interface IOtpChallenge {
  codeHash: string;
  expiresAt: Date;
  attempts: number;
}

const otpChallengeSchemaDef = {
  codeHash: String,
  expiresAt: Date,
  attempts: { type: Number, default: 0 },
};

export interface IUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  // Set when the account was created (or linked) via "Continue with Google". Such
  // accounts still get a random passwordHash (see routes/auth.ts google/complete) so
  // the schema's required passwordHash holds — they can later set a real password via
  // the existing forgot-password flow if they want email+password login too.
  googleId?: string;
  // Persisted proof the 18+ confirmation was captured at signup — admin-visible
  // compliance record, not just a one-time form validation that leaves no trace.
  ageConfirmedAt?: Date;
  role: UserRole;
  // Primary account-verification gate at registration (replaces NIN in that role —
  // NIN is now an optional post-publish "Verified" badge, see models/Listing.ts).
  phoneVerified: boolean;
  /** Where refunds and withdrawals go. accountName comes from the bank, never the user. */
  bankAccount?: { bankCode: string; bankName: string; accountNumber: string; accountName: string };
  phoneOtp?: IOtpChallenge | null;
  // Non-blocking — confirms the email address is real, doesn't gate login.
  emailVerified: boolean;
  emailOtp?: IOtpChallenge | null;
  passwordResetOtp?: IOtpChallenge | null;
  ninVerified: boolean;
  ninVerification?: {
    status: "pending" | "passed" | "failed";
    matchedName?: string;
    provider?: string;
    reference?: string;
    checkedAt?: Date;
    // A-fix: SHA-256 hash of the submitted NIN (never the raw number) — lets us detect
    // the same NIN being used to verify multiple accounts without storing the NIN
    // itself in plaintext (doc §6/§7: reuse detection + sensitive-field handling).
    ninHash?: string;
  };
  avatarColor?: string;
  avatarUrl?: string;
  // Shown to a renter only once they've funded the viewing deposit — same visibility
  // tier as phone/email in the poster contact card (see utils/dto.ts).
  socialLinks?: {
    whatsapp?: string;
    instagram?: string;
    facebook?: string;
    x?: string;
  };
  wallet: {
    withdrawable: number;
    locked_to_reuse: number;
    refunded: number;
    held: number; // internal escrow bucket — never exposed in the 3-state walletBreakdown DTO
    // B4: set when locked_to_reuse goes from 0 -> positive, cleared when it returns to 0.
    // The unclaimed-funds sweep (jobs/scheduledJobs.ts) auto-refunds any balance whose
    // lockedToReuseSince is older than env.unclaimedFundsDays.
    lockedToReuseSince?: Date;
  };
  onboardingConsent?: string[]; // most recent snapshot, kept for cheap reads elsewhere
  // A-fix: append-only, timestamped consent history (doc §7) — previously each
  // submission overwrote onboardingConsent with no record of what was agreed to or
  // when, so there was no audit trail at all.
  consentHistory?: { items: string[]; agreedAt: Date }[];
  // Staging area for the pre-listing steps of the post flow (consent, NIN, video,
  // tenancy doc, location) — the frontend collects these BEFORE a Listing exists,
  // so they land here first and get pulled onto the Listing at /api/post/details.
  draftAssets?: {
    video?: { streamId: string; url: string; durationLabel: string };
    // Primary listing media for now — see routes/post.ts's /photos endpoint. Video
    // stays supported (Cloudflare Stream code untouched) but is optional; photos are
    // the required media until video gets re-enabled in the flow.
    photos?: string[];
    tenancyAgreement?: { url: string; nameMatch: boolean };
    gps?: { lat: number; lng: number; accuracyMeters: number; capturedAt?: Date };
    uploadedVideo?: { streamId: string; url: string; durationLabel: string };
    mediaMeta?: MediaMeta[];
    manualLocation?: { state: string; lga?: string };
  };
  flags: string[];
  suspended: boolean;
  // Account-level brute-force lockout, layered on top of the IP-based rate limit on
  // /api/auth/login (routes/auth.ts) — this catches a distributed attack against one
  // account from many IPs, which a per-IP limiter alone can't.
  failedLoginAttempts: number;
  lockedUntil?: Date;
  // Bumped on demand (PATCH /api/auth/logout-all) or on password reset. Every JWT
  // carries the tokenVersion it was issued with; a mismatch means "log out of all
  // devices" was used since, so the token is rejected even though it hasn't expired.
  tokenVersion: number;
  // Referrals (services/referralService.ts). referralCode is created on first request
  // for it; referredBy is set once at signup and never changed; referralRewardedAt
  // marks that this user's first lease has already earned their referrer a reward,
  // so it can only ever happen once per referred person.
  referralCode?: string;
  referredBy?: Types.ObjectId;
  referralRewardedAt?: Date;
  // Batch 17: "no news and offers" (marketing emails only; account emails still go).
  marketingOptOut?: boolean;
  marketingOptOutAt?: Date;
  // Staff two-step sign-in (batch 16, services/totp.ts). Secrets are encrypted;
  // recovery codes are stored as hashes only.
  totp?: {
    enabled: boolean;
    secretEnc?: string;
    pendingSecretEnc?: string;
    lastStep?: number;
    recoveryHashes?: string[];
    enabledAt?: Date;
    failedAttempts?: number;
    lockedUntil?: Date;
  };
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    phone: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
    googleId: { type: String, unique: true, sparse: true },
    ageConfirmedAt: { type: Date },
    role: { type: String, enum: ["renter", "occupant", "admin", "cs"], required: true },
    phoneVerified: { type: Boolean, default: false },
    bankAccount: {
      type: new Schema({ bankCode: String, bankName: String, accountNumber: String, accountName: String }, { _id: false }),
      default: undefined,
    },
    phoneOtp: otpChallengeSchemaDef,
    emailVerified: { type: Boolean, default: false },
    emailOtp: otpChallengeSchemaDef,
    passwordResetOtp: otpChallengeSchemaDef,
    ninVerified: { type: Boolean, default: false },
    ninVerification: {
      status: { type: String, enum: ["pending", "passed", "failed"] },
      matchedName: String,
      provider: String,
      reference: String,
      checkedAt: Date,
      ninHash: { type: String, index: true },
    },
    avatarColor: String,
    avatarUrl: String,
    socialLinks: {
      whatsapp: String,
      instagram: String,
      facebook: String,
      x: String,
    },
    wallet: {
      withdrawable: { type: Number, default: 0 },
      locked_to_reuse: { type: Number, default: 0 },
      refunded: { type: Number, default: 0 },
      held: { type: Number, default: 0 },
      lockedToReuseSince: { type: Date },
    },
    onboardingConsent: { type: [String], default: undefined },
    consentHistory: {
      type: [{ items: [String], agreedAt: Date }],
      default: undefined,
    },
    draftAssets: {
      video: { streamId: String, url: String, durationLabel: String },
      photos: { type: [String], default: undefined },
      tenancyAgreement: { url: String, nameMatch: Boolean },
      gps: { lat: Number, lng: Number, accuracyMeters: Number, capturedAt: Date },
      uploadedVideo: { streamId: String, url: String, durationLabel: String },
      // Same shape as Listing.mediaMeta.
      mediaMeta: {
        type: [{ _id: false, key: String, kind: String, source: String, lat: Number, lng: Number, accuracyMeters: Number, capturedAt: Date, addedAt: Date }],
        default: undefined,
      },
      manualLocation: { state: String, lga: String },
    },
    flags: { type: [String], default: [] },
    suspended: { type: Boolean, default: false },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date },
    tokenVersion: { type: Number, default: 0 },
    referralCode: { type: String, unique: true, sparse: true },
    referredBy: { type: Schema.Types.ObjectId, ref: "User", index: true },
    referralRewardedAt: { type: Date },
    marketingOptOut: { type: Boolean, default: false },
    marketingOptOutAt: Date,
    totp: {
      enabled: { type: Boolean, default: false },
      secretEnc: String,
      pendingSecretEnc: String,
      lastStep: Number,
      recoveryHashes: { type: [String], default: undefined },
      enabledAt: Date,
      failedAttempts: { type: Number, default: 0 },
      lockedUntil: Date,
    },
    deletedAt: { type: Date },
  },
  { timestamps: true }
);

userSchema.index({ role: 1 });

export const UserModel = model<IUser>("User", userSchema);

/**
 * Frontend wallet model (see lib/types.ts WalletBreakdown) is exactly 3 states:
 * withdrawable_unapplied, locked_to_reuse, withdrawable_refunded. Money currently
 * committed to an open Application lives in the internal `held` bucket and is
 * deliberately excluded from both the breakdown and the total balance shown to
 * the user — it isn't theirs to spend or withdraw until the application resolves.
 */
export function walletBreakdownDTO(wallet: IUser["wallet"]) {
  return {
    withdrawable_unapplied: wallet.withdrawable,
    locked_to_reuse: wallet.locked_to_reuse,
    withdrawable_refunded: wallet.refunded,
    // Deposits committed to inspections (moved out of your usable balance when you
    // applied). Not spendable and not counted in totalWalletBalance, but shown so the
    // money doesn't look like it vanished — it comes back via refund/release.
    held_for_inspections: wallet.held,
  };
}

/**
 * Viewing access: the wallet holds the viewing deposit, either still free or already
 * committed to open applications (`held`). A deposit in use keeps unlocking every
 * listing: one top-up covers many applications (see services/walletService.ts).
 */
export function hasViewingDeposit(wallet: IUser["wallet"], depositAmount: number): boolean {
  return totalWalletBalance(wallet) + (wallet.held ?? 0) >= depositAmount;
}

export function totalWalletBalance(wallet: IUser["wallet"]): number {
  return wallet.withdrawable + wallet.locked_to_reuse + wallet.refunded;
}
