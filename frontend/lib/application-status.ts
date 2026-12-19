export type StatusTone = "green" | "amber" | "red" | "grey";

export interface ApplicationStatusInfo {
  label: string;
  tone: StatusTone;
  /** What this status means for the viewing deposit — shown to the customer. */
  depositNote: string;
}

// Wording mirrors what the backend actually does with the deposit in each state
// (see services/applicationService.ts, walletService.ts and the scheduled jobs).
export const APPLICATION_STATUS: Record<string, ApplicationStatusInfo> = {
  awaiting_inspection: {
    label: "Awaiting inspection",
    tone: "amber",
    depositNote: "held until you decide after the viewing.",
  },
  proceeding: {
    label: "Proceeding",
    tone: "green",
    depositNote: "held and counts toward the service fee if you accept.",
  },
  passed_valid_fault: {
    label: "Dispute in review",
    tone: "amber",
    depositNote: "stays held until our team decides your claim.",
  },
  passed_no_fault: {
    label: "Declined",
    tone: "grey",
    depositNote: "now reusable credit on other listings.",
  },
  lost_queue_refunded: {
    label: "Refunded",
    tone: "green",
    depositNote: "refunded to your balance (the listing was taken or the poster couldn't attend).",
  },
  accepted: {
    label: "Accepted",
    tone: "green",
    depositNote: "applied to your service fee.",
  },
  forfeited: {
    label: "Deposit forfeited",
    tone: "red",
    depositNote: "converted to reusable credit.",
  },
  expired_released: {
    label: "Released",
    tone: "grey",
    depositNote: "released as reusable credit — no response was recorded after the viewing.",
  },
};

export function applicationStatusInfo(status: string): ApplicationStatusInfo {
  return (
    APPLICATION_STATUS[status] ?? { label: status.replace(/_/g, " "), tone: "grey", depositNote: "" }
  );
}
