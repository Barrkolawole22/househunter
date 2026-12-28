import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { revenueForRange, revenueByMonth, moneyHeldSnapshot, lagosDate } from "../../services/revenue.js";
import { AdminAuditLogModel } from "../../models/AdminAuditLog.js";
import { badRequest } from "../../utils/errors.js";

/** Batch 21: revenue report (admins only; CS never sees financial figures). */
export default async function adminRevenueRoutes(app: FastifyInstance) {
  const guard = { preHandler: [app.authenticate, app.requireRole("admin")] };
  const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
  const query = z.object({ from: ymd, to: ymd });

  // GET /api/admin/revenue?from=YYYY-MM-DD&to=YYYY-MM-DD  (both inclusive, Lagos time)
  app.get("/api/admin/revenue", guard, async (req) => {
    const q = query.parse(req.query);
    const from = lagosDate(q.from);
    const to = lagosDate(q.to, true);
    if (to <= from) throw badRequest("The end date must be on or after the start date");
    if (to.getTime() - from.getTime() > 3 * 366 * 86400000) throw badRequest("Pick a range of three years or less");
    // Same length of time just before, for "up/down on the previous period".
    const prevFrom = new Date(from.getTime() - (to.getTime() - from.getTime()));
    const [period, previous, months, held] = await Promise.all([
      revenueForRange(from, to),
      revenueForRange(prevFrom, from),
      revenueByMonth(12),
      moneyHeldSnapshot(),
    ]);
    return { from: q.from, to: q.to, period, previous, months, held };
  });

  // GET /api/admin/revenue.csv — the last 12 months, one row per month, for accounting.
  app.get("/api/admin/revenue.csv", guard, async (req, reply) => {
    const months = await revenueByMonth(12);
    const header = [
      "Month", "Homes let", "Service fees (NGN)", "Listings paid", "Commitment fees (NGN)", "Gross revenue (NGN)",
      "Poster incentives (NGN)", "Referral credits (NGN)", "Goodwill credits (NGN)", "Net revenue (NGN)",
      "Wallet top-ups (NGN)", "Withdrawals requested (NGN)",
    ];
    const lines = [header.join(",")];
    for (const m of months) {
      lines.push([m.month, m.homesLet, m.serviceFees, m.listingsPaid, m.commitmentFees, m.gross, m.incentives, m.referrals, m.goodwill, m.net, m.walletFunding, m.withdrawals].join(","));
    }
    const admin = (req as any).currentUser;
    await AdminAuditLogModel.create({
      adminId: admin._id, adminName: admin.name, method: "GET", path: req.url, statusCode: 200,
      body: { export: "revenue.csv", rows: months.length },
    }).catch(() => {});
    const stamp = new Date().toISOString().slice(0, 10);
    reply
      .header("Content-Type", "text/csv; charset=utf-8")
      .header("Content-Disposition", `attachment; filename="goodneighbour-revenue-${stamp}.csv"`)
      .send("\uFEFF" + lines.join("\r\n") + "\r\n");
  });
}
