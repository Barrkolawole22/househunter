import type { FastifyInstance } from "fastify";
import { ListingModel } from "../../models/Listing.js";
import { DisputeModel } from "../../models/Dispute.js";
import { SupportThreadModel } from "../../models/SupportThread.js";
import { WalletTransactionModel } from "../../models/WalletTransaction.js";
import { WithdrawalRequestModel, ListingReportModel, UserReportModel } from "../../models/Misc.js";
import { env } from "../../config/env.js";
import { revenueForRange } from "../../services/revenue.js";

/** Midnight on the 1st of this month, Lagos time (UTC+1). */
const lagosMonthStart = (now: Date) => {
  const l = new Date(now.getTime() + 3600000);
  return new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), 1) - 3600000);
};

export default async function adminDashboardRoutes(app: FastifyInstance) {
  app.get(
    "/api/admin/dashboard",
    { preHandler: [app.authenticate, app.requireRole("admin")] },
    async (req) => {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const fourteenDaysAgo = new Date(now.getTime() - 14 * 86400000);

      const [
        pendingReview,
        openDisputes,
        slaBreachedDisputes,
        listingsLive,
        listingsLiveWeek,
        mtdRevenueRows,
        listingsTrend,
        ninAwaiting,
        moveOutUnconfirmed,
        pendingWithdrawals,
        openTickets,
      ] = await Promise.all([
        ListingModel.countDocuments({ status: "pending_review" }),
        DisputeModel.countDocuments({ status: { $in: ["open", "more_evidence_requested"] } }),
        DisputeModel.countDocuments({ status: "open", slaDeadline: { $lt: now } }),
        ListingModel.countDocuments({ status: "live" }),
        ListingModel.countDocuments({
          status: "live",
          createdAt: { $gte: new Date(now.getTime() - 7 * 86400000) },
        }),
        // Batch 21: real revenue (service fees + commitment fees), not deposits taken.
        revenueForRange(lagosMonthStart(now), new Date(now.getTime() + 1)),
        ListingModel.aggregate([
          { $match: { createdAt: { $gte: fourteenDaysAgo } } },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ]),
        ListingModel.countDocuments({ status: "live", "poster.ninVerified": { $ne: true } }),
        ListingModel.countDocuments({ status: "live", "lifecycle.flaggedForReview": true }),
        WithdrawalRequestModel.countDocuments({ status: "pending" }),
        SupportThreadModel.countDocuments({ status: "open" }),
      ]);
      const [openListingReports, openUserReports] = await Promise.all([
        ListingReportModel.countDocuments({ status: "open" }),
        UserReportModel.countDocuments({ status: "open" }),
      ]);
      const openReports = openListingReports + openUserReports;
      const me = (req as any).currentUser;

      const revenueMtd = mtdRevenueRows as Awaited<ReturnType<typeof revenueForRange>>;
      const serviceFeesMtd = revenueMtd.gross;
      const atReviewCapacity = pendingReview >= env.manualReviewCapacityThreshold;

      return {
        kpis: {
          pendingReview,
          openDisputes,
          openDisputesNote: `${slaBreachedDisputes} over 24h old`,
          listingsLive,
          listingsLiveNote: `+${listingsLiveWeek} this week`,
          serviceFeesMtd:
            serviceFeesMtd >= 1_000_000 ? `₦${(serviceFeesMtd / 1_000_000).toFixed(1)}M` : `₦${serviceFeesMtd.toLocaleString("en-NG")}`,
          serviceFeesNote:
            serviceFeesMtd === 0 ? "Nothing earned this month yet" : `Net ₦${revenueMtd.net.toLocaleString("en-NG")} after payouts`,
          openTickets,
          atReviewCapacity,
        },
        chartValues: listingsTrend.map((r: { count: number }) => r.count),
        attentionItems: [
          // Batch 16
          ...(openReports > 0
            ? [{ id: "reports", label: `${openReports} open report(s) from users (${openListingReports} about listings, ${openUserReports} about people). See Reports.` }]
            : []),
          ...(!me?.totp?.enabled
            ? [{ id: "2fa", label: "Two-step sign-in is off for your account. Turn it on under Security: you approve payouts from here." }]
            : []),
          ...(atReviewCapacity
            ? [
                {
                  id: "capacity",
                  label: `${pendingReview} listings pending manual review — at or past the ${env.manualReviewCapacityThreshold}/day review capacity threshold. Time to revisit hiring/automation for this step.`,
                },
              ]
            : []),
          ...(openTickets > 0
            ? [{ id: "tickets", label: `${openTickets} open support ticket(s) awaiting a reply` }]
            : []),
          { id: "a1", label: `${ninAwaiting} live listings not yet NIN-verified — eligible for the Verified badge` },
          { id: "a2", label: `${slaBreachedDisputes} Tier 1 disputes past 48hr SLA` },
          { id: "a3", label: `${moveOutUnconfirmed} occupants haven't confirmed move-out date` },
          { id: "a4", label: `${pendingWithdrawals} withdrawal requests pending payout` },
        ],
      };
    }
  );

  // GET /api/admin/cs-dashboard — CS's own overview. Deliberately excludes revenue
  // and other financial figures (see kpis.serviceFeesMtd above) — CS's job per Barry's
  // spec is tickets, poster-verification calls, and general status awareness, not
  // financial visibility. Add fields here as CS's scope grows, not to the main
  // /api/admin/dashboard above.
  app.get(
    "/api/admin/cs-dashboard",
    { preHandler: [app.authenticate, app.requireRole("admin", "cs")] },
    async () => {
      const [pendingReview, listingsNeedingCall, openTickets, openDisputes] = await Promise.all([
        ListingModel.countDocuments({ status: "pending_review" }),
        ListingModel.countDocuments({ status: "pending_review", landlordConfirmed: { $ne: true } }),
        SupportThreadModel.countDocuments({ status: "open" }),
        DisputeModel.countDocuments({ status: { $in: ["open", "more_evidence_requested"] } }),
      ]);
      return {
        kpis: {
          pendingReview,
          listingsNeedingCall,
          openTickets,
          openDisputes,
        },
      };
    }
  );
}
