import { requireVerifiedPhone } from "../utils/requirePhone.js";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { Types } from "mongoose";
import { ListingModel } from "../models/Listing.js";
import { ApplicationModel } from "../models/Application.js";
import { WatchlistModel } from "../models/Watchlist.js";
import { ListingReportModel } from "../models/Misc.js";
import { UserModel, hasViewingDeposit } from "../models/User.js";
import { toListingDTO } from "../utils/dto.js";
import { createApplication, bookInspectionSlot, payApplicationBalance } from "../services/applicationService.js";
import { notFound, badRequest } from "../utils/errors.js";
import { blockedCounterpartyIds, isBlockedEitherWay, getUserRating } from "./users.js";
import { InsufficientFundsError } from "../services/walletService.js";
import { env } from "../config/env.js";
import { literalContains } from "../utils/sanitize.js";
import { notifyAdminsOfReport } from "../services/notificationService.js";

async function applicantsCountMap(listingIds: string[]) {
  // aggregate() does not cast like find() does: matching ObjectId-typed listingId
  // against plain strings never matched, so every browse card showed 0 applicants.
  const rows = await ApplicationModel.aggregate([
    { $match: { listingId: { $in: listingIds.map((id) => new Types.ObjectId(id)) } } },
    { $group: { _id: "$listingId", count: { $sum: 1 } } },
  ]);
  const map = new Map<string, number>();
  for (const r of rows) map.set(r._id.toString(), r.count);
  return map;
}

const searchQuerySchema = z.object({
  q: z.string().max(80).optional(),
  area: z.string().max(80).optional(),
  state: z.string().max(60).optional(),
  bedrooms: z.string().max(120).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  verifiedOnly: z.enum(["true", "false"]).optional(),
  hasVideo: z.enum(["true", "false"]).optional(),
  sort: z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(20),
});
export type ListingSearchQuery = z.infer<typeof searchQuerySchema>;

/**
 * Shared by search, map and saved-search matching (services/savedSearchService.ts),
 * so "what matches these filters" has one definition.
 * Text search covers title, description, areaTag and state; never `location` (the
 * street address), which is hidden until a renter has viewing access. Matching on it
 * would let anyone confirm a listing sits on a given street.
 */
export async function buildSearchFilter(q: Partial<ListingSearchQuery>, requester?: any) {
  const filter: Record<string, unknown> = { status: "live", moveOutDate: { $gte: new Date() } };
  if (requester) {
    const hidden = await blockedCounterpartyIds(requester._id.toString());
    if (hidden.length > 0) filter.occupantId = { $nin: hidden };
  }
  if (q.q?.trim()) {
    const rx = literalContains(q.q);
    filter.$or = [{ title: rx }, { areaTag: rx }, { state: rx }, { description: rx }];
  }
  if (q.area) filter.areaTag = literalContains(q.area);
  if (q.state) filter.state = q.state;
  if (q.bedrooms) {
    const values = q.bedrooms.split(",").map((v) => v.trim()).filter(Boolean);
    if (values.length > 0) filter.bedrooms = { $in: values };
  }
  if (q.minPrice != null || q.maxPrice != null) {
    const price: Record<string, number> = {};
    if (q.minPrice != null) price.$gte = q.minPrice;
    if (q.maxPrice != null) price.$lte = q.maxPrice;
    filter.price = price;
  }
  if (q.verifiedOnly === "true") filter["poster.ninVerified"] = true;
  if (q.hasVideo === "true") filter["video.url"] = { $exists: true, $ne: "" };
  return filter;
}

export default async function listingsRoutes(app: FastifyInstance) {
  // GET /api/listings?area=&state=&bedrooms=&maxPrice=&verifiedOnly=
  // bedrooms accepts one value or a comma-separated list (e.g. "2_bed,3_bed").
  app.get("/api/listings", { preHandler: app.tryAuthenticate }, async (req) => {
    const q = z
      .object({
        area: z.string().optional(),
        state: z.string().optional(),
        bedrooms: z.string().optional(),
        maxPrice: z.coerce.number().optional(),
        verifiedOnly: z.coerce.boolean().optional(),
      })
      .parse(req.query);

    const filter: Record<string, unknown> = { status: "live", moveOutDate: { $gte: new Date() } };
    const requester = (req as any).currentUser;
    if (requester) {
      const hidden = await blockedCounterpartyIds(requester._id.toString());
      if (hidden.length > 0) filter.occupantId = { $nin: hidden };
    }
    if (q.area) filter.areaTag = literalContains(q.area);
    if (q.state) filter.state = q.state;
    if (q.bedrooms) {
      const values = q.bedrooms.split(",").map((v) => v.trim()).filter(Boolean);
      if (values.length > 0) filter.bedrooms = { $in: values };
    }
    if (q.maxPrice) filter.price = { $lte: q.maxPrice };
    // Verified badge (poster.ninVerified) is an optional post-publish signal, not a
    // publish requirement — see models/Listing.ts's isVerificationComplete.
    if (q.verifiedOnly) filter["poster.ninVerified"] = true;

    // Unbounded before: every visit downloaded every listing. Kept for old clients
    // (the new frontend uses /api/listings/search), capped so it can't grow forever.
    const listings = await ListingModel.find(filter).sort({ createdAt: -1 }).limit(200);
    const counts = await applicantsCountMap(listings.map((l) => l._id.toString()));
    const user = (req as any).currentUser;
    const isRegistered = Boolean(user);
    const hasViewingAccess = user ? hasViewingDeposit(user.wallet, env.viewingDepositAmount) : false;
    const watchlistedIds = user
      ? new Set(
          (await WatchlistModel.find({ userId: user._id }, { listingId: 1 })).map((w) =>
            w.listingId.toString()
          )
        )
      : new Set<string>();
    // Browse list never reveals poster contact/exact address/slots — that's tier 3,
    // gated per-listing-detail below regardless of what's passed here too.
    return listings.map((l) =>
      toListingDTO(l, {
        applicantsCount: counts.get(l._id.toString()) ?? 0,
        isRegistered,
        hasViewingAccess,
        isOwner: user ? l.occupantId.toString() === user._id.toString() : false,
        isWatchlisted: watchlistedIds.has(l._id.toString()),
      })
    );
  });

  // GET /api/listings/search — paginated, filtered, sorted server-side.
  // Replaces the home page's old pattern of downloading every listing and filtering
  // in the browser. Response: { items, page, limit, total, hasMore }.
  app.get("/api/listings/search", { preHandler: app.tryAuthenticate }, async (req) => {
    const q = searchQuerySchema.parse(req.query);
    const requester = (req as any).currentUser;
    const filter = await buildSearchFilter(q, requester);

    const sort: Record<string, 1 | -1> =
      q.sort === "price_asc" ? { price: 1, _id: 1 } : q.sort === "price_desc" ? { price: -1, _id: -1 } : { createdAt: -1, _id: -1 };
    const skip = (q.page - 1) * q.limit;
    const [listings, total] = await Promise.all([
      ListingModel.find(filter).sort(sort).skip(skip).limit(q.limit),
      ListingModel.countDocuments(filter),
    ]);

    const counts = await applicantsCountMap(listings.map((l) => l._id.toString()));
    const isRegistered = Boolean(requester);
    const hasViewingAccess = requester ? hasViewingDeposit(requester.wallet, env.viewingDepositAmount) : false;
    const watchlistedIds = requester
      ? new Set(
          (await WatchlistModel.find({ userId: requester._id, listingId: { $in: listings.map((l) => l._id) } }, { listingId: 1 })).map(
            (w) => w.listingId.toString()
          )
        )
      : new Set<string>();

    return {
      items: listings.map((l) =>
        toListingDTO(l, {
          applicantsCount: counts.get(l._id.toString()) ?? 0,
          isRegistered,
          hasViewingAccess,
          isOwner: requester ? l.occupantId.toString() === requester._id.toString() : false,
          isWatchlisted: watchlistedIds.has(l._id.toString()),
        })
      ),
      page: q.page,
      limit: q.limit,
      total,
      hasMore: skip + listings.length < total,
    };
  });

  // GET /api/listings/map — lightweight pins for the map view, same filters as search.
  // Area-level coordinates only (see approxLocation in utils/dto.ts); listings with no
  // GPS fix are left off the map rather than guessed.
  app.get("/api/listings/map", { preHandler: app.tryAuthenticate }, async (req) => {
    const q = searchQuerySchema.parse(req.query);
    const filter = await buildSearchFilter(q, (req as any).currentUser);
    filter["gps.lat"] = { $exists: true };
    const rows = await ListingModel.find(filter, {
      title: 1, price: 1, bedrooms: 1, areaTag: 1, gps: 1, photoUrls: { $slice: 1 },
    })
      .sort({ createdAt: -1 })
      .limit(500);
    return {
      pins: rows.map((l) => ({
        id: l._id.toString(),
        title: l.title,
        price: l.price,
        bedrooms: l.bedrooms,
        areaTag: l.areaTag,
        photoUrl: l.photoUrls?.[0],
        lat: Math.round(l.gps!.lat * 100) / 100,
        lng: Math.round(l.gps!.lng * 100) / 100,
      })),
    };
  });

  // GET /api/listings/:id — public. Visibility tiers by whether the visitor has
  // funded at least env.viewingDepositAmount into their wallet (a reusable,
  // platform-wide "viewing access" credit — not a per-listing payment): logged-out
  // or unpaid visitors get the basic listing info (photos, price, description, rough
  // area, available-from date) with no precise location, no inspection slots, and no
  // contact info. Paid renters get everything, including contact details, before
  // they've even applied to this specific listing.
  app.get("/api/listings/:id", { preHandler: app.tryAuthenticate }, async (req) => {
    const { id } = req.params as { id: string };
    const listing = await ListingModel.findById(id);
    if (!listing) throw notFound("Listing not found");
    const user = (req as any).currentUser;
    const isRegistered = Boolean(user);
    const isOwner = user ? listing.occupantId.toString() === user._id.toString() : false;
    // A listing no admin has approved is visible only to its poster, staff, and
    // anyone who already applied to it (e.g. while it was flagged for a second look).
    const unapproved = ["draft", "pending_review", "flagged", "rejected"].includes(listing.status);
    const isStaff = user?.role === "admin" || user?.role === "cs";
    if (unapproved && !isOwner && !isStaff) {
      const applied = user && (await ApplicationModel.exists({ listingId: id, renterId: user._id }));
      if (!applied) throw notFound("Listing not found");
    }
    // Contact details unlock only once this customer has actually SCHEDULED an
    // inspection on this listing (an application with a booked slot) — applying alone
    // isn't enough, so nobody can pull contacts and skip the platform.
    //
    // Chat is deliberately looser: it's keyed off ANY application on this listing
    // (anyApplication, no slotId requirement), so a customer can message the poster
    // — e.g. to ask about availability or the listing itself — before a slot is even
    // booked, rather than chat arriving at the same moment as full contact details
    // and being redundant with them.
    const anyApplication = user ? await ApplicationModel.findOne({ listingId: id, renterId: user._id }) : null;
    const hasApplied = Boolean(anyApplication?.slotId);
    // A deposit already held for open applications still counts (hasViewingDeposit),
    // so applying to one listing no longer locks every other listing. An application
    // on this listing keeps it open even after the deposit is spent or released.
    const hasViewingAccess = user
      ? hasViewingDeposit(user.wallet, env.viewingDepositAmount) || Boolean(anyApplication)
      : false;
    const isWatchlisted = user
      ? Boolean(await WatchlistModel.exists({ listingId: id, userId: user._id }))
      : false;

    const count = await ApplicationModel.countDocuments({ listingId: id });
    const occupant = await UserModel.findById(listing.occupantId);
    const rating = await getUserRating(listing.occupantId.toString());
    return {
      ...toListingDTO(listing, {
      applicantsCount: count,
      isRegistered,
      hasViewingAccess,
      isOwner,
      hasApplied,
      isWatchlisted,
      occupant: occupant
        ? {
            name: occupant.name,
            phone: occupant.phone,
            email: occupant.email,
            ninVerified: occupant.ninVerification?.status === "passed",
            emailVerified: Boolean(occupant.emailVerified),
            phoneVerified: Boolean(occupant.phoneVerified),
            avatarUrl: occupant.avatarUrl,
            socialLinks: occupant.socialLinks,
          }
        : undefined,
      }),
      // Chat thread key (see routes/messages.ts) — present as soon as an application
      // exists, independent of hasApplied/hasContactAccess above which stay slot-gated.
      myApplicationId: anyApplication?._id.toString(),
      posterRating: rating.average,
      posterRatingCount: rating.count,
    };
  });

  // POST /api/listings/:id/apply { slotId }
  app.post("/api/listings/:id/apply", { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { slotId } = z.object({ slotId: z.string().optional() }).parse(req.body ?? {});
    const user = (req as any).currentUser;
    requireVerifiedPhone(user);
    // One account type for everyone: any customer account can post AND apply. Only
    // staff accounts are excluded, and nobody can apply to their own listing.
    if (user.role === "admin" || user.role === "cs") throw badRequest("Staff accounts can't apply to listings");
    const listing = await ListingModel.findById(id);
    if (!listing) throw notFound("Listing not found");
    if (listing.occupantId.toString() === user._id.toString()) {
      throw badRequest("You can't apply to your own listing");
    }
    if (await isBlockedEitherWay(user._id.toString(), listing.occupantId.toString())) {
      throw badRequest("You can't apply to this listing");
    }

    const application = await createApplication(id, user._id.toString()).catch((err) => {
      if (err instanceof InsufficientFundsError) {
        throw badRequest("Your wallet balance is too low for this Viewing Deposit — top up and try again");
      }
      throw err;
    });
    let slotBooked = true;
    let slotMessage: string | undefined;
    if (slotId) {
      try {
        await bookInspectionSlot(id, slotId, user._id.toString());
      } catch (err) {
        // Don't let a slot-booking race undo the application/deposit that already
        // succeeded — surface it separately so the renter can just pick another slot.
        slotBooked = false;
        slotMessage = err instanceof Error ? err.message : "That slot was just taken";
      }
    }
    reply.send({ success: true, applicationId: application._id.toString(), slotBooked, slotMessage });
  });

  // POST /api/listings/:id/pay-deposit — Viewing Deposit is funded from wallet at
  // application time (doc §6/§7); this marks the application paid, which is what
  // gates the poster contact fields on subsequent GET /api/listings/:id calls (doc §9).
  app.post("/api/listings/:id/pay-deposit", { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = (req as any).currentUser;
    if (user.role === "admin" || user.role === "cs") throw badRequest("Staff accounts can't pay a viewing deposit");
    const application = await ApplicationModel.findOneAndUpdate(
      { listingId: id, renterId: user._id, paidAt: null },
      { $set: { paidAt: new Date() } },
      { new: true }
    );
    if (!application) throw notFound("No unpaid application found for this listing");
    reply.send({ success: true });
  });

  // POST /api/listings/:id/pay-balance { applicationId, amount } — first half of the
  // two-step acceptance flow; the client calls /api/applications/:id/accept next.
  app.post("/api/listings/:id/pay-balance", { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { applicationId } = z.object({ applicationId: z.string() }).parse(req.body);
    const user = (req as any).currentUser;
    requireVerifiedPhone(user);
    if (user.role === "admin" || user.role === "cs") throw badRequest("Staff accounts can't pay a balance");
    await payApplicationBalance(id, applicationId, user._id.toString()).catch((err) => {
      if (err instanceof InsufficientFundsError) {
        throw badRequest("Your wallet balance is too low for this Balance Payment — top up and try again");
      }
      throw err;
    });
    reply.send({ success: true });
  });

  // POST /api/listings/:id/report { reason }
  app.post("/api/listings/:id/report", { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { reason } = z.object({ reason: z.string().trim().min(3).max(500) }).parse(req.body);
    const user = (req as any).currentUser;
    // Batch 16: the listing must exist, and one open report per person per listing
    // (a repeat updates the reason instead of piling up duplicates).
    if (!Types.ObjectId.isValid(id) || !(await ListingModel.exists({ _id: id }))) throw notFound("Listing not found");
    const existing = await ListingReportModel.findOneAndUpdate(
      { listingId: id, reportedById: user._id, status: "open" },
      { $set: { reason } }
    );
    if (!existing) {
      await ListingReportModel.create({ listingId: id, reportedById: user._id, reason });
      const listing = await ListingModel.findById(id, { title: 1 }).lean();
      void notifyAdminsOfReport(`Listing reported: ${listing?.title ?? "a listing"}`, reason);
    }
    reply.send({ success: true });
  });

  // POST /api/listings/:id/slots/:slotId/book — atomic, first writer wins (doc §6).
  app.post(
    "/api/listings/:id/slots/:slotId/book",
    { preHandler: app.authenticate },
    async (req, reply) => {
      const { id, slotId } = req.params as { id: string; slotId: string };
      const user = (req as any).currentUser;
      requireVerifiedPhone(user);
      if (user.role === "admin" || user.role === "cs") throw badRequest("Staff accounts can't book an inspection slot");
      const slot = await bookInspectionSlot(id, slotId, user._id.toString());
      reply.send({ success: true, slot: { id: slot._id.toString(), label: slot.label, taken: true } });
    }
  );
}
