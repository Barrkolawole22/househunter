import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import { env } from "./config/env.js";
import { connectDb } from "./db/connection.js";
import authPlugin from "./plugins/auth.js";
import privateUploadsPlugin from "./plugins/privateUploads.js";
import { HttpError } from "./utils/errors.js";
import { startChatEventStream, stopChatEventStream, chatEventsShared } from "./services/chatEvents.js";
import { startScheduledJobs } from "./jobs/scheduledJobs.js";
import { repairListings } from "./services/dataRepair.js";
import { UPLOAD_ROOT, assertStorageConfigured } from "./services/fileStorage.js";
import { initMonitoring, captureError, flushMonitoring } from "./services/monitoring.js";
import mongoose from "mongoose";

import authRoutes from "./routes/auth.js";
import listingsRoutes from "./routes/listings.js";
import applicationsRoutes from "./routes/applications.js";
import inspectionsRoutes from "./routes/inspections.js";
import usersRoutes from "./routes/users.js";
import messagesRoutes from "./routes/messages.js";
import activityRoutes from "./routes/activity.js";
import postRoutes from "./routes/post.js";
import notificationRoutes from "./routes/notifications.js";
import watchlistRoutes from "./routes/watchlist.js";
import walletRoutes from "./routes/wallet.js";
import paymentsRoutes from "./routes/payments.js";
import supportRoutes from "./routes/support.js";
import fileRoutes from "./routes/files.js";
import savedSearchRoutes from "./routes/savedSearches.js";
import pushRoutes from "./routes/push.js";
import referralRoutes from "./routes/referrals.js";
import configRoutes from "./routes/config.js";
import twoFactorRoutes from "./routes/twoFactor.js";

import adminDashboardRoutes from "./routes/admin/dashboard.js";
import adminListingsRoutes from "./routes/admin/listings.js";
import adminDisputesRoutes from "./routes/admin/disputes.js";
import adminPaymentsRoutes from "./routes/admin/payments.js";
import adminUsersRoutes from "./routes/admin/users.js";
import adminLifecycleRoutes from "./routes/admin/lifecycle.js";
import adminSupportRoutes from "./routes/admin/support.js";
import adminAuditRoutes from "./routes/admin/audit.js";
import adminReportsRoutes from "./routes/admin/reports.js";
import adminMarketingRoutes from "./routes/admin/marketing.js";
import adminRevenueRoutes from "./routes/admin/revenue.js";
import marketingRoutes from "./routes/marketing.js";
import { startMarketingSender } from "./services/marketing.js";

/** Batch 16: the audit log keeps what was done, never secrets typed into a form. */
function redactForAudit(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(body)) {
    // Exact names for codes/PINs (so "reasonCode" stays visible); anything password-,
    // secret- or token-like, and bank account numbers, by substring.
    const secret = /^(code|otp|pin|totp)$/i.test(k) || /password|secret|token|accountnumber/i.test(k);
    out[k] = secret ? "[hidden]" : v;
  }
  return out;
}

async function main() {
  initMonitoring();
  assertStorageConfigured();
  await connectDb();

  const app = Fastify({ logger: true });

  // Capture the raw body so the Paystack webhook route can verify the HMAC signature
  // against the exact bytes received (JSON.stringify(parsed) is not guaranteed to match).
  app.addContentTypeParser(
    "application/json",
    { parseAs: "string" },
    (req, body, done) => {
      (req as any).rawBody = body;
      try {
        done(null, body.length ? JSON.parse(body as string) : {});
      } catch (err) {
        done(err as Error, undefined);
      }
    }
  );

  await app.register(helmet, {
    global: true,
    // Helmet's default CORP is "same-origin", which makes browsers refuse
    // <img src="http://host:4000/uploads/..."> embedded on the :3000 frontend.
    crossOriginResourcePolicy: { policy: "cross-origin" },
  });
  await app.register(rateLimit, {
    global: true,
    max: 100,
    timeWindow: "1 minute",
    // Per-route overrides (login, register, OTP, password reset) are set on those
    // routes directly in routes/auth.ts — tighter than this general default, since
    // those are the endpoints worth throttling hardest against brute-forcing.
  });
  await app.register(cors, {
    // In dev, also allow any private-LAN origin so the IP link works.
    origin:
      env.nodeEnv === "production"
        ? env.allowedOrigins
        : [...env.allowedOrigins, env.devLanOriginPattern],
    // @fastify/cors's own default is only GET,HEAD,POST (not PATCH/PUT/DELETE) — that
    // silently CORS-blocked every PATCH/PUT/DELETE route (profile update, listing
    // edits, photo removal, block/unblock, etc.) with no server-side error at all,
    // since the browser refuses the request before it's even sent.
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
  });
  await app.register(multipart, { limits: { fileSize: 100 * 1024 * 1024 } }); // 100MB ceiling; per-type caps enforced in each route
  await app.register(fastifyStatic, { root: UPLOAD_ROOT, prefix: "/uploads/" });
  await app.register(authPlugin);
  // Must come after authPlugin (it calls app.authenticate). Gates
  // uploads/tenancy-agreements and uploads/dispute-evidence, which the fastifyStatic
  // registration above would otherwise serve to anyone holding the URL.
  await app.register(privateUploadsPlugin);

  // A-fix: full admin action audit log (doc §9) — every non-GET /api/admin/** request
  // that completed (any status), logged with who/what/when/outcome. A hook rather than
  // per-route instrumentation, so no future admin route can be added without being
  // covered.
  app.addHook("onResponse", async (req, reply) => {
    if (!req.url.startsWith("/api/admin/") || req.method === "GET") return;
    // Read-only POSTs that change nothing (the marketing editor previews as you type).
    if (req.url.startsWith("/api/admin/marketing/preview")) return;
    const admin = (req as any).currentUser;
    if (!admin) return; // failed auth before reaching a handler — nothing to attribute
    try {
      const { AdminAuditLogModel } = await import("./models/AdminAuditLog.js");
      await AdminAuditLogModel.create({
        adminId: admin._id,
        adminName: admin.name,
        method: req.method,
        path: req.url,
        statusCode: reply.statusCode,
        body: req.body && typeof req.body === "object" ? redactForAudit(req.body as Record<string, unknown>) : undefined,
      });
    } catch (err) {
      console.error("[audit log] failed to record admin action", err);
    }
  });

  app.setErrorHandler((error, _req, reply) => {
    if (error instanceof HttpError) {
      return reply.code(error.statusCode).send({ error: error.message });
    }
    if ((error as any).issues) {
      // zod validation error
      // A check with its own wording (e.g. "Enter a valid phone number...") is shown
      // as the error; zod's generic messages stay behind "Validation failed".
      const custom = (error as any).issues.find((i: { code: string }) => i.code === "custom");
      return reply
        .code(400)
        .send({ error: custom?.message ?? "Validation failed", details: (error as any).issues });
    }
    if ((error as any).code === 11000) {
      // MongoDB duplicate-key error — the application-level uniqueness checks (e.g.
      // phone/email in routes/auth.ts) catch this in the common case with a clean
      // message, but two near-simultaneous requests can both pass that check before
      // either write lands; this is the fallback for that race, so it's never a raw
      // 500. keyValue holds the field that collided, e.g. { phone: "+234..." }.
      const field = Object.keys((error as any).keyValue ?? {})[0];
      return reply.code(409).send({
        error: field ? `That ${field} is already in use by another account` : "This value is already in use",
      });
    }
    app.log.error(error);
    captureError(error, {
      method: _req.method,
      url: _req.url,
      userId: (_req as any).currentUser?._id?.toString(),
    });
    reply.code(500).send({ error: "Internal server error" });
  });

  // Reports the database too, so a load balancer or uptime monitor takes the
  // instance out of rotation when Mongo is unreachable instead of seeing "ok".
  app.get("/health", async (_req, reply) => {
    const dbUp = mongoose.connection.readyState === 1;
    reply.code(dbUp ? 200 : 503).send({
      ok: dbUp,
      db: dbUp ? "up" : "down",
      // "shared": live chat reaches users on every backend process. "local": only this one.
      chat: chatEventsShared() ? "shared" : "local",
    });
  });

  await app.register(authRoutes);
  await app.register(listingsRoutes);
  await app.register(applicationsRoutes);
  await app.register(inspectionsRoutes);
  await app.register(usersRoutes);
  await app.register(messagesRoutes);
  await app.register(activityRoutes);
  await app.register(postRoutes);
  await app.register(notificationRoutes);
  await app.register(watchlistRoutes);
  await app.register(walletRoutes);
  await app.register(paymentsRoutes);
  await app.register(supportRoutes);
  await app.register(fileRoutes);
  await app.register(savedSearchRoutes);
  await app.register(configRoutes);
  await app.register(pushRoutes);
  await app.register(referralRoutes);
  await app.register(twoFactorRoutes);

  await app.register(adminDashboardRoutes);
  await app.register(adminListingsRoutes);
  await app.register(adminDisputesRoutes);
  await app.register(adminPaymentsRoutes);
  await app.register(adminUsersRoutes);
  await app.register(adminLifecycleRoutes);
  await app.register(adminSupportRoutes);
  await app.register(adminAuditRoutes);
  await app.register(adminReportsRoutes);
  await app.register(adminMarketingRoutes);
  await app.register(adminRevenueRoutes);
  await app.register(marketingRoutes);

  void startChatEventStream();

  // With several backend processes, every one would run every cron job: duplicate
  // reminders, emails and payouts. Set RUN_SCHEDULED_JOBS=false on all but one.
  if (env.runScheduledJobs) {
    startScheduledJobs();
    void repairListings().catch((err) => captureError(err, { job: "repair listings" }));
    // Batch 17: sends marketing emails a few at a time; resumes after restarts.
    startMarketingSender((userId) => app.jwt.sign({ sub: userId, purpose: "unsubscribe" }, { expiresIn: "3650d" }));
  }
  else console.log("[jobs] RUN_SCHEDULED_JOBS=false, scheduled jobs run on another process");

  await app.listen({ port: env.port, host: "0.0.0.0" });
  console.log(`[server] listening on :${env.port}`);

  // Graceful shutdown: hosts (Docker, Render, Railway, systemd) send SIGTERM on every
  // deploy. Stop taking new requests, let in-flight ones finish (a wallet transaction
  // half-way through included), then close the database connection.
  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[server] ${signal} received, shutting down`);
    const force = setTimeout(() => process.exit(1), 15_000);
    force.unref();
    try {
      await stopChatEventStream(); // closes open chat streams so app.close() isn't held up
      await app.close();
      await mongoose.disconnect();
      await flushMonitoring();
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

process.on("unhandledRejection", (reason) => {
  console.error("[server] unhandled rejection", reason);
  captureError(reason);
});

main().catch(async (err) => {
  console.error(err);
  captureError(err);
  await flushMonitoring();
  process.exit(1);
});
