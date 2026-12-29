// Core data contracts shared across the renter app and admin console.
// These are intentionally shaped to match what the backend will expose —
// see companion backend documentation. Mock data implements these same
// interfaces so swapping lib/api/* for real fetch calls is a drop-in change.

import type { BedroomType } from "./listing-taxonomy";
import type { SupportCategory } from "./support-categories";

// Wallet fund state — exactly the three states the backend is spec'd to
// build (see backend build doc §7). A Wallet's balance is split across
// these simultaneously, which is why it lives on a breakdown object
// (WalletBreakdown below) rather than as a single scalar on User.
export type WalletFundState = "withdrawable_unapplied" | "locked_to_reuse" | "withdrawable_refunded";

export interface WalletBreakdown {
  withdrawable_unapplied: number;
  locked_to_reuse: number;
  withdrawable_refunded: number;
  // Committed to inspections you applied for — not spendable, returns via refund/release.
  held_for_inspections?: number;
}

// Ledger-entry status for a single Transaction row (Payments & Wallets
// admin view). Deliberately a *different* value space from WalletFundState
// above — a transaction's own lifecycle ("held" pending occupant-incentive
// confirmation, "completed" once fully settled) isn't the same thing as
// which of the three wallet fund states money currently sits in.
export type TransactionState = "locked" | "completed" | "held" | "withdrawable";

export type UserRole = "renter" | "occupant" | "admin" | "cs";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  bankAccount?: BankAccount;
  phoneVerified: boolean;
  emailVerified: boolean;
  ninVerified: boolean;
  avatarColor?: string;
  avatarUrl?: string;
  socialLinks?: {
    whatsapp?: string;
    instagram?: string;
    facebook?: string;
    x?: string;
  };
  walletBalance: number; // total across all three fund states
  walletBreakdown?: WalletBreakdown;
  flags?: string[];
  suspended?: boolean;
}

// Admin-only view of a user — everything in User, plus registration/compliance detail
// (join date, age confirmation, signup method, NIN check detail, security counters)
// that only GET /api/admin/users returns.
export interface AdminUser extends User {
  createdAt: string;
  ageConfirmedAt?: string;
  signedUpWithGoogle: boolean;
  ninVerification?: {
    status: "pending" | "passed" | "failed";
    matchedName?: string;
    provider?: string;
    checkedAt?: string;
  };
  failedLoginAttempts?: number;
  lockedUntil?: string;
  deletedAt?: string;
}

export interface InspectionSlot {
  id: string;
  label: string; // e.g. "Wed, 10:00 AM"
  taken: boolean;
  datetime: string | null;
  // Nobody booked it, but its time has already passed — neither selectable nor a
  // real option, distinct from "taken" (someone else booked it).
  expired: boolean;
}

export interface Listing {
  id: string;
  title: string;
  description?: string;
  isOwner: boolean;
  // True once this renter has actually applied/scheduled a viewing on this specific
  // listing — separate from hasViewingAccess (funded wallet), which only unlocks
  // the address, map, and ability to apply. See utils/dto.ts on the backend.
  hasContactAccess: boolean;
  isWatchlisted: boolean;
  // Present once you've booked an inspection slot on this listing — the chat thread
  // key (see /inspection/[applicationId]/chat). Undefined otherwise.
  myApplicationId?: string;
  posterRating?: number | null;
  posterRatingCount?: number;
  location: string;
  gps?: { lat: number; lng: number; accuracyMeters: number };
  areaTag: string;
  state?: string;
  bedrooms: BedroomType;
  price: number; // annual rent, naira
  agencyFee?: number;
  expired?: boolean;
  videoIds?: string[];
  editsLeft?: number; // owner only
  serviceFeePercent: number; // B1: the fee is this % of `price` — verifiable by anyone
  serviceFee: number;
  // Per-listing split of serviceFee into the upfront Viewing Deposit and the
  // on-acceptance Balance Payment (viewingDeposit + balancePayment === serviceFee).
  // Configurable per listing rather than a hardcoded platform-wide figure —
  // see backend build doc §3.
  viewingDeposit: number;
  balancePayment: number;
  savings?: number; // only meaningful if the occupant provided an agencyFee comparison
  postedDaysAgo: number;
  durationLabel: string; // video duration e.g. "0:41"; "0:00" when there is no video
  hasVideo?: boolean; // whether there's actually a video tour (don't infer it from durationLabel)
  approxLocation?: { lat: number; lng: number }; // area-level (~1km) position for the map view
  thumbnailGradient: string; // tailwind gradient classes, used as fallback when photoUrls is empty
  photoUrls: string[];
  verified: boolean;
  poster: {
    userId: string;
    name: string;
    avatarUrl?: string;
    ninVerified: boolean;
    emailVerified?: boolean;
    phoneVerified?: boolean;
    role: "Current occupant";
    movingOutLabel: string;
    // Only ever sent to a Renter who has paid the Viewing Deposit on this
    // specific listing (backend build doc §9) — the API layer is
    // responsible for withholding these pre-payment, not the UI.
    phone: string;
    whatsapp: string;
    email: string;
    instagram: string;
    facebook: string;
    x: string;
  };
  tags: string[];
  occupied: boolean;
  availableFromLabel: string;
  distanceLabel: string;
  applicantsCount: number;
  responseTimeLabel: string;
  inspectionSlots: InspectionSlot[];
  // pending: submitted, awaiting admin review (backend's "pending_review")
  // flagged: held for manual attention during/after review
  // live: publicly visible, accepting applications
  // leased: an application was accepted; listing is no longer available
  // rejected: failed admin review
  // suspended: was live, then pulled — e.g. move-out date lapsed unconfirmed
  status: "pending_review" | "flagged" | "live" | "leased" | "rejected" | "suspended";
  // Flat, non-refundable fee charged to activate a listing (backend build
  // doc §3) — separate from serviceFee entirely, never enters escrow.
  commitmentFeePaid?: boolean;
  ninVerification?: {
    status: "pending" | "passed" | "failed";
    matchedName?: string;
  };
  tenancyAgreementUrl?: string;
}

export type ApplicationStatus =
  | "awaiting_inspection"
  | "proceeding" // renter wants the house, balance payment still outstanding
  | "accepted" // balance payment complete, this application won the listing
  | "passed_valid_fault"
  | "passed_no_fault"
  | "lost_queue_refunded" // listing was leased to a different applicant
  | "forfeited"; // admin-actioned anti-circumvention penalty

export interface Application {
  id: string;
  listingId: string;
  renterId: string;
  slotLabel: string;
  status: ApplicationStatus;
  depositAmount: number;
}

export type DisputeStatus = "open" | "approved" | "denied" | "more_evidence_requested";

export interface Dispute {
  id: string;
  claimNumber: string;
  renterName: string;
  listingTitle: string;
  reason: string;
  submittedHoursAgo: number;
  depositAmount: number;
  evidenceCount: number;
  status: DisputeStatus;
  slaBreached: boolean;
}

export interface Complaint {
  id: string;
  type: string;
  filedBy: string;
  slotLabel: string;
  note: string;
}

export interface Transaction {
  id: string;
  userName: string;
  type: string;
  listingTitle: string;
  amount: number; // negative = debit, positive = credit
  state: TransactionState;
  dateLabel: string;
}

export interface LifecycleAlert {
  id: string;
  listingId: string;
  listingTitle: string;
  originalMoveOutLabel: string;
  todayLabel: string;
  status: "on_track" | "check_in_due" | "date_passed_unconfirmed";
  actionLabel: string;
}

export interface AdminSupportMessage {
  from: "user" | "admin";
  body: string;
  at: string;
  /** Staff member who wrote it (staff messages only). */
  byName?: string;
  /** Staff-only note: never shown to the customer. */
  internal?: boolean;
}

export interface SupportEscalation {
  to: "admin" | "technical";
  note: string;
  byName: string;
  at: string;
  status: "open" | "resolved";
  resolvedByName?: string;
  resolvedAt?: string;
  resolutionNote?: string;
}

export interface SupportThread {
  id: string;
  ticketNumber: number;
  name: string;
  email: string;
  phone: string;
  requesterRole: string;
  category: SupportCategory;
  relatedListingId?: string;
  relatedListingTitle?: string;
  status: "open" | "closed";
  /** "contact_form" = a visitor without an account (or not signed in) used the contact page. */
  source: "account" | "contact_form";
  /** For visitor tickets: an account with the same email, if one exists. */
  matchedAccount?: { id: string; name: string };
  assignedToId?: string;
  assignedToName?: string;
  assignedAt?: string;
  escalation?: SupportEscalation;
  /** False when another CS member is handling it: read only. */
  canAct: boolean;
  createdAt: string;
  updatedAt: string;
  messages: AdminSupportMessage[];
}

export interface AuthResponse {
  token: string;
  user: User;
}

// Returned by /api/auth/register and /api/auth/login instead of AuthResponse when
// the account's phone hasn't been verified yet — no token is issued until
// /api/auth/verify-phone succeeds.
export interface OtpRequiredResponse {
  otpRequired: true;
  userId: string;
  phone: string;
  /** Lets the code screen offer "Skip for now" (POST /api/auth/skip-phone). */
  phoneTicket?: string;
  /** The text couldn't be sent (SMS provider problem); resend or skip. */
  sendFailed?: boolean;
}

export interface RegisterInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  role?: "renter" | "occupant"; // optional — one account type; no longer chosen at signup
  confirmedAge18: true;
  referralCode?: string; // from a friend's share link, /register?ref=CODE
}

// GET /api/admin/listings/:id returns the base Listing DTO plus this extra
// verification/call-log detail (see backend routes/admin/listings.ts).
export interface AdminListingDetail extends Listing {
  verification: {
    ninMatch: boolean;
    ninMatchedName?: string;
    tenancyNameMatch: boolean;
    tenancyDocumentUrl?: string;
    photoUrls: string[];
    videoStreamId?: string;
    videoUrl?: string;
    gpsAccuracy?: number;
    landlordConfirmed: boolean;
    posterPhoneVerified?: boolean; // batch 16
    pinLive?: boolean; // batch 25, with the two below
    mediaItems?: {
      kind: "photo" | "video";
      url?: string;
      videoId?: string;
      source: "live" | "uploaded";
      distanceMeters?: number;
      accuracyMeters?: number;
      capturedAt?: string;
      flags: string[];
    }[];
    locationFlags?: string[];
  };
  takedownReason?: string;
  callLog: {
    id: string;
    note: string;
    outcome: "no_answer" | "confirmed" | "denied" | "callback_requested" | "other";
    loggedAt: string;
  }[];
}

export type CallLogOutcome = "no_answer" | "confirmed" | "denied" | "callback_requested" | "other";

export type WithdrawalStatus = "pending" | "approved" | "rejected" | "paid";

export interface WithdrawalRequest {
  id: string;
  reason?: "withdrawal" | "account_closure";
  userName: string;
  amount: number;
  bankAccount: { bankCode: string; accountNumber: string; accountName: string };
  status: WithdrawalStatus;
  dateLabel: string;
  reviewedByName?: string;
  reviewedAt?: string;
  rejectionReason?: string;
}

export type OccupantPayoutStatus = "held" | "payable" | "paid";

export interface OccupantPayout {
  id: string;
  occupantName: string;
  listingTitle: string;
  amount: number;
  landlordIntroConfirmed: boolean;
  handoverSupportConfirmed: boolean;
  status: OccupantPayoutStatus;
  // Sent by GET /api/admin/payments/occupant-payouts; used for the override button.
  appealStatus?: "none" | "pending" | "resolved";
  appealNote?: string;
}

export interface BankAccount {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
}
