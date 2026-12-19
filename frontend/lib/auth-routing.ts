import type { AuthResult } from "@/lib/auth-context";

/**
 * Where to go after a login attempt that didn't throw: the phone-code screen, the
 * "add your phone number" screen, or straight to where the user was heading.
 * Shared by email login and Google sign-in so the two can't drift apart.
 */
export function nextStepAfterAuth(result: AuthResult, redirect: string): string {
  if ("phoneRequired" in result) {
    const q = new URLSearchParams({ ticket: result.phoneTicket, email: result.email, redirect });
    return `/add-phone?${q.toString()}`;
  }
  if (result.otpRequired) return verifyPhoneUrl(result, redirect);
  return destinationForRole(result.role, redirect);
}

/**
 * Where a signed-in user should land, given the page they were heading to.
 *
 * The ?redirect= on /login is remembered from whatever page sent them there (often a
 * CS page after a CS session expired), so it can't be trusted to suit whoever signs in
 * next. Each role gets its own home instead of someone else's:
 *   admin   -> /admin   (a /cs/... link becomes the same page under /admin)
 *   cs      -> /cs      (a /admin/... link goes to the CS home)
 *   renters -> the page they wanted, never a staff area
 * Only same-site paths are followed (no //evil.com or https://... redirects).
 */
export function destinationForRole(role: string | undefined, redirect: string): string {
  const safe = redirect.startsWith("/") && !redirect.startsWith("//") && !redirect.startsWith("/\\") ? redirect : "/";
  const path = safe.split(/[?#]/)[0];
  const isCs = path === "/cs" || path.startsWith("/cs/");
  const isAdmin = path === "/admin" || path.startsWith("/admin/");
  const isAuthPage = /^\/(login|register|verify-phone|add-phone)(\/|$)/.test(path);

  if (role === "admin") {
    if (path === "/" || path === "/welcome" || isAuthPage || path === "/cs") return "/admin";
    // Admin has the same support, reports, listings and security pages.
    if (isCs) return "/admin" + safe.slice(3);
    return safe;
  }
  if (role === "cs") {
    if (path === "/" || path === "/welcome" || isAuthPage || isAdmin) return "/cs";
    return safe;
  }
  if (isCs || isAdmin || isAuthPage) return "/";
  return safe;
}

/** The code screen, carrying what it needs to offer "Skip for now". */
export function verifyPhoneUrl(
  r: { userId: string; phone: string; phoneTicket?: string; sendFailed?: boolean },
  redirect: string
): string {
  const q = new URLSearchParams({ userId: r.userId, phone: r.phone, redirect });
  if (r.phoneTicket) q.set("ticket", r.phoneTicket);
  if (r.sendFailed) q.set("sendFailed", "1");
  return `/verify-phone?${q.toString()}`;
}

/** POST /api/auth/add-phone */
export type AddPhoneResult = { otpRequired: true; userId: string; phone: string; phoneTicket?: string; sendFailed?: boolean };
