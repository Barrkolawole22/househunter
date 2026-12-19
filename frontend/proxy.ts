import { NextResponse, type NextRequest } from "next/server";
import { SITE_URL, APP_URL, SPLIT_HOSTS, MARKETING_PATHS, BOTH_HOSTS_PATHS } from "@/lib/hosts";

/**
 * Batch 22: househunter.ng serves the homepage and public pages; app.househunter.ng
 * serves the app. One deployment answers both addresses; this decides which page each
 * request gets. Any other address (localhost, a preview URL) is left alone.
 *
 *   househunter.ng/              -> the homepage (/welcome, address bar stays "/")
 *   househunter.ng/fees, /terms  -> served here
 *   househunter.ng/login, /admin -> app.househunter.ng/login, /admin
 *   www.househunter.ng/...       -> househunter.ng/...
 *   app.househunter.ng/          -> the app's home feed
 *   app.househunter.ng/fees      -> househunter.ng/fees
 *   /unsubscribe, /support/ticket/... work on both (they're in emails)
 */
const hostOf = (url: string) => {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return "";
  }
};
const SITE_HOST = hostOf(SITE_URL);
const APP_HOST = hostOf(APP_URL);

const under = (path: string, list: string[]) => list.some((p) => path === p || path.startsWith(p + "/"));

export function proxy(req: NextRequest) {
  if (!SPLIT_HOSTS) return NextResponse.next();
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(",")[0].trim().toLowerCase();
  const { pathname, search } = req.nextUrl;

  // www -> bare domain.
  if (SITE_HOST && host === `www.${SITE_HOST}`) {
    return NextResponse.redirect(`${SITE_URL}${pathname}${search}`, 308);
  }

  if (host === SITE_HOST) {
    if (pathname === "/") return NextResponse.rewrite(new URL(`/welcome${search}`, req.url));
    if (pathname === "/welcome") return NextResponse.redirect(`${SITE_URL}/${search}`, 308);
    if (under(pathname, MARKETING_PATHS) || under(pathname, BOTH_HOSTS_PATHS)) return NextResponse.next();
    // Everything else is the app. 307 (not cached forever) while the setup settles.
    return NextResponse.redirect(`${APP_URL}${pathname}${search}`, 307);
  }

  if (host === APP_HOST) {
    if (pathname === "/welcome") return NextResponse.redirect(`${SITE_URL}/${search}`, 307);
    if (pathname !== "/welcome/search" && under(pathname, MARKETING_PATHS) && !under(pathname, BOTH_HOSTS_PATHS)) {
      return NextResponse.redirect(`${SITE_URL}${pathname}${search}`, 307);
    }
  }
  return NextResponse.next();
}

export const config = {
  // Pages only: skip Next's own files and anything with a file extension (icons, images,
  // manifest.json, sw.js), which both addresses serve as-is.
  matcher: ["/((?!_next/|api/|.*\\.[a-zA-Z0-9]+$).*)"],
};
