import type { ReactNode } from "react";

/**
 * DEV / PREVIEW ONLY. Wraps a screen in a phone-shaped frame for
 * side-by-side design review (e.g. a /dev/preview style-guide route).
 * Real app routes render full-viewport and must NOT use this component —
 * on an actual phone the browser chrome already provides the frame.
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative h-[660px] w-[320px] rounded-[44px] bg-ink p-3 shadow-[0_30px_60px_-20px_rgba(23,24,28,0.35),0_0_0_1px_rgba(23,24,28,0.06)]">
      <div className="absolute left-1/2 top-3 z-20 h-[22px] w-[90px] -translate-x-1/2 rounded-[14px] bg-ink" />
      <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[34px] bg-card">
        {children}
      </div>
    </div>
  );
}
