import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { SavedSearchModel } from "../models/SavedSearch.js";
import { badRequest, notFound } from "../utils/errors.js";
import { env } from "../config/env.js";

const filtersSchema = z
  .object({
    q: z.string().trim().max(80).optional(),
    area: z.string().trim().max(80).optional(),
    state: z.string().trim().max(60).optional(),
    bedrooms: z.string().trim().max(120).optional(),
    minPrice: z.number().min(0).optional(),
    maxPrice: z.number().min(0).optional(),
    verifiedOnly: z.enum(["true", "false"]).optional(),
    hasVideo: z.enum(["true", "false"]).optional(),
  })
  .strict();

function toDTO(s: any) {
  return {
    id: s._id.toString(),
    name: s.name,
    filters: s.filters ?? {},
    alertsEnabled: s.alertsEnabled,
    lastMatchedAt: s.lastMatchedAt ?? null,
    createdAt: s.createdAt,
  };
}

export default async function savedSearchRoutes(app: FastifyInstance) {
  // GET /api/saved-searches
  app.get("/api/saved-searches", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    const rows = await SavedSearchModel.find({ userId: user._id }).sort({ createdAt: -1 });
    return { savedSearches: rows.map(toDTO) };
  });

  // POST /api/saved-searches { name, filters, alertsEnabled? }
  app.post("/api/saved-searches", { preHandler: app.authenticate }, async (req, reply) => {
    const body = z
      .object({ name: z.string().trim().min(1).max(80), filters: filtersSchema, alertsEnabled: z.boolean().optional() })
      .parse(req.body);
    const user = (req as any).currentUser;
    const hasAnyFilter = Object.values(body.filters).some((v) => v !== undefined && v !== "");
    if (!hasAnyFilter) throw badRequest("Pick at least one filter before saving a search");
    const count = await SavedSearchModel.countDocuments({ userId: user._id });
    if (count >= env.savedSearchLimitPerUser) {
      throw badRequest(`You can keep up to ${env.savedSearchLimitPerUser} saved searches. Delete one to add another.`);
    }
    const created = await SavedSearchModel.create({
      userId: user._id,
      name: body.name,
      filters: body.filters,
      alertsEnabled: body.alertsEnabled ?? true,
    });
    reply.code(201).send(toDTO(created));
  });

  // PATCH /api/saved-searches/:id { name?, alertsEnabled? }
  app.patch("/api/saved-searches/:id", { preHandler: app.authenticate }, async (req) => {
    const { id } = req.params as { id: string };
    const body = z
      .object({ name: z.string().trim().min(1).max(80).optional(), alertsEnabled: z.boolean().optional() })
      .parse(req.body);
    const user = (req as any).currentUser;
    const updated = await SavedSearchModel.findOneAndUpdate({ _id: id, userId: user._id }, { $set: body }, { new: true });
    if (!updated) throw notFound("Saved search not found");
    return toDTO(updated);
  });

  // DELETE /api/saved-searches/:id
  app.delete("/api/saved-searches/:id", { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = (req as any).currentUser;
    const res = await SavedSearchModel.deleteOne({ _id: id, userId: user._id });
    if (res.deletedCount === 0) throw notFound("Saved search not found");
    reply.code(204).send();
  });
}
