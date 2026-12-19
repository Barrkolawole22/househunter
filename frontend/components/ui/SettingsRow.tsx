"use client";

import Link from "next/link";
import type { ReactNode } from "react";

function ChevronIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 6l6 6-6 6" />
    </svg>
  );
}

/** One row in a grouped settings list: icon, label, optional trailing badge, chevron.
 *  Renders as a Link when href is given, otherwise a button. Rows in the same
 *  SettingsGroup share one card with dividers between them, instead of each action
 *  being its own separate bordered box. */
export function SettingsRow({
  icon,
  label,
  trailing,
  danger,
  href,
  onClick,
  disabled,
}: {
  icon: ReactNode;
  label: string;
  trailing?: string;
  danger?: boolean;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const content = (
    <>
      <span className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full ${danger ? "bg-red-soft text-red" : "bg-paper text-ink/70"}`}>
        {icon}
      </span>
      <span className={`flex-1 text-left text-body font-medium ${danger ? "text-red" : "text-ink"}`}>{label}</span>
      {trailing && <span className="text-meta text-muted">{trailing}</span>}
      <span aria-hidden="true" className="text-muted">
        <ChevronIcon />
      </span>
    </>
  );
  const className = `pressable flex min-h-14 w-full items-center gap-3.5 px-4 py-2.5 text-left hover:bg-paper/60 ${disabled ? "opacity-40" : ""}`;

  if (href) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={className}>
      {content}
    </button>
  );
}

/** Card wrapping a set of SettingsRow children with dividers between them. */
export function SettingsGroup({ children }: { children: ReactNode }) {
  return (
    <div className="mb-4 divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-card">
      {children}
    </div>
  );
}
