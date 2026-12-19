"use client";

/** Small star-rating control (1-5) for the post-inspection checklist, and a
 *  read-only display variant for showing an aggregate rating elsewhere. */
export function StarRating({
  value,
  onChange,
  readOnly = false,
  size = 20,
}: {
  value: number;
  onChange?: (v: number) => void;
  readOnly?: boolean;
  size?: number;
}) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={readOnly}
          onClick={() => onChange?.(n)}
          aria-label={`${n} star${n > 1 ? "s" : ""}`}
          className={readOnly ? "cursor-default" : ""}
        >
          <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            className={n <= value ? "fill-accent stroke-accent" : "fill-none stroke-accent"}
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 3.5l2.6 5.4 5.9.7-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.7L12 3.5z"
            />
          </svg>
        </button>
      ))}
    </div>
  );
}

export function RatingDisplay({ average, count }: { average: number | null | undefined; count?: number }) {
  if (average == null || !count) return null;
  return (
    <span className="inline-flex items-center gap-1 text-meta font-medium text-ink/70">
      <svg width={13} height={13} viewBox="0 0 24 24" className="fill-accent stroke-accent" strokeWidth={1.5}>
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 3.5l2.6 5.4 5.9.7-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.7L12 3.5z"
        />
      </svg>
      {average.toFixed(1)} ({count})
    </span>
  );
}
