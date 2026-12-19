export const SUPPORT_CATEGORIES = [
  "listing_review",
  "inspection",
  "payment_wallet",
  "verification",
  "account",
  "technical",
  "other",
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export const SUPPORT_CATEGORY_LABELS: Record<SupportCategory, string> = {
  listing_review: "Listing approval / still pending",
  inspection: "Inspection / viewing issue",
  payment_wallet: "Payment, wallet, or deposit",
  verification: "NIN, phone, or email verification",
  account: "Account, suspension or appeal",
  technical: "Something isn't working (technical problem)",
  other: "Something else",
};

// Categories where attaching a specific listing usually makes sense — the picker
// is still optional and shown for every category, but pre-expanded for these.
export const SUPPORT_CATEGORIES_SUGGESTING_LISTING: SupportCategory[] = ["listing_review", "inspection"];
