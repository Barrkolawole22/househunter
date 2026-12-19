import { NextResponse, type NextRequest } from "next/server";
import { appHref } from "@/lib/hosts";

/**
 * GET /welcome/search: the homepage search form posts here.
 * It drops empty boxes (an empty "Any" budget would otherwise reach the feed as
 * maxPrice=0 and match nothing) and sends the visitor to the home feed with the
 * same filter names the feed and /api/listings/search use: q, area, bedrooms, maxPrice.
 *
 * City is sent as a text search (q) on the listing's state, which matches
 * "Oyo" and "Oyo State" alike. Add a city here when you launch a new one.
 */
const CITY_TO_STATE: Record<string, string> = {
  Lagos: "Lagos",
  Ibadan: "Oyo",
};

export function GET(req: NextRequest) {
  const input = req.nextUrl.searchParams;
  const out = new URLSearchParams();

  const city = (input.get("city") ?? "").trim();
  if (CITY_TO_STATE[city]) out.set("q", CITY_TO_STATE[city]);

  const area = (input.get("area") ?? "").trim().slice(0, 80);
  if (area) out.set("area", area);

  const bedrooms = (input.get("bedrooms") ?? "").trim();
  if (/^[a-z0-9_,]{1,120}$/i.test(bedrooms)) out.set("bedrooms", bedrooms);

  const maxPrice = Number(input.get("maxPrice"));
  if (Number.isFinite(maxPrice) && maxPrice > 0) out.set("maxPrice", String(Math.round(maxPrice)));

  const qs = out.toString();
  // On househunter.ng the feed lives at app.househunter.ng (batch 22).
  return NextResponse.redirect(new URL(appHref(qs ? `/?${qs}` : "/"), req.url), 303);
}
