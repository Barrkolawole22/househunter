"use client";

import { useEffect, useState } from "react";
import { disablePush, enablePush, getPushState, type PushState } from "@/lib/push";

const COPY: Record<PushState, string> = {
  unsupported: "This browser can't show notifications. On iPhone, add GoodNeighbour to your home screen first.",
  "disabled-on-server": "",
  denied: "Notifications are blocked for this site. Allow them in your browser settings, then come back.",
  off: "Get a ping for new messages, inspection reminders and saved-search matches, even when the app is closed.",
  on: "On for this device. You'll get messages, reminders and new matches here.",
};

/**
 * "Notifications on this device" switch. Hides itself completely when the server
 * has no push keys configured, so nothing half-working ever shows.
 */
export function PushToggle() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getPushState().then(setState).catch(() => setState("unsupported"));
  }, []);

  if (state === null || state === "disabled-on-server") return null;

  const on = state === "on";
  const toggle = async () => {
    setBusy(true);
    try {
      setState(on ? await disablePush() : await enablePush());
    } catch {
      setState(await getPushState().catch(() => "off" as PushState));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-start justify-between gap-4 rounded-[var(--radius-card)] bg-card p-4">
      <div>
        <p className="text-body font-semibold">Notifications on this device</p>
        <p className="mt-0.5 text-meta text-muted">{COPY[state]}</p>
      </div>
      {(state === "on" || state === "off") && (
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Notifications on this device"
          disabled={busy}
          onClick={toggle}
          className={`relative mt-1 h-8 w-[52px] flex-none rounded-full transition-colors disabled:opacity-60 ${on ? "bg-primary" : "bg-ink/20"}`}
        >
          <span
            className={`absolute top-[3px] h-[26px] w-[26px] rounded-full bg-white shadow transition-[left] ${on ? "left-[23px]" : "left-[3px]"}`}
          />
        </button>
      )}
    </div>
  );
}
