import { Types } from "mongoose";
import { UserModel } from "../models/User.js";
import { ListingModel } from "../models/Listing.js";
import { ApplicationModel } from "../models/Application.js";
import { CounterModel } from "../models/Counter.js";
import { MarketingCampaignModel, type IMarketingCampaign, type Audience } from "../models/MarketingCampaign.js";
import { env } from "../config/env.js";
import { sendEmail, button, esc } from "./email.js";
import { emailLayout } from "./emailLayout.js";

/**
 * Batch 17: admin marketing emails.
 * - Only to people who haven't opted out, aren't suspended or deleted, and aren't staff.
 * - Every email carries an unsubscribe link and one-click unsubscribe headers.
 * - Sent a few at a time by a background loop (MARKETING_PER_MINUTE), pausing at
 *   MARKETING_DAILY_LIMIT and carrying on the next day, and resuming after a restart.
 */

const site = () => env.frontendUrl.replace(/\/$/, "");

/** Who an audience means, as a user query. */
export async function audienceFilter(audience: Audience, state?: string): Promise<Record<string, unknown>> {
  const base: Record<string, unknown> = {
    role: { $in: ["renter", "occupant"] },
    deletedAt: { $exists: false },
    suspended: { $ne: true },
    marketingOptOut: { $ne: true },
    email: { $not: /@househunter\.invalid$/ },
  };
  const posterIds = () => ListingModel.distinct("occupantId", { status: { $ne: "draft" } });
  const applicantIds = () => ApplicationModel.distinct("renterId");
  switch (audience) {
    case "everyone":
      return base;
    case "posters":
      return { ...base, _id: { $in: await posterIds() } };
    case "applicants":
      return { ...base, _id: { $in: await applicantIds() } };
    case "no_activity": {
      const [p, a] = await Promise.all([posterIds(), applicantIds()]);
      return { ...base, _id: { $nin: [...p, ...a] } };
    }
    case "has_credit":
      return { ...base, "wallet.locked_to_reuse": { $gt: 0 } };
    case "new_30d":
      return { ...base, createdAt: { $gte: new Date(Date.now() - 30 * 86400000) } };
    case "state":
      if (!state) return { ...base, _id: { $in: [] } };
      return { ...base, _id: { $in: await ListingModel.distinct("occupantId", { state, status: { $ne: "draft" } }) } };
  }
}

export async function countAudience(audience: Audience, state?: string) {
  return UserModel.countDocuments(await audienceFilter(audience, state));
}

/**
 * Body format, kept simple on purpose: a blank line starts a new paragraph, lines
 * starting "- " become a bullet list, **text** is bold, {{name}} is the person's
 * first name. Everything else is shown as typed (HTML is escaped).
 */
export function renderBody(body: string, firstName: string): string {
  const blocks = body.replace(/\r/g, "").split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const inline = (s: string) =>
    esc(s)
      .replace(/\{\{\s*name\s*\}\}/gi, esc(firstName))
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br/>");
  return blocks
    .map((b) => {
      const lines = b.split("\n");
      if (lines.every((l) => /^\s*[-•]\s+/.test(l))) {
        return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-•]\s+/, ""))}</li>`).join("")}</ul>`;
      }
      return `<p>${inline(b)}</p>`;
    })
    .join("\n");
}

/** Only https links, or a path on our own site. */
export function safeCtaUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const u = url.trim();
  if (u.startsWith("/")) return `${site()}${u}`;
  try {
    const parsed = new URL(u);
    return parsed.protocol === "https:" ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function unsubscribeUrl(token: string) {
  return `${site()}/unsubscribe?t=${encodeURIComponent(token)}`;
}

export function renderCampaign(c: Pick<IMarketingCampaign, "subject" | "preheader" | "heading" | "body" | "ctaLabel" | "ctaUrl">, firstName: string, unsubUrl: string) {
  const cta = c.ctaLabel && safeCtaUrl(c.ctaUrl) ? button(safeCtaUrl(c.ctaUrl)!, c.ctaLabel) : "";
  const bodyHtml = renderBody(c.body, firstName) + cta;
  return {
    bodyHtml,
    fullHtml: emailLayout({ bodyHtml, subject: c.subject, preheader: c.preheader, heading: c.heading ? esc(c.heading) : undefined, kind: "marketing", unsubscribeUrl: unsubUrl }),
  };
}

// ---- Daily allowance ----------------------------------------------------------
const today = () => new Date().toISOString().slice(0, 10);
async function sentToday(): Promise<number> {
  const doc = await CounterModel.findById(`marketing-sent-${today()}`).lean();
  return doc?.seq ?? 0;
}
async function addSentToday(n: number) {
  await CounterModel.updateOne({ _id: `marketing-sent-${today()}` }, { $inc: { seq: n } }, { upsert: true });
}

// ---- Background sender ----------------------------------------------------------
type Signer = (userId: string) => string;
let timer: NodeJS.Timeout | null = null;
let busy = false;

/**
 * Starts the loop (only on the process that runs scheduled jobs). Every 15 seconds it
 * sends the next small batch of whichever campaign is sending, so a restart just
 * carries on from the saved cursor.
 */
export function startMarketingSender(signUnsubscribe: Signer) {
  if (timer) return;
  const tickMs = 15_000;
  timer = setInterval(() => {
    if (busy) return;
    busy = true;
    tick(signUnsubscribe, Math.max(1, Math.round((env.marketingPerMinute * tickMs) / 60_000)))
      .catch((err) => console.error("[marketing] tick failed", err))
      .finally(() => {
        busy = false;
      });
  }, tickMs);
  timer.unref();
}

async function tick(sign: Signer, batchSize: number) {
  // A campaign paused by the daily limit carries on once a new day starts.
  if (env.marketingDailyLimit > 0 && (await sentToday()) < env.marketingDailyLimit) {
    await MarketingCampaignModel.updateMany({ status: "paused", lastError: /^Daily limit/ }, { $set: { status: "sending" }, $unset: { lastError: "" } });
  }
  const campaign = await MarketingCampaignModel.findOne({ status: "sending" }).sort({ startedAt: 1 });
  if (!campaign) return;

  let allowance = batchSize;
  if (env.marketingDailyLimit > 0) {
    allowance = Math.min(allowance, env.marketingDailyLimit - (await sentToday()));
    if (allowance <= 0) {
      await MarketingCampaignModel.updateOne(
        { _id: campaign._id, status: "sending" },
        { $set: { status: "paused", lastError: `Daily limit of ${env.marketingDailyLimit} reached; carries on tomorrow` } }
      );
      return;
    }
  }

  const filter = await audienceFilter(campaign.audience, campaign.state);
  const recipients = await UserModel.find(
    { ...filter, ...(campaign.cursor ? { _id: { ...(filter._id as object), $gt: campaign.cursor } } : {}) },
    { name: 1, email: 1 }
  )
    .sort({ _id: 1 })
    .limit(allowance)
    .lean();

  if (recipients.length === 0) {
    await MarketingCampaignModel.updateOne({ _id: campaign._id, status: "sending" }, { $set: { status: "sent", finishedAt: new Date() } });
    return;
  }

  let sent = 0;
  let failed = 0;
  for (const r of recipients) {
    // Stop at once if an admin cancelled or paused it mid-batch.
    const live = await MarketingCampaignModel.exists({ _id: campaign._id, status: "sending" });
    if (!live) break;
    const firstName = (r.name ?? "").split(" ")[0] || "there";
    const unsub = unsubscribeUrl(sign(r._id.toString()));
    const { fullHtml } = renderCampaign(campaign, firstName, unsub);
    const ok = await sendEmail({ to: r.email, subject: campaign.subject, html: fullHtml, kind: "marketing", unsubscribeUrl: unsub });
    if (ok) sent++;
    else failed++;
    await MarketingCampaignModel.updateOne({ _id: campaign._id }, { $set: { cursor: r._id as Types.ObjectId }, $inc: { sent: ok ? 1 : 0, failed: ok ? 0 : 1 } });
  }
  if (sent + failed > 0) await addSentToday(sent + failed);
}
