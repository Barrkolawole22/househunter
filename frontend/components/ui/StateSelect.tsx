"use client";

import { useMemo, useState } from "react";
import { NIGERIA_STATES } from "@/lib/nigeria-locations";
import { CheckIcon, ChevronDownIcon } from "@/components/icons/Icons";

interface StateSelectProps {
  value: string | null;
  onChange: (state: string) => void;
}

/**
 * Searchable list of all 36 states + FCT. Used as the manual fallback for
 * location entry when GPS is denied/unavailable, so posting still covers
 * the whole country rather than defaulting silently to Lagos.
 */
export function StateSelect({ value, onChange }: StateSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NIGERIA_STATES;
    return NIGERIA_STATES.filter((s) => s.name.toLowerCase().includes(q));
  }, [query]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between rounded-2xl border border-line bg-card px-3.5 py-3 text-left text-meta"
      >
        <span className={value ? "font-medium text-ink" : "text-muted"}>
          {value ?? "Select your state"}
        </span>
        <ChevronDownIcon size={16} className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute inset-x-0 top-[calc(100%+6px)] z-20 max-h-[280px] overflow-hidden rounded-2xl border border-line bg-card shadow-[0_16px_32px_-12px_rgba(23,24,28,0.25)]">
          <div className="border-b border-line p-2">
            <input
          name="query"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search states…"
              className="w-full rounded-xl bg-paper-2 px-3 py-2 text-meta outline-none placeholder:text-ink/40"
            />
          </div>
          <div className="no-scrollbar max-h-[220px] overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <div className="px-3.5 py-3 text-meta text-muted">No states match &ldquo;{query}&rdquo;.</div>
            ) : (
              filtered.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  onClick={() => {
                    onChange(s.name);
                    setOpen(false);
                    setQuery("");
                  }}
                  className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-meta hover:bg-paper-2"
                >
                  <span>
                    {s.name}
                    <span className="ml-1.5 text-caption text-muted">{s.region}</span>
                  </span>
                  {value === s.name && <CheckIcon size={14} className="text-blue" />}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
