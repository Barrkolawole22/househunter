"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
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

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuth();

  return (
    <RequireAuth role="admin">
      <div className="min-h-screen bg-paper">
        <div className="mx-auto flex min-h-screen max-w-[1600px] flex-col lg:flex-row">
          {/* Phones and tablets: a top bar with a scrolling row of sections. Desktop: the sidebar. Staff do check queues from their phones. */}
          <aside className="pt-safe flex w-full flex-shrink-0 flex-col bg-navy px-3.5 py-3 text-white lg:w-[220px] lg:py-5">
            <div className="mb-2 px-2 font-display text-body font-bold lg:mb-6">GoodNeighbour</div>
            <nav aria-label="Staff sections" className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 lg:mx-0 lg:block lg:flex-1 lg:overflow-visible lg:px-0">
              {NAV_ITEMS.map((item) => {
                const active =
                  item.href === "/admin" ? pathname === "/admin" : pathname?.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`mb-0.5 flex min-h-11 flex-none items-center gap-2.5 whitespace-nowrap rounded-[9px] px-2.5 py-2 text-meta font-medium ${
                      active ? "bg-white/15 text-white" : "text-white/75 hover:text-white"
                    }`}
                  >
                    <span
                      className={`h-4 w-4 flex-shrink-0 rounded-[5px] ${
                        active ? "bg-blue" : "bg-current opacity-50"
                      }`}
                    />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <button
              onClick={() => {
                logout();
                router.push("/login");
              }}
              className="mt-1 min-h-11 self-start rounded-[9px] px-2.5 py-2.5 text-left text-meta font-medium text-white/75 hover:bg-white/10 hover:text-white lg:mt-4 lg:self-auto"
            >
              Log out
            </button>
          </aside>
          <main className="min-w-0 flex-1 overflow-auto bg-[#FAF8F3] p-4 sm:p-6 lg:px-7">
            <StaffSecurityGate>{children}</StaffSecurityGate>
          </main>
        </div>
      </div>
    </RequireAuth>
  );
}
