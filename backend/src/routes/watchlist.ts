import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { WatchlistModel, NotificationPrefsModel } from "../models/Watchlist.js";
import { ListingModel } from "../models/Listing.js";
import { toListingDTO } from "../utils/dto.js";
import { notFound } from "../utils/errors.js";

export default async function watchlistRoutes(app: FastifyInstance) {
  // GET /api/watchlist
  app.get("/api/watchlist", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    const entries = await WatchlistModel.find({ userId: user._id });
    const listings = await ListingModel.find({ _id: { $in: entries.map((e) => e.listingId) } });
    return listings.map((l) => toListingDTO(l));
  });

  // POST /api/watchlist/:listingId — toggle add (not in frontend stub, but the star/save
  // button needs a real endpoint per doc §14's "every button must work").
  app.post("/api/watchlist/:listingId", { preHandler: app.authenticate }, async (req, reply) => {
    const { listingId } = req.params as { listingId: string };
    const listing = await ListingModel.findById(listingId);
    if (!listing) throw notFound("Listing not found");
    const user = (req as any).currentUser;
    await WatchlistModel.updateOne(
      { userId: user._id, listingId },
      { $setOnInsert: { userId: user._id, listingId } },
      { upsert: true }
    );
    reply.send({ success: true });
  });

  app.delete("/api/watchlist/:listingId", { preHandler: app.authenticate }, async (req, reply) => {
    const { listingId } = req.params as { listingId: string };
    const user = (req as any).currentUser;
    await WatchlistModel.deleteOne({ userId: user._id, listingId });
    reply.send({ success: true });
  });

  // GET /api/watchlist/notification-prefs: the saved toggles, so the page shows the
  // real state instead of always starting "on". No saved row = the schema defaults.
  app.get("/api/watchlist/notification-prefs", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    const prefs = await NotificationPrefsModel.findById(user._id).lean();
    reply.send({ email: prefs?.email ?? true, push: prefs?.push ?? true });
  });

  // PATCH /api/watchlist/notification-prefs { email, push }
  app.patch("/api/watchlist/notification-prefs", { preHandler: app.authenticate }, async (req, reply) => {
    const body = z.object({ email: z.boolean(), push: z.boolean() }).parse(req.body);
    const user = (req as any).currentUser;
    await NotificationPrefsModel.findByIdAndUpdate(
      user._id,
      { _id: user._id, ...body },
      { upsert: true }
    );
    reply.send({ success: true });
  });
}
