"use client";

import { useEffect, useState } from "react";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { getBlockedUsers, unblockUser } from "@/lib/api/listings";

function BlockedUsersContent() {
  const [blocked, setBlocked] = useState<{ userId: string; name: string }[] | null>(null);

  const load = () => getBlockedUsers().then((r) => setBlocked(r.blocked));
  useEffect(() => {
    load();
  }, []);

  const handleUnblock = async (userId: string) => {
    setBlocked((prev) => prev?.filter((b) => b.userId !== userId) ?? null);
    await unblockUser(userId);
  };

  return (
    <AppScreen>
      <div className="px-5 pt-9">
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Blocked users</div>
        <div className="mb-4 text-meta text-muted">
          You won&apos;t see each other&apos;s listings, and neither of you can apply to the other&apos;s.
        </div>
      </div>

      {blocked === null && <div className="px-5 text-meta text-muted">Loading…</div>}
      {blocked?.length === 0 && (
        <div className="px-5 text-meta text-muted">You haven&apos;t blocked anyone.</div>
      )}
      {blocked?.map((b) => (
        <div key={b.userId} className="mx-5 mb-2 flex items-center justify-between rounded-2xl border border-line px-3.5 py-3">
          <span className="text-meta font-medium">{b.name || "Unnamed user"}</span>
          <button
            onClick={() => handleUnblock(b.userId)}
            className="rounded-full border border-line px-3 py-1.5 text-caption font-semibold text-ink/70"
          >
            Unblock
          </button>
        </div>
      ))}
    </AppScreen>
  );
}

export default function BlockedUsersPage() {
  return (
    <RequireAuth>
      <BlockedUsersContent />
    </RequireAuth>
  );
}
