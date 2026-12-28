import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { UserReportModel, BlockedUserModel } from "../models/Misc.js";
import { UserModel } from "../models/User.js";
import { InspectionFeedbackModel } from "../models/InspectionFeedback.js";
import { ListingModel } from "../models/Listing.js";
import { Types } from "mongoose";
import { badRequest, notFound } from "../utils/errors.js";
import { notifyAdminsOfReport } from "../services/notificationService.js";

export default async function usersRoutes(app: FastifyInstance) {
  // POST /api/users/:id/report { reason } — report a user's conduct (separate from
  // reporting a listing's content — see /api/listings/:id/report).
  app.post("/api/users/:id/report", { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { reason } = z.object({ reason: z.string().min(3).max(500) }).parse(req.body);
    const user = (req as any).currentUser;
    if (id === user._id.toString()) throw badRequest("You can't report yourself");
    const target = await UserModel.findById(id);
    if (!target) throw notFound("User not found");
    // Batch 16: one open report per person per account; a repeat updates the reason.
    const existing = await UserReportModel.findOneAndUpdate(
      { reportedById: user._id, reportedUserId: id, status: "open" },
      { $set: { reason } }
    );
    if (!existing) {
      await UserReportModel.create({ reportedById: user._id, reportedUserId: id, reason });
      void notifyAdminsOfReport(`User reported: ${target.name}`, reason);
    }
    reply.send({ success: true });
  });

  // POST /api/users/:id/block — hides this user's listings from you (and yours from
  // them) and stops either of you applying to the other's listings. No messaging
  // system exists yet, so blocking today mainly means "don't show me each other."
  app.post("/api/users/:id/block", { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = (req as any).currentUser;
    if (id === user._id.toString()) throw badRequest("You can't block yourself");
    const target = await UserModel.findById(id);
    if (!target) throw notFound("User not found");
    await BlockedUserModel.updateOne(
      { blockerId: user._id, blockedId: id },
      { $setOnInsert: { blockerId: user._id, blockedId: id } },
      { upsert: true }
    );
    reply.send({ success: true });
  });

  // DELETE /api/users/:id/block — undo the above.
  app.delete("/api/users/:id/block", { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = (req as any).currentUser;
    await BlockedUserModel.deleteOne({ blockerId: user._id, blockedId: id });
    reply.send({ success: true });
  });

  // GET /api/users/:id/profile — a poster's public profile (name, trust signals, live
  // listings). Registered users only, like the poster card on a listing. Deliberately
  // only resolves for someone with at least one live listing (or the viewer
  // themselves) so this can't be used to look up an ordinary customer's profile, and
  // it never includes contact details.
  app.get("/api/users/:id/profile", { preHandler: app.authenticate }, async (req) => {
    const { id } = req.params as { id: string };
    const viewer = (req as any).currentUser;
    if (!Types.ObjectId.isValid(id)) throw notFound("Profile not found");
    if (await isBlockedEitherWay(viewer._id.toString(), id)) throw notFound("Profile not found");

    const poster = await UserModel.findById(id);
    if (!poster || poster.deletedAt || poster.suspended) throw notFound("Profile not found");

    const listings = await ListingModel.find({ occupantId: poster._id, status: "live", moveOutDate: { $gte: new Date() } })
      .sort({ createdAt: -1 })
      .limit(20);
    if (listings.length === 0 && poster._id.toString() !== viewer._id.toString()) {
      throw notFound("Profile not found");
    }

    const rating = await getUserRating(id);
    return {
      userId: poster._id.toString(),
      name: poster.name,
      avatarUrl: poster.avatarUrl ?? null,
      verification: poster.ninVerified ? "nin" : poster.emailVerified ? "email" : "phone",
      memberSince: poster.createdAt,
      rating: rating.average,
      ratingCount: rating.count,
      listings: listings.map((l) => ({
        id: l._id.toString(),
        title: l.title,
        price: l.price,
        bedrooms: l.bedrooms,
        areaTag: l.areaTag,
        photoUrl: l.photoUrls?.[0] ?? null,
      })),
    };
  });

  // GET /api/users/:id/rating — this user's average rating from post-inspection
  // feedback, and how many ratings it's based on. Public (no auth) — it's the same
  // trust signal a listing's poster card already shows to anonymous visitors.
  app.get("/api/users/:id/rating", async (req) => {
    const { id } = req.params as { id: string };
    return getUserRating(id);
  });

  // GET /api/users/blocked — who you've blocked (for a "Blocked users" settings screen).
  app.get("/api/users/blocked", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    const rows = await BlockedUserModel.find({ blockerId: user._id }).sort({ createdAt: -1 });
    const users = await UserModel.find({ _id: { $in: rows.map((r) => r.blockedId) } }, { name: 1 });
    const byId = new Map(users.map((u) => [u._id.toString(), u.name]));
    return {
      blocked: rows.map((r) => ({ userId: r.blockedId.toString(), name: byId.get(r.blockedId.toString()) ?? "" })),
    };
  });
}

/**
 * True if either side has blocked the other. Import this wherever two users are about
 * to interact — browsing, applying, booking — so a block is always mutual in effect
 * even though it's stored one-directionally.
 */
export async function isBlockedEitherWay(userIdA: string, userIdB: string): Promise<boolean> {
  if (userIdA === userIdB) return false;
  const hit = await BlockedUserModel.exists({
    $or: [
      { blockerId: userIdA, blockedId: userIdB },
      { blockerId: userIdB, blockedId: userIdA },
    ],
  });
  return Boolean(hit);
}

/** IDs the given user should not see (blocked either direction) — for filtering listing feeds. */
/** Shared by GET /api/users/:id/rating and the single-listing detail route. */
export async function getUserRating(userId: string): Promise<{ average: number | null; count: number }> {
  const rows = await InspectionFeedbackModel.aggregate([
    { $match: { ratedUserId: new Types.ObjectId(userId), rating: { $exists: true } } },
    { $group: { _id: null, average: { $avg: "$rating" }, count: { $sum: 1 } } },
  ]);
  const row = rows[0];
  return { average: row ? Math.round(row.average * 10) / 10 : null, count: row?.count ?? 0 };
}

export async function blockedCounterpartyIds(userId: string): Promise<string[]> {
  const rows = await BlockedUserModel.find({ $or: [{ blockerId: userId }, { blockedId: userId }] });
  return rows.map((r) => (r.blockerId.toString() === userId ? r.blockedId.toString() : r.blockerId.toString()));
}
