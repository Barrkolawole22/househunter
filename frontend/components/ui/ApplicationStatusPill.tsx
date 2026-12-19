import { applicationStatusInfo, type StatusTone } from "@/lib/application-status";

const TONE_CLASSES: Record<StatusTone, { pill: string; dot: string }> = {
  green: { pill: "bg-primary-soft text-primary-hover", dot: "bg-primary" },
  amber: { pill: "bg-accent-soft text-ink", dot: "bg-accent" },
  red: { pill: "bg-red-soft text-red", dot: "bg-red" },
  grey: { pill: "bg-paper-2 text-ink/70", dot: "bg-ink/35" },
};

export function ApplicationStatusPill({ status }: { status: string }) {
  const info = applicationStatusInfo(status);
  const tone = TONE_CLASSES[info.tone];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-caption font-semibold ${tone.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      {info.label}
    </span>
  );
}
