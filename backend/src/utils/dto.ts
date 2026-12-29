import { editsLeft } from "./editLimit.js";
import { IListing } from "../models/Listing.js";
import { IUser, walletBreakdownDTO, totalWalletBalance } from "../models/User.js";
import { IApplication } from "../models/Application.js";
import { IDispute } from "../models/Dispute.js";
import { IComplaint } from "../models/Complaint.js";
import { IWalletTransaction } from "../models/WalletTransaction.js";

// Flat, brand-tinted placeholder for a listing with no photo yet. Field/function names
// kept as "gradient" to avoid a wider rename across every frontend call site — it's
// just a single Tailwind class now, no actual gradient (brand rule: no gradients).
const THUMBNAIL_PLACEHOLDER_CLASS = "bg-primary/10";
function gradientFor(_id: string) {
  return THUMBNAIL_PLACEHOLDER_CLASS;
}

function daysAgo(date: Date) {
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / 86400000));
}

/**
 * Poster contact (phone/whatsapp/email/socials) is embedded directly on the Listing
 * object per the v2 frontend contract, gated by whether THIS renter has actually
 * applied/scheduled an inspection on THIS listing (doc §9) — not merely by having a
 * funded wallet. A funded wallet (hasViewingAccess) unlocks the exact address, the
 * map, and the ability to pick a slot and apply — contact info is the tier after
 * that, once they've committed to a specific listing, not before.
 */
export function toListingDTO(
  listing: IListing,
  opts: {
    applicantsCount?: number;
    isRegistered?: boolean; // logged in, any role
    hasViewingAccess?: boolean; // logged in AND holds >= env.viewingDepositAmount
    hasApplied?: boolean; // this customer has SCHEDULED an inspection (booked slot) on this listing
    isOwner?: boolean; // the current viewer is the occupant who posted this listing
    isWatchlisted?: boolean;
    occupant?: {
      name: string;
      phone: string;
      email: string;
      ninVerified: boolean;
      emailVerified?: boolean;
      phoneVerified?: boolean;
      avatarUrl?: string;
      socialLinks?: { whatsapp?: string; instagram?: string; facebook?: string; x?: string };
    };
  } = {}
) {
  // Tier 2 (registered): poster identity, verification, and demand signals — builds
  // trust and gives a real reason to register, but nothing that lets anyone bypass
  // the platform.
  // Tier 3 (paid): exact address, map, and inspection scheduling unlock once the
  // viewing deposit is funded.
  // Tier 4 (scheduled): contact info unlocks only once they've booked an inspection
  // slot on this specific listing — not just because they applied or have funds.
  const isRegistered = Boolean(opts.isRegistered);
  const isOwner = Boolean(opts.isOwner);
  // The owner sees their own listing exactly as a renter with full paid access would
  // — there's no reason to hide your own address/contact/inspection slots from you.
  const hasViewingAccess = Boolean(opts.hasViewingAccess) || isOwner;
  const hasContactAccess = Boolean(opts.hasApplied) || isOwner;
  return {
    id: listing._id.toString(),
    title: listing.title,
    // The poster's own words about the place. Collected at posting time but never
    // sent to the app, so renters couldn't read it.
    description: listing.description ?? "",
    isOwner,
    // Precise street-level address withheld until the renter has viewing access —
    // areaTag (general neighborhood) is always shown, to everyone.
    location: hasViewingAccess ? listing.location : "",
    // The pin only: capture times and the per-photo location records are staff-only.
    gps:
      hasViewingAccess && listing.gps
        ? { lat: listing.gps.lat, lng: listing.gps.lng, accuracyMeters: listing.gps.accuracyMeters }
        : undefined,
    areaTag: listing.areaTag,
    state: listing.state,
    bedrooms: listing.bedrooms,
    price: listing.price,
    agencyFee: listing.agencyFee,
    serviceFeePercent: listing.serviceFeePercent,
    serviceFee: listing.serviceFee,
    viewingDeposit: listing.viewingDeposit,
    balancePayment: listing.balancePayment,
    savings: listing.savings,
    postedDaysAgo: daysAgo(listing.createdAt),
    durationLabel: listing.video?.durationLabel ?? "0:00",
    thumbnailGradient: gradientFor(listing._id.toString()),
    photoUrls: listing.photoUrls ?? [],
    // The card used to draw a play button and "0:00" on every listing because
    // durationLabel falls back to "0:00" when there is no video. This says whether
    // there actually is one.
    hasVideo: Boolean(listing.video?.url),
    videoIds: [listing.video?.streamId, listing.uploadedVideo?.streamId].filter(Boolean),
    // Area-level position for the map view, to everyone. Rounded to 2 decimal places
    // (roughly 1.1 km), so it shows the neighbourhood without revealing the house;
    // the exact gps above stays behind viewing access as before.
    approxLocation: listing.gps
      ? { lat: Math.round(listing.gps.lat * 100) / 100, lng: Math.round(listing.gps.lng * 100) / 100 }
      : undefined,
    // "Verified" now means the poster's NIN check has passed — an optional
    // post-publish upgrade, not a publish requirement. Kept consistent with
    // poster.ninVerified below rather than a separately-computed signal.
    verified: Boolean(listing.poster.ninVerified),
    hasContactAccess,
    isWatchlisted: Boolean(opts.isWatchlisted),
    poster: {
      // The poster's own account ID, for report/block — safe to expose even to
      // anonymous visitors (it's just an opaque ID, not contact info).
      userId: listing.occupantId.toString(),
      // Withheld from anonymous visitors — empty strings rather than omitting the
      // keys, since the frontend type declares them as required.
      name: isRegistered ? listing.poster.name : "",
      avatarUrl: isRegistered ? opts.occupant?.avatarUrl : undefined,
      ninVerified: isRegistered ? listing.poster.ninVerified : false,
      // "Verified" once the poster's email is confirmed; "NIN verified" after KYC.
      emailVerified: isRegistered ? Boolean(opts.occupant?.emailVerified) : false,
      phoneVerified: isRegistered ? Boolean(opts.occupant?.phoneVerified) : false,
      role: "Current occupant" as const,
      movingOutLabel: isRegistered ? listing.poster.movingOutLabel : "",
      // Contact stays locked behind having actually applied/scheduled on THIS
      // listing — see hasContactAccess above — not just registration or a funded
      // wallet. This is the "don't check the house unless you're ready to forfeit
      // the funds" moment: you only get contact details once you've committed.
      phone: hasContactAccess ? opts.occupant?.phone ?? "" : "",
      whatsapp: hasContactAccess ? opts.occupant?.socialLinks?.whatsapp || opts.occupant?.phone || "" : "",
      email: hasContactAccess ? opts.occupant?.email ?? "" : "",
      instagram: hasContactAccess ? opts.occupant?.socialLinks?.instagram ?? "" : "",
      facebook: hasContactAccess ? opts.occupant?.socialLinks?.facebook ?? "" : "",
      x: hasContactAccess ? opts.occupant?.socialLinks?.x ?? "" : "",
    },
    tags: listing.tags,
    occupied: listing.occupied,
    availableFromLabel: listing.moveOutDate < new Date() ? "Expired" : listing.availableFromLabel,
    expired: listing.moveOutDate < new Date(),
    editsLeft: isOwner ? editsLeft(listing.editCount) : undefined,
    distanceLabel: isRegistered ? "-" : "",
    applicantsCount: isRegistered ? opts.applicantsCount ?? 0 : 0,
    responseTimeLabel: isRegistered ? "~3 hrs" : "",
    // Inspection slots are only revealed once the renter has viewing access — before
    // that, all a visitor sees is a locked "pay to unlock scheduling" prompt.
    inspectionSlots: hasViewingAccess
      ? listing.inspectionSlots.map((s) => ({
          id: s._id.toString(),
          label: s.label,
          taken: s.status === "booked",
          // datetime is optional on the schema but always set in practice (every slot
          // is created via setInspectionSlots with one) — the fallback just avoids a
          // crash if an old/malformed doc somehow lacks it.
          datetime: s.datetime?.toISOString() ?? null,
          // An open slot whose time has already passed is neither bookable nor a
          // real option any more — without this the frontend has no way to tell
          // "nobody booked this, but it's also history now" from "still bookable."
          expired: Boolean(s.status !== "booked" && s.datetime && s.datetime.getTime() < Date.now()),
        }))
      : [],
    // Internal "draft" status is never returned — routes only ever fetch/list
    // listings at pending_review or later, so this cast is safe.
    status: listing.status as Exclude<IListing["status"], "draft">,
    commitmentFeePaid: listing.commitmentFeePaid,
    ninVerification: opts.occupant
      ? { status: opts.occupant.ninVerified ? ("passed" as const) : ("pending" as const) }
      : undefined,
    // Owner only. This used to go out in every listing-detail response, including to
    // logged-out visitors, handing anyone the URL of the poster's actual tenancy
    // contract. Staff get it from routes/admin/listings.ts, which builds its own
    // payload, so nothing in the admin panel depends on this field.
    tenancyAgreementUrl: isOwner ? listing.tenancyAgreement?.url : undefined,
  };
}

export function toUserDTO(user: IUser) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    phoneVerified: user.phoneVerified,
    bankAccount: user.bankAccount ?? undefined,
    emailVerified: user.emailVerified,
    ninVerified: user.ninVerified,
    avatarColor: user.avatarColor,
    avatarUrl: user.avatarUrl,
    socialLinks: user.socialLinks ?? {},
    walletBalance: totalWalletBalance(user.wallet),
    walletBreakdown: walletBreakdownDTO(user.wallet),
    flags: user.flags,
    suspended: user.suspended,
  };
}

// Admin-only: everything toUserDTO exposes to the user themselves, plus the extra
// registration/compliance detail admins need (join date, age confirmation, signup
// method, NIN check detail, security counters) that would be noise or a privacy
// overreach on the regular user-facing DTO.
export function toAdminUserDTO(user: IUser) {
  return {
    ...toUserDTO(user),
    createdAt: user.createdAt,
    ageConfirmedAt: user.ageConfirmedAt,
    signedUpWithGoogle: Boolean(user.googleId),
    ninVerification: user.ninVerification
      ? {
          status: user.ninVerification.status,
          matchedName: user.ninVerification.matchedName,
          provider: user.ninVerification.provider,
          checkedAt: user.ninVerification.checkedAt,
        }
      : undefined,
    failedLoginAttempts: user.failedLoginAttempts,
    lockedUntil: user.lockedUntil,
    deletedAt: user.deletedAt,
  };
}

export function toApplicationDTO(app: IApplication) {
  return {
    id: app._id.toString(),
    listingId: app.listingId.toString(),
    renterId: app.renterId.toString(),
    slotLabel: app.slotLabel ?? "",
    status: app.status,
    depositAmount: app.depositAmount,
  };
}

export function toDisputeDTO(d: IDispute) {
  return {
    id: d._id.toString(),
    claimNumber: d.claimNumber,
    renterName: d.renterName,
    listingTitle: d.listingTitle,
    reason: d.reason,
    submittedHoursAgo: Math.floor((Date.now() - d.submittedAt.getTime()) / 3600000),
    depositAmount: d.depositAmount,
    evidenceCount: d.evidenceUrls.length,
    status: d.status,
    slaBreached: d.status === "open" && d.slaDeadline.getTime() < Date.now(),
  };
}

export function toComplaintDTO(c: IComplaint) {
  return {
    id: c._id.toString(),
    type: c.type,
    filedBy: c.filedByName,
    slotLabel: c.slotLabel ?? "",
    note: c.note,
  };
}

export function toTransactionDTO(t: IWalletTransaction) {
  return {
    id: t._id.toString(),
    userName: t.userName,
    type: t.type,
    listingTitle: t.listingTitle ?? "",
    amount: t.amount,
    state: t.state,
    dateLabel: t.createdAt.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
  };
}
