/**
 * Two addresses, one Next.js app (batch 22):
 *   NEXT_PUBLIC_SITE_URL = https://househunter.ng       homepage + public pages
 *   NEXT_PUBLIC_APP_URL  = https://app.househunter.ng   the app (browse, post, wallet, staff)
 * proxy.ts sends each request to the right one. When either is unset (your laptop),
 * everything stays on one address exactly as before: /welcome is the homepage, / is the app.
 */
const clean = (u?: string) => (u ? u.trim().replace(/\/+$/, "") : "");

export const SITE_URL = clean(process.env.NEXT_PUBLIC_SITE_URL);
export const APP_URL = clean(process.env.NEXT_PUBLIC_APP_URL);
export const SPLIT_HOSTS = Boolean(SITE_URL && APP_URL && SITE_URL !== APP_URL);

/** A link into the app, from anywhere (absolute when the site is split). */
export const appHref = (path: string) => (SPLIT_HOSTS ? APP_URL + path : path);

/** The marketing homepage. */
export const homeHref = SPLIT_HOSTS ? SITE_URL + "/" : "/welcome";

/**
 * Public pages that live on the homepage address. Matched as a path or a path prefix.
 * /welcome/search is the homepage search form's handler.
 */
export const MARKETING_PATHS = [
  "/welcome",
  "/how-it-works",
  "/fees",
  "/contact",
  "/community-guidelines",
  "/terms",
  "/privacy",
  "/refund-policy",
];

/**
 * Pages emailed to people that must work on BOTH addresses without a redirect: the
 * backend builds these links from FRONTEND_URL (the app address), and mail providers'
 * one-click unsubscribe POST doesn't follow redirects.
 */
export const BOTH_HOSTS_PATHS = ["/unsubscribe", "/support/ticket"];
