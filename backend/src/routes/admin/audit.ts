import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { AdminAuditLogModel } from "../../models/AdminAuditLog.js";
import { literalContains } from "../../utils/sanitize.js";

export default async function adminAuditRoutes(app: FastifyInstance) {
  const guard = { preHandler: [app.authenticate, app.requireRole("admin")] };

  // GET /api/admin/audit-log — every admin action (plus exports), most recent first.
  //   ?limit=100                    plain list, as before
  //   ?paged=1&page=&limit=&q=&from=&to=   { items, total, page, limit, hasMore }
  //   q matches the admin's name or the action's path (e.g. "refund", "withdrawals").
  app.get("/api/admin/audit-log", guard, async (req) => {
    const q = z
      .object({
        paged: z.enum(["1"]).optional(),
        page: z.coerce.number().int().min(1).max(10_000).default(1),
        limit: z.coerce.number().min(1).max(500).default(100),
        q: z.string().max(80).optional(),
        from: z.coerce.date().optional(),
        to: z.coerce.date().optional(),
      })
      .parse(req.query);
    const filter: Record<string, unknown> = {};
    if (q.q?.trim()) {
      const rx = literalContains(q.q);
      filter.$or = [{ adminName: rx }, { path: rx }];
    }
    if (q.from || q.to) {
      const range: Record<string, Date> = {};
      if (q.from) range.$gte = q.from;
      if (q.to) {
        const end = new Date(q.to);
        end.setHours(23, 59, 59, 999);
        range.$lte = end;
      }
      filter.createdAt = range;
    }
    const toDTO = (e: any) => ({
      id: e._id.toString(),
      adminName: e.adminName,
      method: e.method,
      path: e.path,
      statusCode: e.statusCode,
      body: e.body,
      createdAt: e.createdAt.toISOString(),
    });
    if (!q.paged) {
      const entries = await AdminAuditLogModel.find(filter).sort({ createdAt: -1 }).limit(q.limit);
      return entries.map(toDTO);
    }
    const limit = Math.min(q.limit, 100);
    const skip = (q.page - 1) * limit;
    const [rows, total] = await Promise.all([
      AdminAuditLogModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit),
      AdminAuditLogModel.countDocuments(filter),
    ]);
    return { items: rows.map(toDTO), total, page: q.page, limit, hasMore: skip + rows.length < total };
  });
}
