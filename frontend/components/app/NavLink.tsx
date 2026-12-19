"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType, SVGProps } from "react";

export type NavIcon = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

export type NavLinkVariant = "bottom" | "side" | "admin";

interface NavLinkProps {
  href: string;
  label: string;
  icon: NavIcon;
  variant: NavLinkVariant;
}

// "/" and "/admin" are section roots — every other route under them would also
// startWith() them, so they need an exact match. Everything else (e.g. "/watchlist",
// "/admin/listings") is fine with startsWith so nested routes still highlight it.
function isActivePath(pathname: string | null, href: string) {
  if (href === "/" || href === "/admin") return pathname === href;
  return pathname?.startsWith(href) ?? false;
}

// Same className shape each surface already had — this only centralizes the
// "compute active state, pick classes, render icon+label" logic, not the design.
const VARIANT_CLASSES: Record<NavLinkVariant, (active: boolean) => string> = {
  bottom: (active) =>
    `flex flex-col items-center gap-[3px] text-caption font-medium ${
      active ? "text-blue" : "text-muted"
    }`,
  side: (active) =>
    `flex items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-meta font-medium ${
      active ? "bg-card text-blue shadow-[0_1px_2px_rgba(23,24,28,0.06)]" : "text-ink/70"
    }`,
  admin: (active) =>
    `mb-0.5 flex items-center gap-2.5 rounded-[9px] px-2.5 py-2.5 text-meta font-medium ${
      active ? "bg-white/10 text-white" : "text-white/60 hover:text-white/80"
    }`,
};

const ICON_SIZE: Record<NavLinkVariant, number> = { bottom: 20, side: 18, admin: 16 };

export function NavLink({ href, label, icon: Icon, variant }: NavLinkProps) {
  const pathname = usePathname();
  const active = isActivePath(pathname, href);

  return (
    <Link
      href={href}
      className={VARIANT_CLASSES[variant](active)}
      aria-current={active ? "page" : undefined}
    >
      <Icon size={ICON_SIZE[variant]} className="flex-shrink-0" />
      {label}
    </Link>
  );
}
