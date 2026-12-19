import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { UserModel } from "../models/User.js";
import { badRequest } from "../utils/errors.js";

/**
 * Batch 17: unsubscribe from marketing emails, from the link in the email (no
 * sign-in needed: the link carries a signed token that's only good for this).
 * Also handles Gmail/Yahoo "one-click unsubscribe" (POST with the token in the URL).
 */
export default async function marketingRoutes(app: FastifyInstance) {
  function userIdFrom(token: string | undefined): string {
    if (!token) throw badRequest("This unsubscribe link isn't complete");
    try {
      const payload = app.jwt.verify<{ sub: string; purpose?: string }>(token);
      if (payload.purpose !== "unsubscribe") throw new Error();
      return payload.sub;
    } catch {
      throw badRequest("This unsubscribe link isn't valid. Use the link in a newer email, or contact support.");
    }
  }
  const mask = (email: string) => email.replace(/^(.{2}).*(@.*)$/, "$1•••$2");

  // GET /api/marketing/status?t= — for the unsubscribe page.
  app.get("/api/marketing/status", async (req) => {
    const { t } = req.query as { t?: string };
    const user = await UserModel.findById(userIdFrom(t), { email: 1, marketingOptOut: 1 });
    if (!user) throw badRequest("This account no longer exists");
    return { email: mask(user.email), optedOut: Boolean(user.marketingOptOut) };
  });

  // POST /api/marketing/unsubscribe?t=  or  { t }
  app.post("/api/marketing/unsubscribe", { config: { rateLimit: { max: 30, timeWindow: "1 hour" } } }, async (req, reply) => {
    const t = (req.query as { t?: string }).t ?? (req.body as { t?: string } | undefined)?.t;
    await UserModel.updateOne({ _id: userIdFrom(t) }, { $set: { marketingOptOut: true, marketingOptOutAt: new Date() } });
    reply.send({ success: true });
  });

  // POST /api/marketing/resubscribe { t } — "I changed my mind".
  app.post("/api/marketing/resubscribe", { config: { rateLimit: { max: 30, timeWindow: "1 hour" } } }, async (req, reply) => {
    const { t } = z.object({ t: z.string().min(10) }).parse(req.body);
    await UserModel.updateOne({ _id: userIdFrom(t) }, { $set: { marketingOptOut: false }, $unset: { marketingOptOutAt: "" } });
    reply.send({ success: true });
  });
}
