"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Btn } from "@/components/admin/DataTable";
import { ApiError } from "@/lib/api-client";
import { getListingStates } from "@/lib/api/admin";
import {
  AUDIENCES,
  AUDIENCE_LABELS,
  getCampaigns,
  getAudienceCount,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  previewCampaign,
  sendTestCampaign,
  startCampaign,
  pauseCampaign,
  resumeCampaign,
  cancelCampaign,
  type Audience,
  type Campaign,
  type CampaignInput,
  type MarketingSettings,
} from "@/lib/api/marketing";

const EMPTY: CampaignInput = {
  name: "",
  subject: "",
  preheader: "",
  heading: "",
  body: "Hi {{name}},\n\n",
  ctaLabel: "Browse homes",
  ctaUrl: "/",
  audience: "everyone",
  state: "",
};

const STATUS_STYLE: Record<Campaign["status"], string> = {
  draft: "bg-paper text-ink/70",
  sending: "bg-[#E6EEFB] text-[#1D4E9E]",
  paused: "bg-[#FDF0DA] text-[#8A5300]",
  sent: "bg-primary-soft text-primary-ink",
  cancelled: "bg-[#FBE4E2] text-[#9F2A1E]",
};

const when = (iso?: string) =>
  iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-caption font-semibold text-ink/80">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-caption text-grey">{hint}</span>}
    </label>
  );
}

const inputCls = "w-full rounded-[10px] border border-line-admin bg-white px-3 py-2 text-meta focus:outline-none focus:ring-1 focus:ring-blue";

export default function AdminMarketingPage() {
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [settings, setSettings] = useState<MarketingSettings | null>(null);
  const [states, setStates] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null); // null = list view; "new" = new draft
  const [form, setForm] = useState<CampaignInput>(EMPTY);
  const [audienceCount, setAudienceCount] = useState<number | null>(null);
  const [previewHtml, setPreviewHtml] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<null | { id: string; count: number; typed: string }>(null);

  const load = useCallback(async () => {
    try {
      const res = await getCampaigns();
      setCampaigns(res.campaigns);
      setSettings(res.settings);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't load campaigns.");
    }
  }, []);

  useEffect(() => {
    load();
    getListingStates().then(setStates).catch(() => undefined);
  }, [load]);

  // While anything is sending, refresh progress every 10s.
  useEffect(() => {
    if (!campaigns?.some((c) => c.status === "sending")) return;
    const t = window.setInterval(load, 10_000);
    return () => window.clearInterval(t);
  }, [campaigns, load]);

  // Live audience size.
  useEffect(() => {
    if (!editingId) return;
    if (form.audience === "state" && !form.state) {
      setAudienceCount(null);
      return;
    }
    let live = true;
    const t = window.setTimeout(() => {
      getAudienceCount(form.audience, form.audience === "state" ? form.state : undefined)
        .then((r) => live && setAudienceCount(r.count))
        .catch(() => live && setAudienceCount(null));
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [editingId, form.audience, form.state]);

  // Live preview, debounced.
  useEffect(() => {
    if (!editingId) return;
    if (form.body.trim().length < 10 || form.subject.trim().length < 3) return;
    let live = true;
    const t = window.setTimeout(() => {
      previewCampaign(form)
        .then((r) => live && setPreviewHtml(r.html))
        .catch(() => undefined);
    }, 600);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [editingId, form]);

  const set = <K extends keyof CampaignInput>(k: K, v: CampaignInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const run = async (key: string, fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(key);
    setError(null);
    setInfo(null);
    try {
      await fn();
      if (okMsg) setInfo(okMsg);
      await load();
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "That didn't work. Try again.");
      return false;
    } finally {
      setBusy(null);
    }
  };

  const openEditor = (c?: Campaign) => {
    setError(null);
    setInfo(null);
    setPreviewHtml("");
    setAudienceCount(null);
    if (c) {
      const { name, subject, preheader, heading, body, ctaLabel, ctaUrl, audience, state } = c;
      setForm({ name, subject, preheader, heading, body, ctaLabel, ctaUrl, audience, state });
      setEditingId(c.id);
    } else {
      setForm(EMPTY);
      setEditingId("new");
    }
  };

  /** Saves the draft and returns its id. */
  const save = async (): Promise<string | null> => {
    setBusy("save");
    setError(null);
    try {
      const c = editingId && editingId !== "new" ? await updateCampaign(editingId, form) : await createCampaign(form);
      setEditingId(c.id);
      await load();
      return c.id;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save the draft.");
      return null;
    } finally {
      setBusy(null);
    }
  };

  const editing = useMemo(() => campaigns?.find((c) => c.id === editingId), [campaigns, editingId]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-display text-title font-semibold">Marketing emails</div>
          <div className="mt-0.5 text-caption text-grey">
            News and offers to renters and posters. Only people who haven&apos;t unsubscribed get them; every email has an unsubscribe link.
          </div>
        </div>
        {!editingId && (
          <Btn variant="approve" onClick={() => openEditor()}>
            New campaign
          </Btn>
        )}
      </div>

      {settings && (
        <div className="mb-4 flex flex-wrap gap-2 text-caption">
          <span className={`rounded-full px-3 py-1 font-semibold ${settings.smtpConfigured ? "bg-primary-soft text-primary-ink" : "bg-[#FBE4E2] text-[#9F2A1E]"}`}>
            {settings.smtpConfigured ? "Email sending is set up" : "SMTP isn't set up: emails are only printed to the server log"}
          </span>
          <span className="rounded-full bg-white px-3 py-1 font-semibold text-ink/70">Up to {settings.perMinute} emails a minute</span>
          <span className="rounded-full bg-white px-3 py-1 font-semibold text-ink/70">
            {settings.dailyLimit > 0 ? `Daily limit ${settings.dailyLimit.toLocaleString()} (all marketing combined)` : "No daily limit set"}
          </span>
        </div>
      )}

      {error && <div className="mb-3 rounded-[10px] bg-[#FBE4E2] px-3 py-2 text-meta text-[#9F2A1E]">{error}</div>}
      {info && <div className="mb-3 rounded-[10px] bg-primary-soft px-3 py-2 text-meta text-primary-ink">{info}</div>}

      {!editingId && (
        <div className="overflow-hidden rounded-[14px] border border-line-admin bg-white">
          {!campaigns ? (
            <div className="p-6 text-meta text-grey">Loading…</div>
          ) : campaigns.length === 0 ? (
            <div className="p-8 text-center text-meta text-grey">No campaigns yet. Start with &ldquo;New campaign&rdquo;.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-meta">
                <thead className="border-b border-line-admin bg-paper/60 text-caption text-grey">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Campaign</th>
                    <th className="px-4 py-2.5 font-semibold">Audience</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Progress</th>
                    <th className="px-4 py-2.5 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map((c) => {
                    const pct = c.total ? Math.round(((c.sent + c.failed) / c.total) * 100) : 0;
                    return (
                      <tr key={c.id} className="border-b border-line-admin align-top last:border-b-0">
                        <td className="px-4 py-3">
                          <div className="font-semibold">{c.name}</div>
                          <div className="text-caption text-grey">{c.subject}</div>
                          <div className="text-caption text-grey">
                            {c.createdByName} · {when(c.createdAt)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-caption">
                          {AUDIENCE_LABELS[c.audience]?.label ?? c.audience}
                          {c.audience === "state" && c.state ? `: ${c.state}` : ""}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full px-2.5 py-0.5 text-caption font-semibold capitalize ${STATUS_STYLE[c.status]}`}>{c.status}</span>
                          {c.lastError && c.status !== "sent" && <div className="mt-1 max-w-[220px] text-caption text-[#8A5300]">{c.lastError}</div>}
                        </td>
                        <td className="px-4 py-3">
                          {c.status === "draft" ? (
                            <span className="text-caption text-grey">Not sent</span>
                          ) : (
                            <div className="w-[180px]">
                              <div className="mb-1 h-2 overflow-hidden rounded-full bg-paper">
                                <div className="h-full bg-green" style={{ width: `${pct}%` }} />
                              </div>
                              <div className="text-caption text-grey">
                                {c.sent.toLocaleString()} sent{c.failed ? `, ${c.failed} failed` : ""} of {c.total.toLocaleString()}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {c.status === "draft" && (
                              <>
                                <Btn onClick={() => openEditor(c)}>Edit</Btn>
                                <Btn
                                  variant="reject"
                                  disabled={!!busy}
                                  onClick={() => window.confirm(`Delete the draft "${c.name}"?`) && run(`del-${c.id}`, () => deleteCampaign(c.id))}
                                >
                                  Delete
                                </Btn>
                              </>
                            )}
                            {c.status === "sending" && (
                              <Btn disabled={!!busy} onClick={() => run(`pause-${c.id}`, () => pauseCampaign(c.id))}>Pause</Btn>
                            )}
                            {c.status === "paused" && (
                              <Btn variant="approve" disabled={!!busy} onClick={() => run(`resume-${c.id}`, () => resumeCampaign(c.id))}>Resume</Btn>
                            )}
                            {(c.status === "sending" || c.status === "paused") && (
                              <Btn
                                variant="reject"
                                disabled={!!busy}
                                onClick={() => window.confirm("Stop this campaign? People not yet emailed won't get it.") && run(`cancel-${c.id}`, () => cancelCampaign(c.id))}
                              >
                                Cancel
                              </Btn>
                            )}
                            {(c.status === "sent" || c.status === "cancelled") && <Btn onClick={() => openEditor(c)}>View</Btn>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {editingId && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="rounded-[14px] border border-line-admin bg-white p-4">
            {(() => {
              const locked = Boolean(editing && editing.status !== "draft");
              return (
                <fieldset disabled={locked} className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="text-body font-semibold">{editingId === "new" ? "New campaign" : locked ? "Campaign (already sent)" : "Edit draft"}</div>
                    <button type="button" className="text-caption font-semibold text-blue" onClick={() => setEditingId(null)} disabled={false}>
                      ← Back to campaigns
                    </button>
                  </div>
                  <Field label="Campaign name (only admins see this)">
                    <input className={inputCls} value={form.name} maxLength={80} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Ibadan launch" />
                  </Field>
                  <Field label="Subject line" hint={`${form.subject.length}/120. Short and specific works best.`}>
                    <input className={inputCls} value={form.subject} maxLength={120} onChange={(e) => set("subject", e.target.value)} placeholder="New homes in Bodija this week" />
                  </Field>
                  <Field label="Preview text (optional)" hint="Shown after the subject in most inboxes.">
                    <input className={inputCls} value={form.preheader} maxLength={140} onChange={(e) => set("preheader", e.target.value)} />
                  </Field>
                  <Field label="Heading (optional)">
                    <input className={inputCls} value={form.heading} maxLength={120} onChange={(e) => set("heading", e.target.value)} />
                  </Field>
                  <Field
                    label="Message"
                    hint="Blank line = new paragraph. Start lines with “- ” for a bullet list. **bold**. {{name}} = their first name. No HTML."
                  >
                    <textarea className={`${inputCls} min-h-[200px] font-[inherit]`} value={form.body} maxLength={10000} onChange={(e) => set("body", e.target.value)} />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Button text (optional)">
                      <input className={inputCls} value={form.ctaLabel} maxLength={40} onChange={(e) => set("ctaLabel", e.target.value)} />
                    </Field>
                    <Field label="Button link" hint="A page on GoodNeighbour (/fees) or an https:// link.">
                      <input className={inputCls} value={form.ctaUrl} maxLength={500} onChange={(e) => set("ctaUrl", e.target.value)} />
                    </Field>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Who gets it" hint={AUDIENCE_LABELS[form.audience].hint}>
                      <select className={inputCls} value={form.audience} onChange={(e) => set("audience", e.target.value as Audience)}>
                        {AUDIENCES.map((a) => (
                          <option key={a} value={a}>{AUDIENCE_LABELS[a].label}</option>
                        ))}
                      </select>
                    </Field>
                    {form.audience === "state" && (
                      <Field label="State">
                        <select className={inputCls} value={form.state} onChange={(e) => set("state", e.target.value)}>
                          <option value="">Choose a state</option>
                          {states.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </Field>
                    )}
                  </div>
                  <div className="rounded-[10px] bg-paper px-3 py-2 text-meta">
                    {audienceCount === null ? (
                      <span className="text-grey">Counting…</span>
                    ) : (
                      <>
                        <strong>{audienceCount.toLocaleString()}</strong> {audienceCount === 1 ? "person" : "people"} would get this right now
                        {settings && settings.dailyLimit > 0 && audienceCount > settings.dailyLimit && (
                          <span className="block text-caption text-[#8A5300]">
                            More than the daily limit of {settings.dailyLimit.toLocaleString()}: it will pause each day at the limit and carry on the next day.
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  {!locked && (
                    <div className="flex flex-wrap gap-2 border-t border-line-admin pt-3.5">
                      <Btn disabled={!!busy} onClick={async () => { if (await save()) setInfo("Draft saved."); }}>
                        {busy === "save" ? "Saving…" : "Save draft"}
                      </Btn>
                      <Btn
                        disabled={!!busy}
                        onClick={async () => {
                          const id = await save();
                          if (!id) return;
                          setBusy("test");
                          try {
                            const r = await sendTestCampaign(id);
                            setInfo(r.smtpConfigured ? `Test sent to ${r.to}.` : `SMTP isn't set up, so the test was printed to the server log instead of sent to ${r.to}.`);
                          } catch (err) {
                            setError(err instanceof ApiError ? err.message : "Couldn't send the test.");
                          } finally {
                            setBusy(null);
                          }
                        }}
                      >
                        {busy === "test" ? "Sending test…" : "Send me a test"}
                      </Btn>
                      <Btn
                        variant="approve"
                        disabled={!!busy || !audienceCount}
                        onClick={async () => {
                          const id = await save();
                          if (!id) return;
                          try {
                            const { count } = await getAudienceCount(form.audience, form.audience === "state" ? form.state : undefined);
                            setConfirming({ id, count, typed: "" });
                          } catch (err) {
                            setError(err instanceof ApiError ? err.message : "Couldn't count the audience.");
                          }
                        }}
                      >
                        Send to audience…
                      </Btn>
                    </div>
                  )}
                </fieldset>
              );
            })()}

            {confirming && (
              <div className="mt-4 rounded-[12px] border-2 border-[#E8B4AD] bg-[#FDF3F1] p-4">
                <div className="mb-1 text-body font-semibold">Send to {confirming.count.toLocaleString()} people?</div>
                <p className="mb-2 text-meta text-ink/80">
                  This can&apos;t be undone once emails go out (you can pause or cancel what&apos;s left). Type the number{" "}
                  <strong>{confirming.count}</strong> to confirm.
                </p>
                <input
                  className={`${inputCls} mb-2 max-w-[200px]`}
                  inputMode="numeric"
                  value={confirming.typed}
                  onChange={(e) => setConfirming({ ...confirming, typed: e.target.value.replace(/\D/g, "") })}
                  aria-label="Type the number of recipients to confirm"
                />
                <div className="flex gap-2">
                  <Btn
                    variant="approve"
                    disabled={confirming.typed !== String(confirming.count) || !!busy}
                    onClick={async () => {
                      let runsHere = true;
                      const ok = await run("send", async () => {
                        runsHere = (await startCampaign(confirming.id, confirming.count)).runsHere;
                      });
                      if (ok) {
                        setInfo(
                          runsHere
                            ? "Sending has started. Progress updates below."
                            : "Started, but this server doesn't run scheduled jobs (RUN_SCHEDULED_JOBS is off), so make sure your jobs server is running or nothing will send."
                        );
                        setConfirming(null);
                        setEditingId(null);
                      }
                    }}
                  >
                    {busy === "send" ? "Starting…" : "Start sending"}
                  </Btn>
                  <Btn onClick={() => setConfirming(null)}>Cancel</Btn>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-[14px] border border-line-admin bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-body font-semibold">Preview</div>
              <div className="text-caption text-grey">Shown with your first name</div>
            </div>
            {previewHtml ? (
              <iframe
                title="Email preview"
                sandbox=""
                srcDoc={previewHtml}
                className="h-[720px] w-full rounded-[10px] border border-line-admin bg-[#F3EDE1]"
              />
            ) : (
              <div className="grid h-[300px] place-items-center rounded-[10px] bg-paper text-meta text-grey">
                Add a subject and a message to see the preview.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
