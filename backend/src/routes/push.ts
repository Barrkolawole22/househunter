import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { PushSubscriptionModel } from "../models/PushSubscription.js";
import { pushEnabled } from "../services/pushService.js";
import { env } from "../config/env.js";

export default async function pushRoutes(app: FastifyInstance) {
  // GET /api/push/public-key — the VAPID public key the browser needs to subscribe.
  // enabled: false tells the frontend to hide the "turn on notifications" prompt.
  app.get("/api/push/public-key", async () => {
    return { enabled: pushEnabled(), publicKey: pushEnabled() ? env.vapidPublicKey : null };
  });

  // POST /api/push/subscribe { endpoint, keys: { p256dh, auth } }
  // Upsert by endpoint: re-subscribing the same browser (or the same browser signing
  // into a different account) moves the subscription rather than duplicating it.
  app.post("/api/push/subscribe", { preHandler: app.authenticate }, async (req, reply) => {
    const body = z
      .object({
        endpoint: z.string().url().max(2000),
        keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
      })
      .parse(req.body);
    const user = (req as any).currentUser;
    await PushSubscriptionModel.findOneAndUpdate(
      { endpoint: body.endpoint },
      {
        $set: {
          userId: user._id,
          keys: body.keys,
          userAgent: String(req.headers["user-agent"] ?? "").slice(0, 300),
        },
      },
      { upsert: true }
    );
    reply.code(201).send({ success: true });
  });

  // POST /api/push/unsubscribe { endpoint }
  app.post("/api/push/unsubscribe", { preHandler: app.authenticate }, async (req, reply) => {
    const { endpoint } = z.object({ endpoint: z.string().max(2000) }).parse(req.body);
    const user = (req as any).currentUser;
    await PushSubscriptionModel.deleteOne({ endpoint, userId: user._id });
    reply.send({ success: true });
  });
}
