/**
 * Which address serves which page (batch 24).
 *
 * Pages link to each other with plain paths (/login, /fees, /browse). Which address a
 * path is served from is decided HERE, from the address the visitor actually used, so
 * nothing is tied to one domain name:
 *
 *   example.com       homepage and public pages
 *   app.example.com   the app (browse, post, wallet, /admin, /cs)
 *   www.example.com   -> example.com
 *
 * Any other address (localhost:3000, 192.168.x.x, *.vercel.app, *.onrender.com) keeps
 * everything on that one address, so a preview deployment works before any domain is set
 * up. To force that on some other address (say a staging subdomain), set
 * NEXT_PUBLIC_SPLIT_DOMAINS=off.
 */

/** Public pages that live on the homepage address. Matched as a path or a path prefix. */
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

/** Linked from emails, which mail providers open without following redirects: work on both. */
export const BOTH_HOSTS_PATHS = ["/unsubscribe", "/support/ticket"];

/**
 * A link into the app. "/" is the app's home feed, but on the homepage address "/" is the
 * homepage, so the feed is reached through /browse (the proxy sends it to the right place).
 */
export const appHref = (path: string) => (path === "/" || path.startsWith("/?") ? `/browse${path.slice(1)}` : path);

/** The marketing homepage. */
export const homeHref = "/welcome";

export type HostKind = "site" | "app" | "www" | "other";
export interface HostInfo {
  kind: HostKind;
  /** Where the homepage is (with port, if any). */
  siteHost: string;
  /** Where the app is (with port, if any). */
  appHost: string;
}

const PLATFORM_SUFFIXES = [
  ".vercel.app",
  ".onrender.com",
  ".netlify.app",
  ".pages.dev",
  ".github.io",
  ".railway.app",
  ".fly.dev",
  ".ngrok-free.app",
  ".ngrok.io",
  ".trycloudflare.com",
  ".local",
  ".localhost",
];

/** Works out what kind of address this is. Anything that isn't a real domain of yours is "other". */
export function classifyHost(rawHost: string): HostInfo {
  const host = rawHost.trim().toLowerCase();
  const other: HostInfo = { kind: "other", siteHost: host, appHost: host };
  if (!host || host.startsWith("[") || process.env.NEXT_PUBLIC_SPLIT_DOMAINS === "off") return other;
  const colon = host.lastIndexOf(":");
  const hostname = colon >= 0 ? host.slice(0, colon) : host;
  const port = colon >= 0 ? host.slice(colon) : "";
  if (!hostname.includes(".")) return other; // localhost, intranet names
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return other; // 192.168.1.124
  if (PLATFORM_SUFFIXES.some((s) => hostname.endsWith(s))) return other;
  let kind: HostKind = "site";
  let apex = hostname;
  if (hostname.startsWith("app.")) {
    kind = "app";
    apex = hostname.slice(4);
  } else if (hostname.startsWith("www.")) {
    kind = "www";
    apex = hostname.slice(4);
  }
  if (!apex.includes(".")) return other; // app.localhost
  return { kind, siteHost: apex + port, appHost: `app.${apex}${port}` };
}

export type Route =
  | { action: "next" }
  | { action: "rewrite"; path: string }
  | { action: "redirect"; to: string; status: 307 | 308 };

const under = (path: string, list: string[]) => list.some((p) => path === p || path.startsWith(p + "/"));

/** What to do with a request. Kept free of Next.js so it can be tested on its own. */
export function routeFor(rawHost: string, pathname: string, search: string, proto: "http:" | "https:"): Route {
  const h = classifyHost(rawHost);
  const url = (host: string, path: string) => `${proto}//${host}${path}${search}`;

  // "Browse homes": the app's home feed, wherever the link was clicked.
  if (pathname === "/browse") {
    return h.kind === "site" || h.kind === "www"
      ? { action: "redirect", to: url(h.appHost, "/"), status: 307 }
      : { action: "redirect", to: `/${search}`, status: 307 };
  }
  if (h.kind === "other") return { action: "next" };
  if (h.kind === "www") return { action: "redirect", to: url(h.siteHost, pathname), status: 308 };

  if (h.kind === "site") {
    if (pathname === "/") return { action: "rewrite", path: `/welcome${search}` };
    if (pathname === "/welcome") return { action: "redirect", to: url(h.siteHost, "/"), status: 308 };
    if (under(pathname, MARKETING_PATHS) || under(pathname, BOTH_HOSTS_PATHS)) return { action: "next" };
    // Everything else is the app. 307 (not cached forever) while the setup settles.
    return { action: "redirect", to: url(h.appHost, pathname), status: 307 };
  }

  // The app address.
  if (pathname === "/welcome") return { action: "redirect", to: url(h.siteHost, "/"), status: 307 };
  if (pathname !== "/welcome/search" && under(pathname, MARKETING_PATHS) && !under(pathname, BOTH_HOSTS_PATHS)) {
    return { action: "redirect", to: url(h.siteHost, pathname), status: 307 };
  }
  return { action: "next" };
}
