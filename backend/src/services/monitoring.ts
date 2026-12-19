import * as Sentry from "@sentry/node";
import { env } from "../config/env.js";

/**
 * Error monitoring. Off unless SENTRY_DSN is set, in which case 5xx errors, failed
 * scheduled jobs and crashes are reported with the request that caused them.
 *
 * Only manual capture is used (no auto-instrumentation), so this works without the
 * `--import` preload Sentry's tracing needs, and adds no overhead when it's off.
 * Request bodies are never attached: they carry passwords, OTPs and bank details.
 */
let enabled = false;

export function initMonitoring() {
  if (!env.sentryDsn) return;
  Sentry.init({
    dsn: env.sentryDsn,
    environment: env.sentryEnvironment,
    tracesSampleRate: 0,
  });
  enabled = true;
  console.log("[monitoring] Sentry enabled");
}

export function captureError(
  err: unknown,
  context?: { method?: string; url?: string; userId?: string; job?: string }
) {
  if (!enabled) return;
  Sentry.withScope((scope) => {
    if (context?.userId) scope.setUser({ id: context.userId });
    if (context?.job) scope.setTag("job", context.job);
    if (context?.method) scope.setTag("method", context.method);
    // Path only: query strings can carry payment references and tokens.
    if (context?.url) scope.setTag("route", context.url.split("?")[0]);
    Sentry.captureException(err);
  });
}

export async function flushMonitoring(timeoutMs = 2000) {
  if (enabled) await Sentry.flush(timeoutMs).catch(() => undefined);
}
