import type { FastifyInstance } from "fastify";
import { notify } from "../../services/notificationService.js";
import { z } from "zod";
import { ListingModel } from "../../models/Listing.js";
import { UserModel } from "../../models/User.js";
import { ApplicationModel } from "../../models/Application.js";
import { toListingDTO } from "../../utils/dto.js";
import { badRequest, notFound } from "../../utils/errors.js";
import { env } from "../../config/env.js";
import { sendEmail, listingApprovedEmail, listingRejectedEmail } from "../../services/email.js";
import { alertSavedSearchMatches } from "../../services/savedSearchService.js";
import { takeDownListing } from "../../services/adminActions.js";
import { listingMediaSet } from "../../services/listingService.js";
import { isLivePin, listingFlags, reviewItems } from "../../utils/liveMedia.js";
import { literalContains } from "../../utils/sanitize.js";

export default async function adminListingsRoutes(app: FastifyInstance) {
  const adminOnly = { preHandler: [app.authenticate, app.requireRole("admin")] };
  // CS handles the poster-verification call and general listing overview; approving
  // or rejecting a listing (a real publishing decision) stays admin-only.
  const adminOrCs = { preHandler: [app.authenticate, app.requireRole("admin", "cs")] };

  // GET /api/admin/listings?tab=pending|flagged|live|rejected|leased|suspended
  //   &state=Lagos  (exact state, e.g. Lagos or Oyo; batch 16, for the city rollout)
  //   &q=text       (title, area or state)
  //   &paged=1&page=&limit=  -> { items, total, page, limit, hasMore }
  // Without paged=1 it returns the plain list older screens expect (newest 500).
  app.get("/api/admin/listings", adminOrCs, async (req) => {
    const q = z
      .object({
        tab: z.enum(["pending", "flagged", "live", "rejected", "leased", "suspended"]),
        state: z.string().max(60).optional(),
        q: z.string().max(80).optional(),
        paged: z.enum(["1"]).optional(),
        page: z.coerce.number().int().min(1).max(10_000).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(30),
      })
      .parse(req.query);
    const statusMap: Record<string, string> = { pending: "pending_review" };
    const filter: Record<string, unknown> = { status: statusMap[q.tab] ?? q.tab };
    if (q.state) filter.state = q.state;
    if (q.q?.trim()) {
      const rx = literalContains(q.q);
      filter.$or = [{ title: rx }, { areaTag: rx }, { state: rx }];
    }
    if (!q.paged) {
      const listings = await ListingModel.find(filter).sort({ createdAt: -1 }).limit(500);
      return listings.map((l) => toListingDTO(l));
    }
    const skip = (q.page - 1) * q.limit;
    const [rows, total] = await Promise.all([
      ListingModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(q.limit),
      ListingModel.countDocuments(filter),
    ]);
    return {
      items: rows.map((l) => ({ ...toListingDTO(l), state: l.state ?? undefined })),
      total,
      page: q.page,
      limit: q.limit,
      hasMore: skip + rows.length < total,
    };
  });

  // GET /api/admin/listings-states — the states that have listings, for the filter.
  app.get("/api/admin/listings-states", adminOrCs, async () => {
    const states = (await ListingModel.distinct("state", { status: { $ne: "draft" } })).filter(Boolean).sort();
    return states;
  });

  // POST /api/admin/listings/:id/take-down { reason } — removes a listing and refunds
  // every renter still waiting on it (refund policy section 2). Admin only.
  app.post("/api/admin/listings/:id/take-down", adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { reason } = z.object({ reason: z.string().trim().min(3).max(500) }).parse(req.body);
    const admin = (req as any).currentUser;
    const result = await takeDownListing({ listingId: id, reason, staff: admin });
    reply.send({ success: true, refunded: result.refunded, failed: result.failed });
  });

  // GET /api/admin/listings/:id — full verification deep-view incl. call log (doc §11.3)
  app.get("/api/admin/listings/:id", adminOrCs, async (req) => {
    const { id } = req.params as { id: string };
    const listing = await ListingModel.findById(id);
    if (!listing) throw notFound("Listing not found");
    const occupant = await UserModel.findById(listing.occupantId);
    const mediaItems = reviewItems({ ...listingMediaSet(listing), uploadedVideoId: listing.uploadedVideo?.streamId });
    // Real GPS readings almost never match to the metre twice, so exact repeats across
    // different posters suggest a location-faking app.
    const points = [
      ...(isLivePin(listing.gps) ? [{ lat: listing.gps.lat, lng: listing.gps.lng }] : []),
      ...mediaItems.filter((i) => i.lat !== undefined).map((i) => ({ lat: i.lat!, lng: i.lng! })),
    ];
    const othersAtSamePoint = points.length
      ? await ListingModel.countDocuments({
          occupantId: { $ne: listing.occupantId },
          $or: points.flatMap((p) => [
            { "gps.lat": p.lat, "gps.lng": p.lng },
            { mediaMeta: { $elemMatch: { lat: p.lat, lng: p.lng } } },
          ]),
        })
      : 0;
    return {
      ...toListingDTO(listing, {
        isRegistered: true,
        hasViewingAccess: true,
        hasApplied: true,
        applicantsCount: await ApplicationModel.countDocuments({ listingId: id }),
        occupant: occupant
          ? {
              name: occupant.name,
              phone: occupant.phone,
              email: occupant.email,
              ninVerified: occupant.ninVerification?.status === "passed",
              avatarUrl: occupant.avatarUrl,
              socialLinks: occupant.socialLinks,
            }
          : undefined,
      }),
      verification: {
        ninMatch: occupant?.ninVerification?.status === "passed",
        ninMatchedName: occupant?.ninVerification?.matchedName,
        tenancyNameMatch: listing.tenancyAgreement?.nameMatch ?? false,
        tenancyDocumentUrl: listing.tenancyAgreement?.url,
        photoUrls: listing.photoUrls ?? [],
        videoStreamId: listing.video?.streamId,
        videoUrl: listing.video?.url,
        gpsAccuracy: listing.gps?.accuracyMeters,
        pinLive: isLivePin(listing.gps),
        mediaItems,
        locationFlags: listingFlags(mediaItems, othersAtSamePoint),
        landlordConfirmed: listing.landlordConfirmed,
        // Approval refuses a poster whose phone isn't verified (see approve below);
        // shown here so staff see why before they click. Batch 16.
        posterPhoneVerified: Boolean(occupant?.phoneVerified),
      },
      state: listing.state ?? undefined,
      takedownReason: listing.takedownReason,
      callLog: listing.landlordCallLog.map((c) => ({
        id: c._id.toString(),
        note: c.note,
        outcome: c.outcome,
        loggedAt: c.loggedAt,
      })),
    };
  });

  // POST /api/admin/listings/:id/approve
  app.post("/api/admin/listings/:id/approve", adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    const listing = await ListingModel.findById(id);
    if (!listing) throw notFound("Listing not found");
    if (listing.status !== "pending_review" && listing.status !== "flagged") {
      throw badRequest("Only pending or flagged listings can be approved");
    }
    // B3: explicit, founder-reversible gate — see env.requireLandlordConfirmationBeforeLive.
    if (env.requireLandlordConfirmationBeforeLive && !listing.landlordConfirmed) {
      throw badRequest(
        "Landlord confirmation call must be completed and marked confirmed before this listing can go live"
      );
    }
    // Last check before going live: the poster's phone may have been changed (which
    // un-verifies it) after the listing was submitted.
    const poster = await UserModel.findById(listing.occupantId, { phoneVerified: 1 }).lean();
    if (!poster?.phoneVerified) {
      throw badRequest("The poster hasn't verified their phone number yet, so this listing can't go live.");
    }
    listing.status = "live";
    await listing.save();
    // Saved-search alerts run in the background: the admin shouldn't wait on emails
    // to every matching renter, and a failure there must not undo the approval.
    void alertSavedSearchMatches(listing);
    void notify({
      userId: listing.occupantId,
      type: "listing_approved",
      title: "Your listing is live",
      message: `"${listing.title}" passed review and renters can now see it.`,
      listingId: listing._id,
    }).catch((err) => console.error("[approve] notify failed", err));
    const occupant = await UserModel.findById(listing.occupantId);
    if (occupant) {
      const { subject, html } = listingApprovedEmail({
        occupantName: occupant.name,
        listingTitle: listing.title,
        listingUrl: `${env.frontendUrl}/listings/${listing._id.toString()}`,
      });
      await sendEmail({ to: occupant.email, subject, html });
    }
    reply.send({ success: true });
  });

  // POST /api/admin/listings/:id/reject { reason? }
  app.post("/api/admin/listings/:id/reject", adminOnly, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { reason } = z.object({ reason: z.string().optional() }).parse(req.body ?? {});
    const listing = await ListingModel.findById(id);
    if (!listing) throw notFound("Listing not found");
    listing.status = "rejected";
    listing.rejectionReason = reason;
    await listing.save();
    const occupant = await UserModel.findById(listing.occupantId);
    if (occupant) {
      const { subject, html } = listingRejectedEmail({
        occupantName: occupant.name,
        listingTitle: listing.title,
        reason,
      });
      await sendEmail({ to: occupant.email, subject, html });
    }
    reply.send({ success: true });
  });

  // POST /api/admin/listings/:id/call-log { note, outcome }
  app.post("/api/admin/listings/:id/call-log", adminOrCs, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = z
      .object({
        note: z.string().min(1),
        outcome: z.enum(["no_answer", "confirmed", "denied", "callback_requested", "other"]),
      })
      .parse(req.body);
    const admin = (req as any).currentUser;
    const listing = await ListingModel.findById(id);
    if (!listing) throw notFound("Listing not found");
    listing.landlordCallLog.push({ ...body, loggedBy: admin._id, loggedAt: new Date() } as any);
    await listing.save();
    reply.send({ success: true });
  });

  // POST /api/admin/listings/:id/call-log/confirm — "Mark confirmed" boolean gate (doc §5.3)
  app.post("/api/admin/listings/:id/call-log/confirm", adminOrCs, async (req, reply) => {
    const { id } = req.params as { id: string };
    const listing = await ListingModel.findById(id);
    if (!listing) throw notFound("Listing not found");
    listing.landlordConfirmed = true;
    await listing.save();
    reply.send({ success: true });
  });
}
