import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { WalletTransactionModel } from "../../models/WalletTransaction.js";
import { WithdrawalRequestModel, OccupantPayoutModel } from "../../models/Misc.js";
import { toTransactionDTO } from "../../utils/dto.js";
import { initiateTransfer, createTransferRecipient } from "../../services/paystack.js";
import { debitWithdrawable, refundFailedWithdrawal } from "../../services/walletService.js";
import { badRequest, notFound } from "../../utils/errors.js";
import { settlePaystackReference } from "../../services/paymentSettlement.js";
import { AdminAuditLogModel } from "../../models/AdminAuditLog.js";
import { UserModel } from "../../models/User.js";

/**
 * Pays an occupant payout exactly once. The status flips to "paid" atomically first,
 * so two clicks (or two admins) can't both credit the wallet; if crediting then fails,
 * the status is put back so it can be retried.
 */
async function payOutOnce(
  id: string,
  condition: Record<string, unknown>,
  extraSet: Record<string, unknown> = {}
) {
  const payout = await OccupantPayoutModel.findOneAndUpdate(
    { _id: id, status: { $ne: "paid" }, ...condition },
    { $set: { status: "paid", ...extraSet } },
    { new: false } // the previous version, so a failure can restore its status
  );
  if (!payout) {
    const existing = await OccupantPayoutModel.findById(id);
    if (!existing) throw notFound("Occupant payout not found");
    if (existing.status === "paid") throw badRequest("Already paid");
    throw badRequest("Both renter confirmations are required before releasing this payout");
  }
  try {
    const occupant = await UserModel.findByIdAndUpdate(
      payout.occupantId,
      { $inc: { "wallet.withdrawable": payout.amount } },
      { new: true }
    );
    if (!occupant) throw notFound("Occupant not found");
    await WalletTransactionModel.create({
      userId: payout.occupantId,
      userName: occupant.name,
      type: "occupant_incentive",
      listingId: payout.listingId,
      listingTitle: payout.listingTitle,
      applicationId: payout.applicationId,
      amount: payout.amount,
      state: "withdrawable",
    });
  } catch (err) {
    await OccupantPayoutModel.updateOne({ _id: id, status: "paid" }, { $set: { status: payout.status } });
    throw err;
  }
}

export default async function adminPaymentsRoutes(app: FastifyInstance) {
  const guard = { preHandler: [app.authenticate, app.requireRole("admin")] };

  const ledgerQuery = z.object({
    paged: z.enum(["1"]).optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    type: z.string().max(40).optional(),
    q: z.string().max(80).optional(), // user name
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  });
  function ledgerFilter(q: z.infer<typeof ledgerQuery>) {
    const filter: Record<string, unknown> = {};
    if (q.type) filter.type = q.type;
    if (q.q?.trim()) filter.userName = { $regex: q.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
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
    return filter;
  }

  // GET /api/admin/payments/ledger
  // Without ?paged=1: the newest 500 rows as a plain list (what older screens expect).
  // With ?paged=1: { items, total, page, limit, hasMore }, filterable by type, user
  // name (q) and date range (from/to, YYYY-MM-DD).
  app.get("/api/admin/payments/ledger", guard, async (req) => {
    const q = ledgerQuery.parse(req.query);
    const filter = ledgerFilter(q);
    if (!q.paged) {
      const transactions = await WalletTransactionModel.find(filter).sort({ createdAt: -1 }).limit(500);
      return transactions.map(toTransactionDTO);
    }
    const skip = (q.page - 1) * q.limit;
    const [rows, total] = await Promise.all([
      WalletTransactionModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(q.limit),
      WalletTransactionModel.countDocuments(filter),
    ]);
    return { items: rows.map(toTransactionDTO), total, page: q.page, limit: q.limit, hasMore: skip + rows.length < total };
  });

  // GET /api/admin/payments/ledger.csv?from=&to=&type=&q= — for accounting. Same
  // filters as the ledger. Capped at 50,000 rows per file; narrow the dates for more.
  // GETs aren't covered by the audit hook, so exports are logged here explicitly:
  // a file of everyone's payments leaving the system should leave a trace.
  app.get("/api/admin/payments/ledger.csv", guard, async (req, reply) => {
    const q = ledgerQuery.parse(req.query);
    const rows = await WalletTransactionModel.find(ledgerFilter(q)).sort({ createdAt: 1 }).limit(50_000).lean();
    const cell = (v: unknown) => {
      let s = v === undefined || v === null ? "" : String(v);
      // Stop spreadsheet formula injection in text (a user named "=HYPERLINK(...)"), but
      // leave real numbers alone so negative amounts still add up.
      if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = ["Date (UTC)", "Transaction ID", "User", "User ID", "Type", "Amount (NGN)", "State", "Listing", "Paystack reference"];
    const lines = [header.join(",")];
    for (const r of rows) {
      lines.push(
        [r.createdAt?.toISOString(), r._id, r.userName, r.userId, r.type, r.amount, r.state, r.listingTitle, r.paystackRef]
          .map(cell)
          .join(",")
      );
    }
    const admin = (req as any).currentUser;
    await AdminAuditLogModel.create({
      adminId: admin._id,
      adminName: admin.name,
      method: "GET",
      path: req.url,
      statusCode: 200,
      body: { export: "ledger.csv", rows: rows.length },
    }).catch(() => {});
    const stamp = new Date().toISOString().slice(0, 10);
    reply
      .header("Content-Type", "text/csv; charset=utf-8")
      .header("Content-Disposition", `attachment; filename="goodneighbour-ledger-${stamp}.csv"`)
      .send("\uFEFF" + lines.join("\r\n") + "\r\n");
  });

  // POST /api/admin/payments/recheck { reference } — refund policy section 9: "a payment
  // went through but my wallet wasn't credited". Asks Paystack directly (the reference
  // alone proves nothing) and credits it exactly as the webhook would. Safe to repeat:
  // an already-credited reference is reported, not paid twice.
  app.post("/api/admin/payments/recheck", guard, async (req, reply) => {
    const { reference } = z.object({ reference: z.string().trim().min(4).max(100) }).parse(req.body);
    let result;
    try {
      result = await settlePaystackReference(reference);
    } catch {
      throw badRequest("Paystack couldn't find that reference. Check it and try again.");
    }
    if (!result.settled) return reply.send({ success: false, reason: result.reason });
    reply.send({ success: true, alreadyProcessed: result.alreadyProcessed, type: result.type });
  });

  // GET /api/admin/payments/withdrawals?status=pending
  app.get("/api/admin/payments/withdrawals", guard, async (req) => {
    const { status } = z
      .object({ status: z.enum(["pending", "approved", "rejected", "paid"]).default("pending") })
      .parse(req.query);
    const requests = await WithdrawalRequestModel.find({ status }).sort({ createdAt: 1 });
    return requests.map((r) => ({
      id: r._id.toString(),
      userName: r.userName,
      reason: r.reason,
      amount: r.amount,
      bankAccount: r.bankAccount,
      status: r.status,
      dateLabel: r.createdAt.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
      reviewedByName: r.reviewedByName,
      reviewedAt: r.reviewedAt?.toISOString(),
      rejectionReason: r.rejectionReason,
    }));
  });

  // POST /api/admin/payments/withdrawals/:id/approve — debits wallet, triggers Paystack payout.
  app.post("/api/admin/payments/withdrawals/:id/approve", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const admin = (req as any).currentUser;
    // Claim the request atomically: of two clicks (or two admins), only one gets past
    // this line. Before, both could pass a status check and debit + pay out twice.
    const request = await WithdrawalRequestModel.findOneAndUpdate(
      { _id: id, status: "pending" },
      { $set: { status: "approved", reviewedBy: admin._id, reviewedByName: admin.name, reviewedAt: new Date() } },
      { new: true }
    );
    if (!request) {
      if (!(await WithdrawalRequestModel.exists({ _id: id }))) throw notFound("Withdrawal request not found");
      throw badRequest("Withdrawal request already actioned");
    }
    try {
      await debitWithdrawable(request.userId, request.amount);
    } catch (err) {
      // Not enough balance (or the user is gone): put it back in the queue untouched.
      await WithdrawalRequestModel.updateOne(
        { _id: request._id, status: "approved" },
        { $set: { status: "pending" }, $unset: { reviewedBy: "", reviewedByName: "", reviewedAt: "" } }
      );
      throw err;
    }

    try {
      const recipient = await createTransferRecipient({
        name: request.bankAccount.accountName,
        accountNumber: request.bankAccount.accountNumber,
        bankCode: request.bankAccount.bankCode,
      });
      const transfer = await initiateTransfer({
        amountKobo: request.amount * 100,
        recipientCode: recipient.data.recipient_code,
        reason: "GoodNeighbour wallet withdrawal",
      });
      request.status = "paid";
      request.paystackTransferRef = transfer.data.reference;
      await request.save();
    } catch (err) {
      // Payout failed after debit — refund and mark rejected so it doesn't vanish silently.
      await refundFailedWithdrawal(request.userId, request.amount);
      // A closed account can't ask again, so its refund stays in the queue to retry.
      request.status = request.reason === "account_closure" ? "pending" : "rejected";
      await request.save();
      throw err;
    }

    reply.send({ success: true, status: request.status });
  });

  // POST /api/admin/payments/withdrawals/:id/reject { reason }
  app.post("/api/admin/payments/withdrawals/:id/reject", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { reason } = z.object({ reason: z.string().min(1) }).parse(req.body ?? {});
    const admin = (req as any).currentUser;
    if (await WithdrawalRequestModel.exists({ _id: id, reason: "account_closure" })) {
      throw badRequest("This is money owed on a closed account, so it can't be rejected.");
    }
    const request = await WithdrawalRequestModel.findOneAndUpdate(
      { _id: id, status: "pending" },
      {
        $set: {
          status: "rejected",
          reviewedBy: admin._id,
          reviewedByName: admin.name,
          reviewedAt: new Date(),
          rejectionReason: reason,
        },
      },
      { new: true }
    );
    if (!request) {
      if (!(await WithdrawalRequestModel.exists({ _id: id }))) throw notFound("Withdrawal request not found");
      throw badRequest("Withdrawal request already actioned");
    }
    reply.send({ success: true });
  });

  // GET /api/admin/payments/occupant-payouts — held incentive payments + confirmation status (doc §10).
  app.get("/api/admin/payments/occupant-payouts", guard, async (req) => {
    const { status } = z
      .object({ status: z.enum(["held", "payable", "paid"]).optional() })
      .parse(req.query);
    const payouts = await OccupantPayoutModel.find(status ? { status } : {}).sort({ createdAt: -1 });
    return payouts.map((p) => ({
      id: p._id.toString(),
      occupantName: p.occupantName,
      listingTitle: p.listingTitle,
      amount: p.amount,
      landlordIntroConfirmed: p.landlordIntroConfirmed,
      handoverSupportConfirmed: p.handoverSupportConfirmed,
      status: p.status,
      appealStatus: p.appealStatus,
      appealNote: p.appealNote,
    }));
  });

  // POST /api/admin/payments/occupant-payouts/:id/release — pays out once both renter
  // confirmations are recorded (doc §10).
  app.post("/api/admin/payments/occupant-payouts/:id/release", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    await payOutOnce(id, { landlordIntroConfirmed: true, handoverSupportConfirmed: true });
    reply.send({ success: true });
  });

  // POST /api/admin/payments/occupant-payouts/:id/override-release { reason } — B2:
  // releases a payout even without both renter confirmations, for cases where an
  // occupant has appealed and admin review finds the renter is withholding confirmation
  // without a documented reason. `reason` is mandatory and stored as a permanent audit
  // trail (adminOverrideReason/adminOverrideBy) — this bypasses the renter's say-so, so
  // it must never be a silent action.
  app.post("/api/admin/payments/occupant-payouts/:id/override-release", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { reason } = z.object({ reason: z.string().min(1) }).parse(req.body);
    const admin = (req as any).currentUser;
    await payOutOnce(id, {}, { appealStatus: "resolved", adminOverrideReason: reason, adminOverrideBy: admin._id });
    reply.send({ success: true });
  });
}
