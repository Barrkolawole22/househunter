"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getNavItems } from "@/lib/nav-items";
import { useAuth } from "@/lib/auth-context";
import { NavIcon } from "@/components/icons/NavIcons";
import { useUnreadMessages } from "@/lib/hooks/useUnreadMessages";

/**
 * Phone tab bar. Changes from the old one:
 *  - labels 12px and inactive color text-muted (6.2:1), up from 10px at 2.5:1
 *  - every tab is at least 48px tall, the minimum comfortable touch target
 *  - pb-safe keeps it clear of the iPhone home bar when installed to the home screen
 *  - translucent with a blur, so content scrolling underneath stays readable
 *  - aria-current marks the active tab for screen readers
 */
export function BottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const navItems = getNavItems(user?.role);
  const unread = useUnreadMessages();

  return (
    <nav
      aria-label="Main"
      className="pb-safe border-t border-line bg-card/90 backdrop-blur-lg supports-[backdrop-filter]:bg-card/80"
    >
      <div className="flex justify-around px-1 pt-1.5">
        {navItems.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname?.startsWith(item.href) || item.also?.some((p) => pathname?.startsWith(p));
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`pressable relative flex min-h-12 min-w-16 flex-col items-center justify-center gap-0.5 rounded-xl text-caption ${
                active ? "font-semibold text-primary" : "font-medium text-muted"
              }`}
            >
              <span className="relative">
                <NavIcon href={item.href} size={24} active={active} />
                {item.href === "/messages" && unread > 0 && (
                  <span
                    aria-label={`${unread} unread`}
                    className="absolute -right-2.5 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-card bg-red px-1 text-caption font-bold leading-none text-white"
                  >
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </span>
              {item.label}
            </Link>
          );
        })}
      </div>
      {(user?.role === "admin" || user?.role === "cs") && (
        <Link
          href={user.role === "admin" ? "/admin" : "/cs"}
          className="mx-4 mb-1 mt-1 block rounded-xl bg-red-soft py-2 text-center text-meta font-semibold text-red"
        >
          {user.role === "admin" ? "Admin area" : "CS area"}
        </Link>
      )}
    </nav>
  );
}
