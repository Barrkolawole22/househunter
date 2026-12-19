"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import s from "@/components/site/site.module.css";
import { apiFetch, ApiError } from "@/lib/api-client";
import { appHref } from "@/lib/hosts";

type State =
  | { kind: "working" }
  | { kind: "unsubscribed"; email: string }
  | { kind: "subscribed"; email: string }
  | { kind: "error"; message: string };

/**
 * Opening the link in a marketing email unsubscribes straight away (that's what
 * people expect), then offers a way back. Account emails (payments, inspections,
 * security) are never affected.
 */
export function UnsubscribeView({ token }: { token: string }) {
  const [state, setState] = useState<State>({ kind: "working" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) {
      setState({ kind: "error", message: "This link isn't complete. Use the unsubscribe link at the bottom of the email." });
      return;
    }
    (async () => {
      try {
        const status = await apiFetch<{ email: string; optedOut: boolean }>(`/api/marketing/status?t=${encodeURIComponent(token)}`);
        if (!status.optedOut) await apiFetch("/api/marketing/unsubscribe", { method: "POST", body: { t: token } });
        setState({ kind: "unsubscribed", email: status.email });
      } catch (err) {
        setState({ kind: "error", message: err instanceof ApiError ? err.message : "Something went wrong. Try the link again shortly." });
      }
    })();
  }, [token]);

  const toggle = async (to: "subscribe" | "unsubscribe") => {
    if (state.kind !== "unsubscribed" && state.kind !== "subscribed") return;
    setBusy(true);
    try {
      await apiFetch(to === "subscribe" ? "/api/marketing/resubscribe" : "/api/marketing/unsubscribe", { method: "POST", body: { t: token } });
      setState({ kind: to === "subscribe" ? "subscribed" : "unsubscribed", email: state.email });
    } catch (err) {
      setState({ kind: "error", message: err instanceof ApiError ? err.message : "Something went wrong. Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={s.section}>
      <div className={`${s.wrap} ${s.narrow}`}>
        <div className={s.kicker}>Email preferences</div>
        {state.kind === "working" && <h1 className={`${s.h2} ${s.serif}`}>One moment…</h1>}
        {state.kind === "error" && (
          <>
            <h1 className={`${s.h2} ${s.serif}`}>We couldn&apos;t update your preferences</h1>
            <p className={s.sub}>{state.message}</p>
            <div className={s.btnRow}><Link href="/contact" className={s.btnGreen}>Contact support</Link></div>
          </>
        )}
        {state.kind === "unsubscribed" && (
          <>
            <h1 className={`${s.h2} ${s.serif}`}>You&apos;re <em>unsubscribed.</em></h1>
            <p className={s.sub}>
              We won&apos;t send news or offers to <strong>{state.email}</strong> any more. You&apos;ll still get emails
              about your account, payments, inspections and security, because you need those.
            </p>
            <div className={s.btnRow}>
              <button className={s.btnGreen} onClick={() => toggle("subscribe")} disabled={busy}>
                {busy ? "Saving…" : "Oops, keep me subscribed"}
              </button>
              <Link href={appHref("/")} className={s.btnGreen} style={{ background: "transparent", color: "inherit", border: "1px solid rgba(23,24,28,.2)" }}>
                Browse homes
              </Link>
            </div>
          </>
        )}
        {state.kind === "subscribed" && (
          <>
            <h1 className={`${s.h2} ${s.serif}`}>You&apos;re <em>subscribed</em> again.</h1>
            <p className={s.sub}>We&apos;ll send occasional news and offers to <strong>{state.email}</strong>.</p>
            <div className={s.btnRow}>
              <button className={s.btnGreen} onClick={() => toggle("unsubscribe")} disabled={busy}>
                {busy ? "Saving…" : "Unsubscribe"}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
