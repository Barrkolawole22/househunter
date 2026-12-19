import { Types } from "mongoose";
import { DisputeModel } from "../models/Dispute.js";
import { ApplicationModel } from "../models/Application.js";
import { tier1Refund, tier1Deny } from "./walletService.js";
import { notifyStaff } from "./notificationService.js";
import { badRequest, conflict, notFound } from "../utils/errors.js";

/** Admin's approve/deny decision on a Tier 1 claim is final, with a full audit trail (doc §8). */
export async function resolveDispute(
  disputeId: string,
  adminId: string,
  action: "approve" | "deny" | "request_more_evidence",
  note?: string
) {
  const dispute = await DisputeModel.findById(disputeId);
  if (!dispute) throw notFound("Dispute not found");
  if (dispute.status !== "open" && dispute.status !== "more_evidence_requested") {
    throw conflict("This dispute has already been decided");
  }

  const admin = new Types.ObjectId(adminId);

  if (action === "request_more_evidence") {
    dispute.status = "more_evidence_requested";
    dispute.auditLog.push({ action, by: admin, at: new Date(), note });
    await dispute.save();
    return dispute;
  }

  if (action !== "approve" && action !== "deny") throw badRequest("Invalid action");

  const application = await ApplicationModel.findById(dispute.applicationId);
  if (!application) throw notFound("Associated application not found");

  if (action === "approve") {
    await tier1Refund(dispute.renterId, dispute.depositAmount, dispute.listingId, dispute.listingTitle, dispute.applicationId);
    dispute.status = "approved";
  } else {
    await tier1Deny(dispute.renterId, dispute.depositAmount, dispute.listingId, dispute.listingTitle, dispute.applicationId);
    dispute.status = "denied";
  }
  dispute.decidedBy = admin;
  dispute.decidedAt = new Date();
  dispute.decisionNote = note;
  dispute.auditLog.push({ action, by: admin, at: new Date(), note });
  await dispute.save();

  return dispute;
}

/**
 * A claim past its review target (DISPUTE_WINDOW_HOURS) is ESCALATED to staff — the
 * money is never moved. Disputed deposits stay held (not reusable) until a person
 * approves (refund) or denies the claim; the platform being slow must not cost the
 * customer their deposit. This used to auto-convert the deposit to reusable credit
 * once the window lapsed, which is exactly what this replaces. Alerts each overdue
 * claim once (overdueNotifiedAt), not every run.
 */
export async function escalateOverdueDisputes() {
  const overdue = await DisputeModel.find({
    status: { $in: ["open", "more_evidence_requested"] },
    slaDeadline: { $lt: new Date() },
    overdueNotifiedAt: { $exists: false },
  });
  for (const dispute of overdue) {
    await notifyStaff({
      type: "inspection_followup_due",
      title: "Dispute overdue — decision needed",
      message: `Claim ${dispute.claimNumber} (${dispute.listingTitle}) passed its review target. The ₦${dispute.depositAmount.toLocaleString()} deposit is still held until you decide.`,
      listingId: dispute.listingId,
      applicationId: dispute.applicationId,
    });
    dispute.overdueNotifiedAt = new Date();
    dispute.auditLog.push({ action: "sla_overdue", at: new Date(), note: "Review target passed — staff alerted; deposit remains held" });
    await dispute.save();
  }
  return overdue.length;
}
