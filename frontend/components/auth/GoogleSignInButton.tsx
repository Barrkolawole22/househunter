"use client";

import { useEffect, useId, useRef, useState } from "react";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
          }) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

// Google Identity Services must be initialized once per page load. It used to be
// initialized on every mount (each visit to /login or /register, and twice in dev
// because React mounts effects twice there), which GSI warns about: "initialize() is
// called multiple times ... only the last initialized instance will be used". Now it's
// initialized once, and its callback forwards to whichever button is mounted, through
// this module-level handler.
let gsiInitializedFor: string | null = null;
let currentHandler: ((idToken: string) => void) | null = null;

// Wraps Google Identity Services' hosted button (loaded via the <script> tag in
// app/layout.tsx). It renders nothing in production if NEXT_PUBLIC_GOOGLE_CLIENT_ID
// isn't set or the script never loads — but in development it shows a small inline
// diagnostic instead of staying silently blank, since the most common cause (editing
// .env.local without restarting `next dev`) is otherwise invisible: Next.js only
// inlines NEXT_PUBLIC_* values at compile time, and a running dev server doesn't
// re-read .env.local on its own — it needs a full stop/start, not just a save.
export function GoogleSignInButton({
  onIdToken,
  text = "continue_with",
}: {
  onIdToken: (idToken: string) => void;
  text?: "signin_with" | "signup_with" | "continue_with";
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const domId = useId();
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const [scriptTimedOut, setScriptTimedOut] = useState(false);
  const isDev = process.env.NODE_ENV !== "production";

  // Always send the token to the handler of the button that's on screen now.
  useEffect(() => {
    currentHandler = onIdToken;
    return () => {
      if (currentHandler === onIdToken) currentHandler = null;
    };
  }, [onIdToken]);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    const render = () => {
      if (cancelled || !window.google || !containerRef.current) return;
      if (gsiInitializedFor !== clientId) {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => currentHandler?.(response.credential),
        });
        gsiInitializedFor = clientId;
      }
      containerRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(containerRef.current, {
        type: "standard",
        theme: "outline",
        size: "large",
        text,
        shape: "pill",
        width: 320,
      });
    };

    if (window.google) {
      render();
      return () => {
        cancelled = true;
      };
    }

    const interval = setInterval(() => {
      if (window.google) {
        clearInterval(interval);
        render();
      }
    }, 150);
    // After 6s the GSI script almost certainly isn't going to load (network block,
    // an ad/privacy extension, or accounts.google.com unreachable) — stop polling
    // forever and surface that in dev instead.
    const timeout = setTimeout(() => {
      clearInterval(interval);
      if (!cancelled) setScriptTimedOut(true);
    }, 6000);

    return () => {
      cancelled = true;
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [clientId, text]);

  if (!clientId) {
    if (!isDev) return null;
    return (
      <div className="rounded-xl border border-dashed border-amber/50 bg-amber/5 px-3 py-2.5 text-center text-caption text-accent-ink">
        Google sign-in not shown: NEXT_PUBLIC_GOOGLE_CLIENT_ID isn&apos;t set for this build.
        If you just added it to .env.local, fully stop and restart <code>npm run dev</code> —
        editing .env.local alone doesn&apos;t reload it.
      </div>
    );
  }

  if (scriptTimedOut) {
    if (!isDev) return null;
    return (
      <div className="rounded-xl border border-dashed border-amber/50 bg-amber/5 px-3 py-2.5 text-center text-caption text-accent-ink">
        Google sign-in button didn&apos;t load. The accounts.google.com script may be blocked
        (an ad/privacy browser extension, or no network access to it).
      </div>
    );
  }

  return <div ref={containerRef} id={`google-btn-${domId}`} className="flex justify-center" />;
}
