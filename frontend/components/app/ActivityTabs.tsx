"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { label: "Watchlist", href: "/watchlist" },
  { label: "Inspections", href: "/applications" },
];

/** Switches between the two halves of the Activity tab: saved listings and the
 *  customer's own applications/inspections. */
export function ActivityTabs() {
  const pathname = usePathname();
  return (
    <div className="flex border-b border-line px-5">
      {TABS.map((tab) => {
        const active = pathname?.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`mr-5 border-b-2 pb-2.5 pt-1 text-meta font-semibold ${
              active ? "border-primary text-primary" : "border-transparent text-muted"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
