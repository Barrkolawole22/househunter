import type { FastifyRequest } from "fastify";
import { env } from "../config/env.js";

/**
 * Picks the origin to redirect back to after an external payment (Paystack) completes.
 *
 * Using env.frontendUrl unconditionally here was a real bug: in dev, someone browsing
 * via the LAN IP (http://192.168.1.124:3000) would authenticate there — their JWT
 * lives in that origin's localStorage — but Paystack's callback_url was always built
 * from env.frontendUrl, which might be set to a DIFFERENT origin (e.g. localhost) for
 * email links. The payment would complete fine, but landing back on a different
 * origin means no auth token exists there, so the page bounces to /login as if signed
 * out — even though nothing was actually wrong with their session.
 *
 * This reads the request's own Origin header and only trusts it if it's one of the
 * origins CORS already allows (same allowlist as server.ts) — so the callback always
 * returns to wherever the user actually started, and a forged Origin header can't
 * redirect a payment callback somewhere attacker-controlled.
 */
export function resolveClientOrigin(req: FastifyRequest): string {
  const origin = req.headers.origin;
  if (!origin) return env.frontendUrl;

  const isAllowed =
    env.allowedOrigins.includes(origin) ||
    (env.nodeEnv !== "production" && env.devLanOriginPattern.test(origin));

  return isAllowed ? origin : env.frontendUrl;
}
