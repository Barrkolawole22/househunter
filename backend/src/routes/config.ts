import type { FastifyInstance } from "fastify";
import { env } from "../config/env.js";

/**
 * GET /api/config/public: the money figures the app shows people, straight from
 * this server's .env. The frontend used to have these typed into its own files
 * (deposit 30000, fee 1000, incentive 25000, "~2%" service fee), so changing .env
 * changed what people were charged but not what they were shown. No login needed:
 * these are the public prices.
 */
export default async function configRoutes(app: FastifyInstance) {
  app.get("/api/config/public", async (_req, reply) => {
    reply.header("Cache-Control", "public, max-age=300");
    reply.send({
      viewingDeposit: env.viewingDepositAmount,
      commitmentFee: env.occupantCommitmentFee,
      posterIncentive: env.occupantIncentiveAmount,
      serviceFeePercent: env.serviceFeePercentOfRent,
      lowRentThreshold: env.lowRentThreshold,
    });
  });
}
