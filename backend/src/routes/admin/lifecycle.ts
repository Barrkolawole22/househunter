import type { FastifyInstance } from "fastify";
import { ListingModel } from "../../models/Listing.js";
import { env } from "../../config/env.js";
import { notFound } from "../../utils/errors.js";
import { takeDownListing } from "../../services/adminActions.js";

function alertStatus(listing: { moveOutDate: Date; lifecycle: { flaggedForReview: boolean; reconfirmed: boolean } }) {
  const now = Date.now();
  const checkInWindowStart = listing.moveOutDate.getTime() - env.lifecycleCheckinDaysBefore * 86400000;
  if (listing.lifecycle.flaggedForReview) return "date_passed_unconfirmed" as const;
  if (now >= checkInWindowStart && !listing.lifecycle.reconfirmed) return "check_in_due" as const;
  return "on_track" as const;
}

export default async function adminLifecycleRoutes(app: FastifyInstance) {
  const guard = { preHandler: [app.authenticate, app.requireRole("admin")] };

  // GET /api/admin/lifecycle-alerts
  app.get("/api/admin/lifecycle-alerts", guard, async () => {
    // Capped: the soonest 500 move-outs are the ones that need attention.
    const listings = await ListingModel.find({ status: "live" }).sort({ moveOutDate: 1 }).limit(500);
    const today = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    return listings.map((l) => {
      const status = alertStatus(l);
      return {
        id: l._id.toString(),
        listingTitle: l.title,
        originalMoveOutLabel: l.moveOutDate.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
        todayLabel: today,
        status,
        actionLabel:
          status === "date_passed_unconfirmed"
            ? "Suspend listing"
            : status === "check_in_due"
            ? "Send check-in"
            : "Remind",
      };
    });
  });

  // POST /api/admin/lifecycle-alerts/:id/send-check-in
  app.post("/api/admin/lifecycle-alerts/:id/send-check-in", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const listing = await ListingModel.findById(id);
    if (!listing) throw notFound("Listing not found");
    // Notification dispatch is out of scope here; this persists that a check-in was requested.
    listing.lifecycle.reconfirmed = false;
    await listing.save();
    reply.send({ success: true });
  });

  // POST /api/admin/lifecycle-alerts/:id/suspend
  app.post("/api/admin/lifecycle-alerts/:id/suspend", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    // Same as a take-down: also refunds renters still waiting on this listing, whose
    // deposits used to stay held after a suspension (batch 16).
    const admin = (req as any).currentUser;
    const result = await takeDownListing({ listingId: id, reason: "Move-out date passed without confirmation", staff: admin });
    reply.send({ success: true, refunded: result.refunded });
  });

  // POST /api/admin/lifecycle-alerts/:id/remind — occupant reconfirms ahead of schedule.
  app.post("/api/admin/lifecycle-alerts/:id/remind", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const listing = await ListingModel.findById(id);
    if (!listing) throw notFound("Listing not found");
    listing.lifecycle.reconfirmed = true;
    listing.lifecycle.flaggedForReview = false;
    await listing.save();
    reply.send({ success: true });
  });
}
