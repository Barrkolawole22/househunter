import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ListingReportModel, UserReportModel } from "../../models/Misc.js";
import { ListingModel } from "../../models/Listing.js";
import { UserModel } from "../../models/User.js";
import { takeDownListing } from "../../services/adminActions.js";
import { badRequest, forbidden, notFound } from "../../utils/errors.js";

/**
 * Reports queue (batch 16). Renters could already report a listing or a person
 * (/api/listings/:id/report, /api/users/:id/report), but nothing let staff see them.
 *
 * CS can read the queue and dismiss reports. Taking a listing down (which refunds
 * waiting renters) and suspending an account are admin-only, like approvals.
 */
export default async function adminReportsRoutes(app: FastifyInstance) {
  const adminOrCs = { preHandler: [app.authenticate, app.requireRole("admin", "cs")] };

  // GET /api/admin/reports?kind=listing|user&status=open|reviewed
  // Reports about the same listing/person are grouped, most-reported first, so three
  // people reporting one scam listing reads as one urgent item, not three.
  app.get("/api/admin/reports", adminOrCs, async (req) => {
    const q = z
      .object({
        kind: z.enum(["listing", "user"]).default("listing"),
        status: z.enum(["open", "reviewed"]).default("open"),
      })
      .parse(req.query);

    const Model: any = q.kind === "listing" ? ListingReportModel : UserReportModel;
    const targetField = q.kind === "listing" ? "listingId" : "reportedUserId";
    const reports = await Model.find({ status: q.status }).sort({ createdAt: -1 }).limit(1000).lean();

    const reporterIds = [...new Set(reports.map((r: any) => r.reportedById.toString()))];
    const targetIds = [...new Set(reports.map((r: any) => r[targetField].toString()))];
    const [reporters, targets] = await Promise.all([
      UserModel.find({ _id: { $in: reporterIds } }, { name: 1 }).lean(),
      q.kind === "listing"
        ? ListingModel.find({ _id: { $in: targetIds } }, { title: 1, status: 1, areaTag: 1, state: 1, occupantId: 1, "poster.name": 1 }).lean()
        : UserModel.find({ _id: { $in: targetIds } }, { name: 1, role: 1, suspended: 1, flags: 1, deletedAt: 1 }).lean(),
    ]);
    const reporterName = new Map(reporters.map((u) => [u._id.toString(), u.name]));
    const targetById = new Map((targets as any[]).map((t) => [t._id.toString(), t]));

    const groups = new Map<string, any>();
    for (const r of reports as any[]) {
      const key = r[targetField].toString();
      const target = targetById.get(key);
      if (!groups.has(key)) {
        groups.set(key, {
          targetId: key,
          kind: q.kind,
          title:
            q.kind === "listing"
              ? target?.title ?? "Listing no longer exists"
              : target?.deletedAt
              ? "Deleted user"
              : target?.name ?? "User no longer exists",
          subtitle:
            q.kind === "listing"
              ? [target?.areaTag, target?.state].filter(Boolean).join(", ") + (target?.poster?.name ? ` · posted by ${target.poster.name}` : "")
              : target?.role ?? "",
          targetStatus: q.kind === "listing" ? target?.status ?? "missing" : target?.suspended ? "suspended" : target ? "active" : "missing",
          reportCount: 0,
          latestAt: r.createdAt,
          reports: [],
        });
      }
      const g = groups.get(key);
      g.reportCount++;
      g.reports.push({
        id: r._id.toString(),
        reason: r.reason,
        reportedByName: reporterName.get(r.reportedById.toString()) ?? "Unknown",
        createdAt: r.createdAt,
        resolution: r.resolution,
        resolutionNote: r.resolutionNote,
        reviewedByName: r.reviewedByName,
        reviewedAt: r.reviewedAt,
      });
    }
    return [...groups.values()].sort((a, b) => b.reportCount - a.reportCount || +new Date(b.latestAt) - +new Date(a.latestAt));
  });

  // GET /api/admin/reports/counts — open reports, for the dashboard and nav badge.
  app.get("/api/admin/reports/counts", adminOrCs, async () => {
    const [listing, user] = await Promise.all([
      ListingReportModel.countDocuments({ status: "open" }),
      UserReportModel.countDocuments({ status: "open" }),
    ]);
    return { listing, user, total: listing + user };
  });

  // POST /api/admin/reports/:kind/:targetId/resolve { action, note }
  // Closes every open report about that listing/person in one go.
  //  - dismiss: nothing wrong found (admin or CS)
  //  - take_down_listing: removes the listing and refunds waiting renters (admin)
  //  - suspend_user / flag_user: for reports about a person (admin)
  app.post("/api/admin/reports/:kind/:targetId/resolve", adminOrCs, async (req, reply) => {
    const { kind, targetId } = z
      .object({ kind: z.enum(["listing", "user"]), targetId: z.string().regex(/^[a-f0-9]{24}$/i) })
      .parse(req.params);
    const { action, note } = z
      .object({
        action: z.enum(["dismiss", "take_down_listing", "suspend_user", "flag_user"]),
        note: z.string().trim().min(3, "Add a short note on what you found").max(500),
      })
      .parse(req.body);
    const staff = (req as any).currentUser;
    if (action !== "dismiss" && staff.role !== "admin") throw forbidden("Only an admin can do this");

    let resolution: "dismissed" | "listing_taken_down" | "user_suspended" | "user_flagged" = "dismissed";
    let refunded = 0;
    if (kind === "listing") {
      if (action === "suspend_user" || action === "flag_user") throw badRequest("That action is for reports about a person");
      if (action === "take_down_listing") {
        const result = await takeDownListing({ listingId: targetId, reason: `Reported: ${note}`, staff });
        refunded = result.refunded;
        resolution = "listing_taken_down";
      }
    } else {
      if (action === "take_down_listing") throw badRequest("That action is for reports about a listing");
      if (action !== "dismiss") {
        const target = await UserModel.findById(targetId);
        if (!target) throw notFound("User not found");
        if (target.role === "admin") throw badRequest("Admin accounts can't be suspended or flagged from here");
        if (action === "suspend_user") {
          await UserModel.updateOne({ _id: target._id }, { $set: { suspended: true } });
          resolution = "user_suspended";
        } else {
          await UserModel.updateOne({ _id: target._id }, { $push: { flags: `Reported: ${note}`.slice(0, 200) } });
          resolution = "user_flagged";
        }
      }
    }

    const Model: any = kind === "listing" ? ListingReportModel : UserReportModel;
    const field = kind === "listing" ? "listingId" : "reportedUserId";
    const updated = await Model.updateMany(
      { [field]: targetId, status: "open" },
      {
        $set: {
          status: "reviewed",
          resolution,
          resolutionNote: note,
          reviewedBy: staff._id,
          reviewedByName: staff.name,
          reviewedAt: new Date(),
        },
      }
    );
    reply.send({ success: true, closed: updated.modifiedCount, refunded });
  });
}
