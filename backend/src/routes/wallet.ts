import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { WithdrawalRequestModel } from "../models/Misc.js";
import { walletBreakdownDTO, totalWalletBalance } from "../models/User.js";
import { initializeTransaction } from "../services/paystack.js";
import { env } from "../config/env.js";
import { badRequest } from "../utils/errors.js";
import { resolveClientOrigin } from "../utils/requestOrigin.js";

export default async function walletRoutes(app: FastifyInstance) {
  // POST /api/wallet/fund { amount } — starts a Paystack top-up; wallet is credited by
  // the webhook once payment is verified (routes/payments.ts).
  app.post("/api/wallet/fund", { preHandler: app.authenticate }, async (req, reply) => {
    const body = z
      .object({ amount: z.number().positive(), redirectPath: z.string().optional() })
      .parse(req.body);
    const user = (req as any).currentUser;
    const callbackUrl = new URL(`${resolveClientOrigin(req)}/wallet/callback`);
    if (body.redirectPath) callbackUrl.searchParams.set("next", body.redirectPath);
    const init = await initializeTransaction({
      email: user.email,
      amountKobo: body.amount * 100,
      metadata: { type: "wallet_funding", userId: user._id.toString() },
      callbackUrl: callbackUrl.toString(),
    });
    reply.send({ success: true, authorizationUrl: init.data.authorization_url, reference: init.data.reference });
  });

  // POST /api/wallet/withdraw { amount, bankCode, accountNumber, accountName }
  app.post("/api/wallet/withdraw", { preHandler: app.authenticate }, async (req, reply) => {
    const body = z
      .object({
        amount: z.number().positive(),
        bankCode: z.string().min(1),
        accountNumber: z.string().min(1),
        accountName: z.string().min(1),
      })
      .parse(req.body);
    const user = (req as any).currentUser;

    if (body.amount < env.withdrawalMinAmount) {
      throw badRequest(`Minimum withdrawal amount is ₦${env.withdrawalMinAmount.toLocaleString()}`);
    }
    if (user.wallet.withdrawable + user.wallet.refunded < body.amount) {
      throw badRequest("Insufficient withdrawable balance");
    }
    const existingPending = await WithdrawalRequestModel.exists({ userId: user._id, status: "pending" });
    if (existingPending) {
      throw badRequest("You already have a withdrawal request pending review");
    }

    const request = await WithdrawalRequestModel.create({
      userId: user._id,
      userName: user.name,
      amount: body.amount,
      bankAccount: {
        bankCode: body.bankCode,
        accountNumber: body.accountNumber,
        accountName: body.accountName,
      },
    });
    reply.send({ success: true, requestId: request._id.toString(), status: "pending" });
  });

  app.get("/api/wallet", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    return {
      totalBalance: totalWalletBalance(user.wallet),
      walletBreakdown: walletBreakdownDTO(user.wallet),
    };
  });

  // POST /api/wallet/accept-viewing-terms — records timestamped consent to the viewing
  // deposit terms (non-refundable if the renter inspects and walks away without a
  // valid, documented reason) before they're allowed to pay the deposit. Append-only,
  // same pattern as the occupant onboarding consentHistory.
  app.post("/api/wallet/accept-viewing-terms", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    const { UserModel } = await import("../models/User.js");
    await UserModel.findByIdAndUpdate(user._id, {
      $push: { consentHistory: { items: ["viewing_deposit_terms"], agreedAt: new Date() } },
    });
    reply.send({ success: true });
  });
}
