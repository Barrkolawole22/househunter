import { NextResponse, type NextRequest } from "next/server";
import { routeFor } from "@/lib/hosts";

/**
 * Batch 24: decides which address serves which page. The rules (and the tests for them)
 * are in lib/hosts.ts; this file only turns the answer into a Next.js response.
 */
export function proxy(req: NextRequest) {
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(",")[0].trim();
  const { pathname, search, protocol } = req.nextUrl;
  const r = routeFor(host, pathname, search, protocol === "http:" ? "http:" : "https:");
  if (r.action === "rewrite") return NextResponse.rewrite(new URL(r.path, req.url));
  if (r.action === "redirect") return NextResponse.redirect(new URL(r.to, req.url), r.status);
  return NextResponse.next();
}

export const config = {
  // Pages only: skip Next's own files and anything with a file extension (icons, images,
  // manifest.json, sw.js), which every address serves as-is.
  matcher: ["/((?!_next/|api/|.*\\.[a-zA-Z0-9]+$).*)"],
};
