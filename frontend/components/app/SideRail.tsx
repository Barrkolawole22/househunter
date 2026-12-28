"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getNavItems } from "@/lib/nav-items";
import { useAuth } from "@/lib/auth-context";
import { NavIcon } from "@/components/icons/NavIcons";
import { BrandMark } from "@/components/ui/BrandMark";
import { useUnreadMessages } from "@/lib/hooks/useUnreadMessages";

export function SideRail() {
  const pathname = usePathname();
  const { user, isLoggedIn } = useAuth();
  const navItems = getNavItems(user?.role);
  const unread = useUnreadMessages();

  return (
    <aside className="hidden w-[224px] flex-shrink-0 flex-col border-r border-line bg-paper-2 px-3.5 py-6 lg:flex">
      <Link href="/" className="mb-7 flex items-center gap-2.5 px-2.5 font-display text-body font-bold text-blue">
        <BrandMark size={26} />
        GoodNeighbour
      </Link>

      <nav className="flex flex-col gap-0.5">
        {navItems.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname?.startsWith(item.href) || item.also?.some((p) => pathname?.startsWith(p));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-meta font-medium ${
                active ? "bg-card text-blue shadow-[0_1px_2px_rgba(23,24,28,0.06)]" : "text-ink/70"
              }`}
            >
              <NavIcon href={item.href} size={20} active={active} className="flex-shrink-0" />
              {item.label}
              {item.href === "/messages" && unread > 0 && (
                <span className="ml-auto flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red px-1 text-[10px] font-bold leading-none text-white">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {(user?.role === "renter" || user?.role === "occupant") && ( // same account type — see nav-items.ts
        <Link
          href="/post/consent"
          className="mt-5 rounded-xl bg-green-accent px-3 py-2.5 text-center text-meta font-semibold text-white"
        >
          + Post your place
        </Link>
      )}

      {user?.role === "admin" && (
        <Link
          href="/admin"
          className="mt-5 rounded-xl bg-red px-3 py-2.5 text-center text-meta font-semibold text-white"
        >
          Admin Area
        </Link>
      )}
      {user?.role === "cs" && (
        <Link
          href="/cs"
          className="mt-5 rounded-xl bg-red px-3 py-2.5 text-center text-meta font-semibold text-white"
        >
          CS Area
        </Link>
      )}

      <div className="mt-auto px-2.5 font-data text-caption text-grey">
        {isLoggedIn && user ? (
          <>
            Logged in as
            <br />
            {user.name}
          </>
        ) : (
          <Link href="/login" className="text-blue">
            Log in
          </Link>
        )}
      </div>
    </aside>
  );
}
