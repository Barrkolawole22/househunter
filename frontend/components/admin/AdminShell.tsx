"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useAuth } from "@/lib/auth-context";
import { StaffSecurityGate } from "@/components/admin/StaffSecurityGate";

const NAV_ITEMS = [
  { label: "Dashboard", href: "/admin" },
  { label: "Revenue", href: "/admin/revenue" },
  { label: "Listings", href: "/admin/listings" },
  { label: "Reports", href: "/admin/reports" },
  { label: "Disputes", href: "/admin/disputes" },
  { label: "Payments & Wallets", href: "/admin/payments" },
  { label: "Users", href: "/admin/users" },
  { label: "Lifecycle Alerts", href: "/admin/lifecycle" },
  { label: "Support Inbox", href: "/admin/support" },
  { label: "Marketing emails", href: "/admin/marketing" },
  { label: "Audit Log", href: "/admin/audit" },
  { label: "Security", href: "/admin/security" },
];

// Phones: these sit in the bottom bar, everything else is under "More".
const TABS = ["/admin", "/admin/listings", "/admin/users", "/admin/support"];
const TAB_LABEL: Record<string, string> = { "/admin": "Home", "/admin/support": "Support" };

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuth();

  const [moreOpen, setMoreOpen] = useState(false);

  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : Boolean(pathname?.startsWith(href)));
  const tabs = NAV_ITEMS.filter((i) => TABS.includes(i.href));
  const rest = NAV_ITEMS.filter((i) => !TABS.includes(i.href));
  const current = NAV_ITEMS.find((i) => isActive(i.href));
  const moreActive = moreOpen || rest.some((i) => isActive(i.href));

  const signOut = () => {
    logout();
    router.push("/login");
  };

  const link = (item: (typeof NAV_ITEMS)[number], className: string) => (
    <Link
      key={item.href}
      href={item.href}
      aria-current={isActive(item.href) ? "page" : undefined}
      onClick={() => setMoreOpen(false)}
      className={`flex items-center gap-2.5 rounded-[9px] px-3 text-meta font-medium ${className} ${
        isActive(item.href) ? "bg-white/15 text-white" : "text-white/75 hover:text-white"
      }`}
    >
      {item.label}
    </Link>
  );

  const tabClass = (on: boolean) =>
    `flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-caption font-semibold ${on ? "text-white" : "text-white/60"}`;
  const dot = (on: boolean) => <span aria-hidden className={`h-1 w-6 rounded-full ${on ? "bg-blue" : "bg-transparent"}`} />;

  return (
    <RequireAuth role="admin">
      <div className="min-h-screen bg-paper">
        <div className="mx-auto flex min-h-screen max-w-[1600px] flex-col lg:flex-row">
          <header className="pt-safe sticky top-0 z-30 bg-navy text-white lg:hidden">
            <div className="flex items-baseline justify-between px-4 py-3">
              <span className="font-display text-body font-bold">GoodNeighbour</span>
              <span className="text-meta text-white/70">{current?.label}</span>
            </div>
          </header>

          <aside className="hidden w-[220px] flex-shrink-0 flex-col bg-navy px-3.5 py-5 text-white lg:flex">
            <div className="mb-6 px-2 font-display text-body font-bold">GoodNeighbour</div>
            <nav aria-label="Staff sections" className="flex flex-1 flex-col gap-0.5">
              {NAV_ITEMS.map((item) => link(item, "min-h-11"))}
            </nav>
            <button
              onClick={signOut}
              className="mt-4 min-h-11 rounded-[9px] px-3 text-left text-meta font-medium text-white/75 hover:bg-white/10 hover:text-white"
            >
              Log out
            </button>
          </aside>

          <main className="min-w-0 flex-1 overflow-x-hidden bg-[#FAF8F3] p-4 pb-28 [overflow-wrap:anywhere] max-lg:[&_.grid>*]:min-w-0 max-lg:[&_button]:min-h-11 max-lg:[&_input]:max-w-full max-lg:[&_input]:text-base max-lg:[&_select]:max-w-full max-lg:[&_select]:text-base max-lg:[&_textarea]:text-base sm:p-6 sm:pb-28 lg:px-7 lg:pb-6">
            <StaffSecurityGate>{children}</StaffSecurityGate>
          </main>
        </div>

        {moreOpen && (
          <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setMoreOpen(false)} />
        )}
        <div className="fixed inset-x-0 bottom-0 z-40 bg-navy text-white lg:hidden">
          {moreOpen && (
            <nav aria-label="More staff sections" className="grid max-h-[60vh] grid-cols-2 gap-1 overflow-y-auto border-b border-white/15 p-3">
              {rest.map((item) => link(item, "min-h-12"))}
              <button onClick={signOut} className="min-h-12 rounded-[9px] px-3 text-left text-meta font-medium text-white/75">
                Log out
              </button>
            </nav>
          )}
          <nav aria-label="Staff sections" className="pb-safe flex">
            {tabs.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? "page" : undefined}
                onClick={() => setMoreOpen(false)}
                className={tabClass(isActive(item.href) && !moreOpen)}
              >
                {dot(isActive(item.href) && !moreOpen)}
                {TAB_LABEL[item.href] ?? item.label}
              </Link>
            ))}
            <button onClick={() => setMoreOpen((v) => !v)} aria-expanded={moreOpen} className={tabClass(moreActive)}>
              {dot(moreActive)}
              More
            </button>
          </nav>
        </div>
      </div>
    </RequireAuth>
  );
}
