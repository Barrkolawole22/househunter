import type { FastifyInstance } from "fastify";
import { UserModel } from "../models/User.js";
import { ensureReferralCode } from "../services/referralService.js";
import { env } from "../config/env.js";

export default async function referralRoutes(app: FastifyInstance) {
  // GET /api/referrals/me — your code, share link, and how it's going.
  app.get("/api/referrals/me", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    const code = await ensureReferralCode(user._id);
    const [joined, leased] = await Promise.all([
      UserModel.countDocuments({ referredBy: user._id }),
      UserModel.countDocuments({ referredBy: user._id, referralRewardedAt: { $exists: true } }),
    ]);
    return {
      code,
      shareUrl: `${env.frontendUrl}/register?ref=${code}`,
      joined,
      leased,
      rewardAmount: env.referralRewardAmount,
    };
  });
}
