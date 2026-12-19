"use client";

import { useState } from "react";
import { DataTable, Btn } from "@/components/admin/DataTable";
import { StatusPill, type PillStatus } from "@/components/ui/StatusPill";
import { TableRowSkeleton } from "@/components/ui/Skeleton";
import { useCachedData, isList } from "@/lib/use-cached-data";
import { getLifecycleAlerts, suspendListing, sendLifecycleCheckIn, remindLifecycle } from "@/lib/api/admin";
import type { LifecycleAlert } from "@/lib/types";

const STATUS_MAP: Record<LifecycleAlert["status"], { pill: PillStatus; label: string }> = {
  on_track: { pill: "on-track", label: "On track" },
  check_in_due: { pill: "pending", label: "Check-in due" },
  date_passed_unconfirmed: { pill: "flagged", label: "Date passed, unconfirmed" },
};

export default function AdminLifecyclePage() {
  const { data: alerts, isLoading, refresh } = useCachedData<LifecycleAlert[]>(
    "admin-lifecycle",
    getLifecycleAlerts,
    { validate: isList }
  );
  const [actedOn, setActedOn] = useState<Set<string>>(new Set());

  const handleAction = async (alert: LifecycleAlert) => {
    if (alert.status === "date_passed_unconfirmed") {
      await suspendListing(alert.listingId);
    } else if (alert.status === "check_in_due") {
      await sendLifecycleCheckIn(alert.id);
    } else {
      await remindLifecycle(alert.id);
    }
    setActedOn((prev) => new Set(prev).add(alert.id));
    refresh();
  };

  return (
    <div>
      <div className="mb-4.5">
        <div className="font-display text-title font-semibold">Lifecycle Alerts</div>
        <div className="mt-0.5 text-caption text-grey">
          Tracking move-out dates against occupant check-ins
        </div>
      </div>

      <DataTable columns={["Listing", "Original move-out", "Today", "Status", "Action"]}>
        {isLoading || !alerts ? (
          <>
            <TableRowSkeleton />
            <TableRowSkeleton />
            <TableRowSkeleton />
          </>
        ) : (
          alerts.map((alert) => {
            const status = STATUS_MAP[alert.status];
            return (
              <tr key={alert.id}>
                <td className="border-b border-line-admin px-2.5 py-2.5 font-semibold">
                  {alert.listingTitle}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5 font-data">
                  {alert.originalMoveOutLabel}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5 font-data text-grey">
                  {alert.todayLabel}
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  <StatusPill status={status.pill} label={status.label} />
                </td>
                <td className="border-b border-line-admin px-2.5 py-2.5">
                  <Btn
                    variant={alert.status === "date_passed_unconfirmed" ? "reject" : "view"}
                    onClick={() => handleAction(alert)}
                    disabled={actedOn.has(alert.id)}
                  >
                    {actedOn.has(alert.id) ? "Done" : alert.actionLabel}
                  </Btn>
                </td>
              </tr>
            );
          })
        )}
      </DataTable>
    </div>
  );
}
