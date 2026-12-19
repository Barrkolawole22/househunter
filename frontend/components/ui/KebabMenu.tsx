"use client";

import { useEffect, useRef, useState } from "react";

function FlagIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 21V4.5M5 4.5h11l-2.2 3.5L16 11.5H5" />
    </svg>
  );
}

function BlockIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7}>
      <circle cx="12" cy="12" r="8.5" />
      <path strokeLinecap="round" d="M6.5 6.5l11 11" />
    </svg>
  );
}

export const menuIcons = { flag: FlagIcon, block: BlockIcon };

export interface KebabMenuItem {
  label: string;
  onClick: () => void;
  icon?: "flag" | "block";
  danger?: boolean;
}

/** Small "···" overflow menu — used for secondary, infrequent actions (report,
 *  block) that shouldn't compete visually with a card's primary content. */
export function KebabMenu({ items }: { items: KebabMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="More options"
        className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-muted hover:bg-paper-2"
      >
        <svg width={17} height={17} viewBox="0 0 24 24" fill="currentColor">
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 top-9 z-20 w-48 overflow-hidden rounded-2xl border border-line bg-card py-1 shadow-lg">
          {items.map((item) => {
            const Icon = item.icon ? menuIcons[item.icon] : null;
            return (
              <button
                key={item.label}
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
                className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-meta font-medium hover:bg-paper-2 ${
                  item.danger ? "text-red" : "text-ink/75"
                }`}
              >
                {Icon && <Icon />}
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
