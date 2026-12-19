"use client";

import { useEffect, useState } from "react";

/**
 * Dark mode preview switch, shown only when NEXT_PUBLIC_DARK_MODE_PREVIEW=true.
 * Dark mode is opt-in while the remaining pages are moved onto the new design
 * tokens; see the note on [data-theme="dark"] in app/globals.css.
 */
export function AppearanceToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read a browser-only value after hydration
    setDark(document.documentElement.dataset.theme === "dark");
  }, []);
  if (process.env.NEXT_PUBLIC_DARK_MODE_PREVIEW !== "true") return null;

  const toggle = () => {
    const next = !dark;
    setDark(next);
    if (next) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    try {
      localStorage.setItem("hh_theme", next ? "dark" : "light");
    } catch {}
  };

  return (
    <div className="mb-4 flex items-center justify-between gap-4 rounded-[var(--radius-card)] bg-card p-4">
      <div>
        <p className="text-body font-semibold">Dark mode (preview)</p>
        <p className="mt-0.5 text-meta text-muted">Some screens are still being updated for it.</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={dark}
        aria-label="Dark mode"
        onClick={toggle}
        className={`relative h-8 w-[52px] flex-none rounded-full transition-colors ${dark ? "bg-primary" : "bg-ink/20"}`}
      >
        <span className={`absolute top-[3px] h-[26px] w-[26px] rounded-full bg-white shadow transition-[left] ${dark ? "left-[23px]" : "left-[3px]"}`} />
      </button>
    </div>
  );
}
