export type PillStatus =
  | "pending"
  | "verified"
  | "withdrawable"
  | "on-track"
  | "rejected"
  | "flagged"
  | "locked"
  | "completed"
  | "held"
  | "leased"
  | "suspended";

const STYLES: Record<PillStatus, string> = {
  pending: "bg-amber-soft text-accent-ink",
  verified: "bg-green-soft text-green",
  withdrawable: "bg-green-soft text-green",
  "on-track": "bg-green-soft text-green",
  completed: "bg-green-soft text-green",
  leased: "bg-green-soft text-green",
  rejected: "bg-red-soft text-red",
  flagged: "bg-red-soft text-red",
  suspended: "bg-red-soft text-red",
  locked: "bg-amber-soft text-accent-ink",
  held: "bg-amber-soft text-accent-ink",
};

interface StatusPillProps {
  status: PillStatus;
  label: string;
}

/**
 * Status pill: color encodes meaning, not just decoration.
 * pending/locked/held -> amber. verified/withdrawable/on-track/completed -> green.
 * rejected/flagged -> red. "locked" intentionally shares amber with "pending" —
 * it's a hold state, not an error state.
 */
export function StatusPill({ status, label }: StatusPillProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-caption font-semibold ${STYLES[status]}`}
    >
      {label}
    </span>
  );
}
