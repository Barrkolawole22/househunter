/**
 * Single place to edit the facts the legal pages quote. If you change a page, update
 * LEGAL_LAST_UPDATED. The money/time figures below
 * mirror the backend defaults (VIEWING_DEPOSIT_AMOUNT, OCCUPANT_COMMITMENT_FEE,
 * UNCLAIMED_FUNDS_DAYS, DISPUTE_WINDOW_HOURS in backend/src/config/env.ts, the auto-release window in
 * jobs/scheduledJobs.ts) — if you change those, change them here too.
 */
export const LEGAL_COMPANY = {
  name: "HouseHunter Technologies Ltd",
  address: "12 Admiralty, Lekki Expressway, Lagos",
  supportEmail: "support@househunter.ng",
  privacyEmail: "privacy@househunter.ng",
  courtsState: "Lagos State",
};

export const LEGAL_FIGURES = {
  viewingDeposit: "₦30,000",
  commitmentFee: "₦1,000",
  posterIncentive: "₦25,000", // OCCUPANT_INCENTIVE_AMOUNT — a flat amount
  unusedCreditRefundDays: 180,
  autoReleaseHours: 6,
  disputeReviewHours: 48, // DISPUTE_WINDOW_HOURS
  // Recommended defaults, not a quoted standard: we review requests within 1 business day;
  // Paystack transfers to Nigerian banks are normally quick but can be delayed when bank
  // or transfer-network outages happen, hence the 3-business-day ceiling. Adjust freely.
  withdrawalSummary:
    "We review withdrawal requests within 1 business day. Once approved, the money usually reaches your bank within 24 hours, and can take up to 3 business days if your bank or the transfer network is delayed.",
  // Retention (CIS Controls v8 §8.10 sets 90 days as the audit-log minimum; PCI DSS 10.5.1
  // uses 12 months of history, which we adopt as a benchmark for security/audit records).
  logRetentionDays: 90,
  auditRetentionMonths: 12,
  backupDailyDays: 30, // BACKUP_RETENTION_DAYS
  backupMonthlyMonths: 12, // BACKUP_MONTHLY_RETENTION_MONTHS
};

export const LEGAL_LAST_UPDATED = "21 December 2026";

/** true shows a "Draft, pending legal review" banner on the legal pages. Published 19 Dec 2026. */
export const LEGAL_IS_DRAFT = false;
