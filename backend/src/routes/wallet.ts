import { requireVerifiedPhone } from "../utils/requirePhone.js";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { WithdrawalRequestModel } from "../models/Misc.js";
import { UserModel, walletBreakdownDTO, totalWalletBalance } from "../models/User.js";
import { initializeTransaction, listBanks, resolveAccountName } from "../services/paystack.js";
import { env } from "../config/env.js";
import { badRequest, HttpError } from "../utils/errors.js";
import { resolveClientOrigin } from "../utils/requestOrigin.js";

let banks: { at: number; list: { name: string; code: string }[] } | undefined;

export default async function walletRoutes(app: FastifyInstance) {
  // POST /api/wallet/fund { amount } — starts a Paystack top-up; wallet is credited by
  // the webhook once payment is verified (routes/payments.ts).
  app.post("/api/wallet/fund", { preHandler: app.authenticate }, async (req, reply) => {
    const body = z
      .object({ amount: z.number().positive(), redirectPath: z.string().optional() })
      .parse(req.body);
    const user = (req as any).currentUser;
    requireVerifiedPhone(user);
    // Refunds need somewhere to go, so the account is linked before money comes in.
    if (!user.bankAccount) throw new HttpError(403, "Link your bank account before adding money.");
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

  app.get("/api/wallet/banks", { preHandler: app.authenticate }, async () => {
    if (!banks || Date.now() - banks.at > 86_400_000) banks = { at: Date.now(), list: await listBanks() };
    return banks.list;
  });

  // PUT /api/wallet/bank-account { bankCode, accountNumber }. The name is looked up.
  app.put("/api/wallet/bank-account", { preHandler: app.authenticate }, async (req, reply) => {
    const body = z
      .object({ bankCode: z.string().min(1).max(20), accountNumber: z.string().regex(/^\d{10}$/, "Enter the 10-digit account number") })
      .parse(req.body);
    const user = (req as any).currentUser;
    if (!banks) banks = { at: Date.now(), list: await listBanks() };
    const bank = banks.list.find((b) => b.code === body.bankCode);
    if (!bank) throw badRequest("Choose a bank from the list");
    const accountName = await resolveAccountName(body.accountNumber, body.bankCode);
    if (!accountName) throw badRequest("No account found with that number at this bank");
    const bankAccount = { bankCode: bank.code, bankName: bank.name, accountNumber: body.accountNumber, accountName };
    await UserModel.updateOne({ _id: user._id }, { $set: { bankAccount } });
    reply.send({ success: true, bankAccount });
  });

  // POST /api/wallet/withdraw { amount }. Paid to the linked bank account.
  app.post("/api/wallet/withdraw", { preHandler: app.authenticate }, async (req, reply) => {
    const body = z.object({ amount: z.number().positive() }).parse(req.body);
    const user = (req as any).currentUser;
    requireVerifiedPhone(user);

    if (!user.bankAccount) throw badRequest("Link your bank account first");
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
        bankCode: user.bankAccount.bankCode,
        accountNumber: user.bankAccount.accountNumber,
        accountName: user.bankAccount.accountName,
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
