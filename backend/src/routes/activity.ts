import type { FastifyInstance } from "fastify";
import { ApplicationModel } from "../models/Application.js";
import { ListingModel } from "../models/Listing.js";
import { UserModel } from "../models/User.js";
import { WalletTransactionModel } from "../models/WalletTransaction.js";
import { forbidden, notFound } from "../utils/errors.js";
import { getUserRating } from "./users.js";

/**
 * "Activity" endpoints — list views that had no API before:
 *  - the customer's own applications/inspections
 *  - the applicants/bookings on a poster's listing
 *  - the customer's wallet transaction history
 * Previously a booking was only reachable through its listing page or chat thread.
 */
export default async function activityRoutes(app: FastifyInstance) {
  // GET /api/activity/applications — every listing this user has applied to, newest first.
  app.get("/api/activity/applications", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    const applications = await ApplicationModel.find({ renterId: user._id }).sort({ createdAt: -1 }).limit(100);

    const listings = await ListingModel.find({ _id: { $in: applications.map((a) => a.listingId) } });
    const listingById = new Map(listings.map((l) => [l._id.toString(), l]));
    const posters = await UserModel.find({ _id: { $in: listings.map((l) => l.occupantId) } }, { name: 1 });
    const posterNameById = new Map(posters.map((p) => [p._id.toString(), p.name]));

    return {
      applications: applications.map((a) => {
        const listing = listingById.get(a.listingId.toString());
        const slot = listing?.inspectionSlots.find((s) => s._id.toString() === a.slotId?.toString());
        return {
          applicationId: a._id.toString(),
          listingId: a.listingId.toString(),
          listingTitle: listing?.title ?? "Listing no longer available",
          listingStatus: listing?.status ?? "removed",
          photoUrl: listing?.photoUrls?.[0] ?? null,
          location: listing?.location ?? "",
          posterName: listing ? (posterNameById.get(listing.occupantId.toString()) ?? "") : "",
          status: a.status,
          slotLabel: a.slotLabel ?? "",
          slotDatetime: slot?.datetime?.toISOString() ?? null,
          depositAmount: a.depositAmount,
          appliedAt: a.createdAt,
        };
      }),
    };
  });

  // GET /api/activity/listings/:listingId/applicants — poster-only. Deliberately NO
  // phone/email: contact between the two sides stays in the in-app chat.
  app.get("/api/activity/listings/:listingId/applicants", { preHandler: app.authenticate }, async (req) => {
    const { listingId } = req.params as { listingId: string };
    const user = (req as any).currentUser;
    const listing = await ListingModel.findById(listingId);
    if (!listing) throw notFound("Listing not found");
    if (listing.occupantId.toString() !== user._id.toString()) throw forbidden("This isn't your listing");

    const applications = await ApplicationModel.find({ listingId }).sort({ applicantNumber: 1 });
    const renters = await UserModel.find(
      { _id: { $in: applications.map((a) => a.renterId) } },
      { name: 1, ninVerified: 1, emailVerified: 1 }
    );
    const renterById = new Map(renters.map((r) => [r._id.toString(), r]));

    const applicants = await Promise.all(
      applications.map(async (a) => {
        const renter = renterById.get(a.renterId.toString());
        const slot = listing.inspectionSlots.find((s) => s._id.toString() === a.slotId?.toString());
        const rating = await getUserRating(a.renterId.toString());
        return {
          applicationId: a._id.toString(),
          applicantNumber: a.applicantNumber,
          name: renter?.name ?? "Customer",
          verification: renter?.ninVerified ? "nin" : renter?.emailVerified ? "email" : "phone",
          rating: rating.average,
          ratingCount: rating.count,
          status: a.status,
          slotLabel: a.slotLabel ?? "",
          slotDatetime: slot?.datetime?.toISOString() ?? null,
          appliedAt: a.createdAt,
        };
      })
    );

    return { listingId, listingTitle: listing.title, applicants };
  });

  // GET /api/wallet/transactions — this user's own statement, newest first.
  app.get("/api/wallet/transactions", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    const rows = await WalletTransactionModel.find({ userId: user._id }).sort({ createdAt: -1 }).limit(200);
    return {
      transactions: rows.map((t) => ({
        id: t._id.toString(),
        type: t.type,
        listingId: t.listingId?.toString() ?? null,
        listingTitle: t.listingTitle ?? "",
        applicationId: t.applicationId?.toString() ?? null,
        amount: t.amount,
        createdAt: t.createdAt,
      })),
    };
  });
}
