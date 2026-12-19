"use client";

// Only renders if the root layout itself fails, so it can't rely on the app's CSS or
// components — plain inline styles keep it working in that worst case.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#F3EDE1", color: "#1A1A1A", margin: 0 }}>
        <div style={{ maxWidth: 420, margin: "0 auto", padding: "96px 24px", textAlign: "center" }}>
          <h1 style={{ fontSize: 24, marginBottom: 8 }}>Something went wrong</h1>
          <p style={{ fontSize: 14, lineHeight: 1.6, opacity: 0.65, marginBottom: 24 }}>
            Please try again. If it keeps happening, contact support.
          </p>
          <button
            onClick={reset}
            style={{ background: "#5E8C1F", color: "#fff", border: 0, borderRadius: 14, padding: "12px 22px", fontSize: 14, fontWeight: 600, cursor: "pointer" }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
