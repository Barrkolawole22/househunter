import { NextResponse, type NextRequest } from "next/server";

/**
 * Batch 17: one-click unsubscribe. Gmail and Yahoo POST here (from the
 * List-Unsubscribe header) when someone presses their "Unsubscribe" button.
 * Passes the signed token on to the backend. Always answers 200: mail providers
 * don't show errors to people anyway.
 */
const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");

export async function POST(req: NextRequest) {
  const t = req.nextUrl.searchParams.get("t");
  if (t) {
    try {
      await fetch(`${API}/api/marketing/unsubscribe?t=${encodeURIComponent(t)}`, { method: "POST" });
    } catch {
      // Backend unreachable: the person can still use the link on the page.
    }
  }
  return NextResponse.json({ success: true });
}

// Opening the link in a browser goes to the normal page instead.
export function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get("t") ?? "";
  return NextResponse.redirect(new URL(`/unsubscribe?t=${encodeURIComponent(t)}`, req.url), 303);
}
