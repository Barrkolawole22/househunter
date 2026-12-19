"use client";

import { useEffect } from "react";

// Marks that this browser has seen /welcome, so the home feed at "/" stops
// sending logged-out visitors here (see the first-visit check in app/page.tsx).
export const WELCOME_SEEN_KEY = "hh_welcome_seen";

export default function WelcomeSeen() {
  useEffect(() => {
    try {
      window.localStorage.setItem(WELCOME_SEEN_KEY, "1");
    } catch {
      // Private mode or storage blocked: the visitor just sees /welcome again next time.
    }
  }, []);
  return null;
}
