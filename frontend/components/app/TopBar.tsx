"use client";

import { NotificationBell } from "@/components/app/NotificationBell";

/**
 * Page header.
 *
 * Two modes:
 *  - Search (pass onSearchChange): brand + bell, then a full-width search field and
 *    a Filters button showing how many filters are on. The search field now shows
 *    on phones too. It used to be `hidden lg:block`, so most users, who are on
 *    phones, had no way to search at all.
 *  - Title (pass locationLabel): brand + bell, then the page title. This is how
 *    Profile, Watchlist, Messages and Applications use it; their calls are unchanged.
 *
 * The old area dropdown props (areaOptions / selectedArea / onAreaChange) are still
 * accepted so nothing breaks, but area now lives in the filter sheet with the rest.
 */
export function TopBar({
  locationLabel,
  searchValue,
  onSearchChange,
  onSearchSubmit,
  searchPlaceholder = "Estate, street or area",
  onOpenFilters,
  activeFilterCount = 0,
}: {
  locationLabel?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  onSearchSubmit?: () => void;
  searchPlaceholder?: string;
  onOpenFilters?: () => void;
  activeFilterCount?: number;
  /** @deprecated area is chosen in the filter sheet now */
  areaOptions?: string[];
  /** @deprecated */
  selectedArea?: string | null;
  /** @deprecated */
  onAreaChange?: (area: string | null) => void;
}) {
  return (
    <header className="px-4 pb-3 pt-2 lg:px-0 lg:pt-0">
      <div className="flex min-h-11 items-center justify-between gap-3 pl-1 lg:hidden">
        <div className="font-display text-heading font-bold tracking-tight text-primary">GoodNeighbour</div>
        <NotificationBell />
      </div>

      {onSearchChange ? (
        <form
          role="search"
          className="mt-2 flex gap-2 lg:mt-0"
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit?.();
          }}
        >
          <label className="flex h-[52px] min-w-0 flex-1 items-center gap-2.5 rounded-[var(--radius-control)] border border-line bg-card px-4 text-muted focus-within:border-primary">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <span className="sr-only">Search listings</span>
            <input
              type="search"
              enterKeyHint="search"
              value={searchValue ?? ""}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-muted"
            />
          </label>
          {onOpenFilters && (
            <button
              type="button"
              onClick={onOpenFilters}
              aria-label={activeFilterCount ? `Filters, ${activeFilterCount} active` : "Filters"}
              className="pressable relative flex h-[52px] w-[52px] flex-none items-center justify-center rounded-[var(--radius-control)] bg-primary text-on-primary lg:hidden"
            >
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" />
                <circle cx="16" cy="6" r="2" />
                <circle cx="10" cy="12" r="2" />
                <circle cx="18" cy="18" r="2" />
              </svg>
              {activeFilterCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-caption font-bold text-on-accent">
                  {activeFilterCount}
                </span>
              )}
            </button>
          )}
          <div className="hidden lg:flex">
            <NotificationBell />
          </div>
        </form>
      ) : (
        locationLabel && (
          <div className="mt-1 flex items-center justify-between gap-3 px-1 lg:mt-0">
            <h1 className="font-display text-heading font-semibold tracking-tight">{locationLabel}</h1>
            <div className="hidden lg:block">
              <NotificationBell />
            </div>
          </div>
        )
      )}
    </header>
  );
}
