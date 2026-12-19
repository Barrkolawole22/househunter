/**
 * Formats naira amounts the way the mockups display them:
 * full precision (₦1,500,000) for price cards, or abbreviated
 * (₦1.5M / ₦550K) for compact card contexts.
 */
export function formatNaira(amount: number, abbreviate = false): string {
  if (!abbreviate) {
    return `₦${amount.toLocaleString("en-NG")}`;
  }
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    return `₦${millions % 1 === 0 ? millions.toFixed(0) : millions.toFixed(1)}M`;
  }
  if (amount >= 1_000) {
    const thousands = amount / 1_000;
    return `₦${thousands % 1 === 0 ? thousands.toFixed(0) : thousands.toFixed(1)}K`;
  }
  return `₦${amount.toLocaleString("en-NG")}`;
}
