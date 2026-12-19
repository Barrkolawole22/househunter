"use client";

import { SecuritySettings } from "@/components/admin/SecuritySettings";

export default function StaffSecurityPage() {
  return (
    <div>
      <div className="mb-4.5">
        <div className="font-display text-title font-semibold">Security</div>
        <div className="mt-0.5 text-caption text-grey">Two-step sign-in for your staff account</div>
      </div>
      <SecuritySettings />
    </div>
  );
}
