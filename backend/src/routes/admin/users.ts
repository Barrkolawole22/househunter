import type { FastifyInstance } from "fastify";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { z } from "zod";
import { UserModel } from "../../models/User.js";
import { ListingModel } from "../../models/Listing.js";
import { WatchlistModel } from "../../models/Watchlist.js";
import { toUserDTO, toAdminUserDTO } from "../../utils/dto.js";
import { badRequest, notFound } from "../../utils/errors.js";
import { env } from "../../config/env.js";
import { notify } from "../../services/notificationService.js";
import { sendEmail, phoneReverifyEmail } from "../../services/email.js";
import { adminRefund } from "../../services/adminActions.js";
import { literalContains } from "../../utils/sanitize.js";

export default async function adminUsersRoutes(app: FastifyInstance) {
  const guard = { preHandler: [app.authenticate, app.requireRole("admin")] };

  // GET /api/admin/users
  // Without ?paged=1: the plain list older screens expect (non-admins, newest 1,000).
  // With ?paged=1: { items, total, page, limit, hasMore }, plus
  //   q     name, email or phone
  //   role  renter | occupant | cs | admin | staff (cs + admin)
  //   filter suspended | flagged | locked_credit (has reusable credit) | nin_pending
  app.get("/api/admin/users", guard, async (req) => {
    const q = z
      .object({
        paged: z.enum(["1"]).optional(),
        page: z.coerce.number().int().min(1).max(10_000).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(30),
        q: z.string().max(80).optional(),
        role: z.enum(["renter", "occupant", "cs", "admin", "staff"]).optional(),
        filter: z.enum(["suspended", "flagged", "locked_credit", "nin_pending"]).optional(),
      })
      .parse(req.query);
    if (!q.paged) {
      const users = await UserModel.find({ role: { $ne: "admin" } }).sort({ createdAt: -1 }).limit(1000);
      return users.map(toAdminUserDTO);
    }
    const filter: Record<string, unknown> = { deletedAt: { $exists: false } };
    if (q.role === "staff") filter.role = { $in: ["cs", "admin"] };
    else if (q.role) filter.role = q.role;
    if (q.q?.trim()) {
      const rx = literalContains(q.q);
      filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
    }
    if (q.filter === "suspended") filter.suspended = true;
    if (q.filter === "flagged") filter["flags.0"] = { $exists: true };
    if (q.filter === "locked_credit") filter["wallet.locked_to_reuse"] = { $gt: 0 };
    if (q.filter === "nin_pending") filter["ninVerification.status"] = { $in: ["pending", "failed"] };
    const skip = (q.page - 1) * q.limit;
    const [rows, total] = await Promise.all([
      UserModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(q.limit),
      UserModel.countDocuments(filter),
    ]);
    return {
      items: rows.map((u) => ({ ...toAdminUserDTO(u), twoFactorEnabled: Boolean(u.totp?.enabled) })),
      total,
      page: q.page,
      limit: q.limit,
      hasMore: skip + rows.length < total,
    };
  });

  // POST /api/admin/users/:id/role { role } — make someone staff (cs/admin) or back to
  // a normal account, without running a script on the server (batch 16).
  // Signs them out everywhere (tokenVersion), because the role inside their current
  // login would otherwise stay the old one until it expired.
  app.post("/api/admin/users/:id/role", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { role } = z.object({ role: z.enum(["renter", "cs", "admin"]) }).parse(req.body);
    const admin = (req as any).currentUser;
    if (id === admin._id.toString()) throw badRequest("You can't change your own role. Ask another admin.");
    const user = await UserModel.findById(id);
    if (!user || user.deletedAt) throw notFound("User not found");
    if (user.role === role) return reply.send({ success: true, unchanged: true });
    if (user.role === "admin" && role !== "admin") {
      const otherAdmins = await UserModel.countDocuments({ role: "admin", _id: { $ne: user._id }, deletedAt: { $exists: false }, suspended: { $ne: true } });
      if (otherAdmins === 0) throw badRequest("This is the only admin. Make someone else an admin first.");
    }
    if (role !== "renter" && !user.phoneVerified) {
      throw badRequest("Staff accounts need a verified phone number. Ask them to verify it first.");
    }
    // Staff can't hold listings or applications (see routes/post.ts, routes/listings.ts).
    if (role !== "renter") {
      const activeListing = await ListingModel.exists({ occupantId: user._id, status: { $in: ["pending_review", "live", "flagged"] } });
      if (activeListing) throw badRequest("This person has an active listing. Take it down before making them staff.");
    }
    await UserModel.updateOne({ _id: user._id }, { $set: { role }, $inc: { tokenVersion: 1 } });
    reply.send({ success: true });
  });

  // POST /api/admin/users/:id/nin { decision: "passed" | "failed", note } — a manual
  // NIN decision for when the automatic check is down or got it wrong. The note must
  // say what was checked; it's kept on the account and in the audit log (batch 16).
  app.post("/api/admin/users/:id/nin", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { decision, note } = z
      .object({
        decision: z.enum(["passed", "failed"]),
        note: z.string().trim().min(10, "Say what you checked (at least 10 characters)").max(500),
      })
      .parse(req.body);
    const admin = (req as any).currentUser;
    const user = await UserModel.findById(id);
    if (!user || user.deletedAt) throw notFound("User not found");
    await UserModel.updateOne(
      { _id: user._id },
      {
        $set: {
          ninVerified: decision === "passed",
          "ninVerification.status": decision,
          "ninVerification.provider": "manual",
          "ninVerification.reference": `${admin.name}: ${note}`.slice(0, 500),
          "ninVerification.checkedAt": new Date(),
          ...(decision === "passed" && !user.ninVerification?.matchedName ? { "ninVerification.matchedName": user.name } : {}),
        },
      }
    );
    // Same as an automatic pass: the badge shows on every listing they've posted.
    await ListingModel.updateMany({ occupantId: user._id }, { $set: { "poster.ninVerified": decision === "passed" } });
    reply.send({ success: true });
  });

  // GET /api/admin/users/:id/activity — what this person has live and what they watch.
  app.get("/api/admin/users/:id/activity", guard, async (req) => {
    const { id } = req.params as { id: string };
    if (!/^[a-f0-9]{24}$/i.test(id)) throw notFound("User not found");
    const fields = { title: 1, areaTag: 1, state: 1, price: 1, status: 1 };
    const [live, watched] = await Promise.all([
      ListingModel.find({ occupantId: id, status: "live" }, fields).sort({ createdAt: -1 }).limit(50),
      WatchlistModel.find({ userId: id }, { listingId: 1 }).sort({ createdAt: -1 }).limit(50),
    ]);
    const found = await ListingModel.find({ _id: { $in: watched.map((w) => w.listingId) } }, fields);
    const byId = new Map(found.map((l) => [l._id.toString(), l]));
    const row = (l: any) => ({
      id: l._id.toString(),
      title: l.title,
      area: [l.areaTag, l.state].filter(Boolean).join(", "),
      price: l.price,
      status: l.status,
    });
    return {
      listings: live.map(row),
      // Newest saved first; a listing that no longer exists is skipped.
      watchlist: watched.flatMap((w) => {
        const l = byId.get(w.listingId.toString());
        return l ? [row(l)] : [];
      }),
    };
  });

  // POST /api/admin/users/:id/reverify-phone — asks a customer to confirm their number
  // again (number looks dead, changed hands, etc). Their listings stay live; they
  // can't submit a new one, and pending ones can't be approved, until they verify.
  // The next sign-in also asks for the code. Staff are excluded so a failing SMS
  // provider can never lock the team out.
  app.post("/api/admin/users/:id/reverify-phone", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = await UserModel.findById(id);
    if (!user || user.deletedAt) throw notFound("User not found");
    if (user.role === "admin" || user.role === "cs") throw badRequest("Staff accounts can't be asked to re-verify.");
    if (!user.phoneVerified) throw badRequest("Their phone is already unverified.");
    await UserModel.updateOne({ _id: user._id }, { $set: { phoneVerified: false, phoneOtp: null } });

    await notify({
      userId: user._id,
      type: "phone_reverify",
      title: "Verify your phone number again",
      message: "Open your profile and confirm your number with a new code.",
    });
    const { subject, html } = phoneReverifyEmail({ name: user.name, profileUrl: `${env.frontendUrl}/profile` });
    void sendEmail({ to: user.email, subject, html }).catch((err) => console.error("[reverify] email failed", err));
    reply.send({ success: true });
  });

  // POST /api/admin/users/:id/reset-2fa — turns off another staff member's two-step
  // sign-in (lost phone) and signs them out everywhere. Not for your own account.
  app.post("/api/admin/users/:id/reset-2fa", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const admin = (req as any).currentUser;
    if (id === admin._id.toString()) throw badRequest("Use Security to change your own two-step sign-in.");
    const user = await UserModel.findByIdAndUpdate(id, { $unset: { totp: "" }, $inc: { tokenVersion: 1 } });
    if (!user) throw notFound("User not found");
    reply.send({ success: true });
  });

  // POST /api/admin/users/:id/refund { amount, source, reason } — see adminRefund.
  app.post("/api/admin/users/:id/refund", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = z
      .object({
        amount: z.coerce.number().positive(),
        source: z.enum(["locked_to_reuse", "goodwill"]),
        reason: z.string().trim().min(5, "Give a reason (at least 5 characters)").max(200),
      })
      .parse(req.body);
    const admin = (req as any).currentUser;
    const result = await adminRefund({ userId: id, ...body, staff: admin });
    reply.send({ success: true, amount: result.amount });
  });

  // POST /api/admin/users/:id/suspend
  app.post("/api/admin/users/:id/suspend", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = await UserModel.findByIdAndUpdate(id, { $set: { suspended: true } }, { new: true });
    if (!user) throw notFound("User not found");
    reply.send({ success: true });
  });

  // POST /api/admin/users/:id/reinstate
  app.post("/api/admin/users/:id/reinstate", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = await UserModel.findByIdAndUpdate(id, { $set: { suspended: false } }, { new: true });
    if (!user) throw notFound("User not found");
    reply.send({ success: true });
  });

  // POST /api/admin/users/:id/flag { reason }
  app.post("/api/admin/users/:id/flag", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { reason } = z.object({ reason: z.string().min(1) }).parse(req.body);
    const user = await UserModel.findByIdAndUpdate(id, { $push: { flags: reason } }, { new: true });
    if (!user) throw notFound("User not found");
    reply.send({ success: true });
  });

  // POST /api/admin/users/:id/delete — same anonymize-don't-hard-delete approach as
  // the user's own DELETE /api/auth/account (see routes/auth.ts's docstring on why):
  // this account is referenced by Listing/Application/WalletTransaction records that
  // need to survive for financial audit and other users' history. Same safety guards
  // too — blocked while funds are held or a listing is active, so admin has to resolve
  // those first rather than silently orphaning money or an in-flight listing.
  app.post("/api/admin/users/:id/delete", guard, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = await UserModel.findById(id);
    if (!user) throw notFound("User not found");

    if (user.wallet.held > 0) {
      throw badRequest("This user has funds committed to an active application — resolve it first");
    }
    const activeListing = await ListingModel.exists({
      occupantId: user._id,
      status: { $in: ["pending_review", "live", "flagged"] },
    });
    if (activeListing) {
      throw badRequest("This user has an active listing — take it down first");
    }

    await UserModel.findByIdAndUpdate(id, {
      $set: {
        name: "Deleted user",
        email: `deleted-${user._id}@househunter.invalid`,
        phone: "",
        passwordHash: await bcrypt.hash(crypto.randomUUID(), 10),
        deletedAt: new Date(),
        avatarColor: undefined,
      },
    });
    reply.send({ success: true });
  });
}
