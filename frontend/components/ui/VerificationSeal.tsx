import { CheckIcon } from "@/components/icons/Icons";

interface VerificationSealProps {
  size?: "sm" | "default";
  /**
   * "blue"  = email / phone verified
   * "green" = NIN verified
   * "lime"  = legacy listing-verified look (default, unchanged for existing callers)
   */
  color?: "blue" | "green" | "lime";
}

const STYLES = {
  blue: { bg: "bg-blue", ring: "border-blue/50" },
  green: { bg: "bg-green", ring: "border-green/50" },
  lime: { bg: "bg-green-accent", ring: "border-green-accent/50" },
} as const;

/**
 * Circular verification seal: colored circle, white checkmark, dashed
 * ring outline. Recurring trust motif across listing thumbnails, poster
 * info rows, and the admin media checklist.
 */
export function VerificationSeal({ size = "default", color = "lime" }: VerificationSealProps) {
  const isSm = size === "sm";
  const { bg, ring } = STYLES[color];

  return (
    <div
      className={`relative flex flex-shrink-0 items-center justify-center rounded-full ${bg} ${
        isSm ? "h-5 w-5" : "h-[34px] w-[34px]"
      }`}
    >
      <span
        className={`pointer-events-none absolute rounded-full border border-dashed ${ring} ${
          isSm ? "-inset-0.5" : "-inset-[3px]"
        }`}
      />
      <CheckIcon size={isSm ? 10 : 16} className="text-white" />
    </div>
  );
}
