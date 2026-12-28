import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { appHref } from "@/lib/hosts";

export const metadata = { title: "Page not found — GoodNeighbour" };

export default function NotFound() {
  return (
    <AppScreen>
      <div className="px-5 pb-16 pt-24 text-center">
        <div className="mb-2 font-data text-meta tracking-wide text-primary">404</div>
        <h1 className="mb-2 font-display text-heading font-semibold">We couldn&apos;t find that page</h1>
        <p className="mb-6 text-meta leading-relaxed text-muted">
          The link may be old, or the listing may have been taken down.
        </p>
        <div className="flex justify-center gap-3">
          <Link href={appHref("/")} className="rounded-2xl bg-primary px-5 py-3 text-meta font-semibold text-on-primary">
            Browse listings
          </Link>
          <Link href="/contact" className="rounded-2xl border border-line px-5 py-3 text-meta font-semibold text-ink/70">
            Contact support
          </Link>
        </div>
      </div>
    </AppScreen>
  );
}
