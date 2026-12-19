import type { ReactNode } from "react";
import { SideRail } from "@/components/app/SideRail";

/**
 * The frame every app page sits in.
 *
 * Before: on desktop, every page rendered inside a 480px phone-shaped card with a
 * 28px radius and a drop shadow, floating in the middle of the screen (the app was
 * built from mobile mockups). Now:
 *  - phone: full-bleed, as before, with safe-area padding for installed use
 *  - desktop: a real layout. `wide` pages (feeds, listing detail) use up to 1280px;
 *    other pages (forms, settings, chat) sit in a comfortable 720px reading column
 *    on a quiet panel, not a fake phone.
 *
 * Props are unchanged, so the ~48 pages using this keep working untouched.
 * `surface="plain"` drops the card background so a page can lay its own cards on
 * the paper background (the redesigned home feed does this).
 *
 * The page now scrolls the window rather than an inner div, so mobile browsers can
 * collapse their address bar, and the bottom nav / call-to-action stick to the
 * bottom of the viewport.
 */
export function AppScreen({
  children,
  bottomNav,
  cta,
  wide = false,
  surface = "card",
}: {
  children: ReactNode;
  bottomNav?: ReactNode;
  cta?: ReactNode;
  wide?: boolean;
  surface?: "card" | "plain";
}) {
  const column = wide ? "lg:max-w-[1280px]" : "lg:max-w-[720px]";
  const panel =
    surface === "card"
      ? "bg-card lg:rounded-[var(--radius-card)] lg:border lg:border-line"
      : "bg-paper";

  return (
    <div className="flex min-h-[100dvh] bg-paper">
      <SideRail />
      <div className="flex min-w-0 flex-1 justify-center lg:px-8 lg:py-8">
        <div className={`flex w-full min-w-0 flex-col ${column} ${panel}`}>
          <main className="pt-safe flex-1">{children}</main>
          {cta && <div className="sticky bottom-0 z-20">{cta}</div>}
          {bottomNav && <div className="sticky bottom-0 z-20 lg:hidden">{bottomNav}</div>}
        </div>
      </div>
    </div>
  );
}
