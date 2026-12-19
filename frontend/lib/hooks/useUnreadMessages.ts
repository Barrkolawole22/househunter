"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { getUnreadMessageCount } from "@/lib/api/messages";

const POLL_MS = 20000;

/** Total unread chat messages across every thread this user is in — polled
 *  periodically, used for the small badge on the Profile nav icon (BottomNav /
 *  SideRail). Returns 0 while logged out or before the first fetch resolves. */
export function useUnreadMessages(): number {
  const { user } = useAuth();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const poll = () => {
      getUnreadMessageCount()
        .then((res) => {
          if (!cancelled) setCount(res.count);
        })
        .catch(() => {});
    };
    poll();
    const interval = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [user]);

  // Logged out: always 0, even if a count from the last session is still in state.
  return user ? count : 0;
}
