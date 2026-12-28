"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AppScreen } from "@/components/app/AppScreen";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Surfaces in the browser console / any error tracker; the user sees a calm message.
    console.error(error);
  }, [error]);

  // LoadError comes from useCachedData: the page's data didn't arrive, as opposed
  // to the page itself breaking.
  const loadFailed = error.name === "LoadError";
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;

  return (
    <AppScreen>
      <div className="px-5 pb-16 pt-24 text-center">
        <h1 className="mb-2 font-display text-heading font-semibold">
          {loadFailed ? "Couldn\u2019t load this page" : "Something went wrong"}
        </h1>
        <p className="mb-6 text-meta leading-relaxed text-muted">
          {loadFailed && offline
            ? "You\u2019re offline. Reconnect, then try again."
            : loadFailed
              ? "We couldn\u2019t reach GoodNeighbour just now. Your money and account are safe. Try again in a moment."
              : "That didn\u2019t work as expected. Your money and account are safe. Try again, or head back home."}
        </p>
        <div className="flex justify-center gap-3">
          <button onClick={reset} className="pressable min-h-11 rounded-[var(--radius-control)] bg-primary px-5 py-3 text-meta font-semibold text-on-primary">
            Try again
          </button>
          <Link href="/" className="pressable min-h-11 rounded-[var(--radius-control)] border border-line bg-field px-5 py-3 text-meta font-semibold text-ink">
            Home
          </Link>
        </div>
        {error.digest && <div className="mt-6 font-data text-caption text-ink/30">Ref: {error.digest}</div>}
      </div>
    </AppScreen>
  );
}
