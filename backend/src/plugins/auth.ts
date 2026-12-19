import fp from "fastify-plugin";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import jwt from "@fastify/jwt";
import { env } from "../config/env.js";
import { UserModel } from "../models/User.js";
import { unauthorized, forbidden, notFound } from "../utils/errors.js";

declare module "@fastify/jwt" {
  interface FastifyJWT {
    // `purpose` is set only on short-lived single-use tickets (e.g. "add-phone"),
    // which must never work as a login session. See routes/auth.ts.
    // `mfa` (batch 16): when a staff member last entered their authenticator code,
    // in epoch seconds. Only staff routes look at it (see requireRole).
    payload: { sub: string; role?: string; tv?: number; purpose?: string; mfa?: number };
    user: { sub: string; role: string; tv: number; purpose?: string; mfa?: number };
  }
}

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    tryAuthenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireRole: (...roles: string[]) => (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export default fp(async function authPlugin(app: FastifyInstance) {
  await app.register(jwt, { secret: env.jwtSecret, sign: { expiresIn: env.jwtExpiresIn } });

  app.decorate("authenticate", async (req: FastifyRequest, _reply: FastifyReply) => {
    try {
      await req.jwtVerify();
    } catch {
      throw unauthorized();
    }
    if (req.user.purpose) throw unauthorized(); // a ticket, not a session
    const user = await UserModel.findById(req.user.sub);
    if (!user) throw unauthorized("Account no longer exists");
    if (user.suspended) throw forbidden("Account suspended");
    if (user.deletedAt) throw forbidden("Account deleted");
    // "Log out of all devices" bumps tokenVersion — every token issued before that
    // stops working immediately, even though it hasn't expired yet.
    if ((req.user.tv ?? 0) !== user.tokenVersion) throw unauthorized("Session expired — please log in again");
    (req as any).currentUser = user;
  });

  // For routes that must work for anonymous visitors too (e.g. the public listing
  // detail page's tiered visibility), but should still populate currentUser when a
  // valid token IS present. Never throws — an invalid/missing/expired token just
  // means currentUser stays unset, same as a logged-out visitor.
  app.decorate("tryAuthenticate", async (req: FastifyRequest, _reply: FastifyReply) => {
    try {
      await req.jwtVerify();
    } catch {
      return;
    }
    if (req.user.purpose) return; // a ticket, not a session
    const user = await UserModel.findById(req.user.sub);
    if (user && !user.suspended && !user.deletedAt && (req.user.tv ?? 0) === user.tokenVersion) {
      (req as any).currentUser = user;
    }
  });

  app.decorate("requireRole", (...roles: string[]) => {
    return async (req: FastifyRequest, _reply: FastifyReply) => {
      if (!roles.includes(req.user.role)) {
        // Renters and posters get a plain 404 for staff routes, so the staff area
        // doesn't advertise itself. Staff without the right role still get 403.
        const isStaff = req.user.role === "admin" || req.user.role === "cs";
        throw isStaff ? forbidden() : notFound();
      }
      // Batch 16: staff two-step sign-in. Every admin/CS route passes through here, so
      // this one check covers the whole staff area. The rest of the app is unaffected.
      // The messages are codes the admin screens look for to show the code prompt.
      const user = (req as any).currentUser;
      if (!user) return;
      if (user.totp?.enabled) {
        const fresh = req.user.mfa && Date.now() / 1000 - req.user.mfa < env.staff2faHours * 3600;
        if (!fresh) throw forbidden("2fa_required");
      } else if (env.requireStaff2fa) {
        throw forbidden("2fa_setup_required");
      }
    };
  });
});
