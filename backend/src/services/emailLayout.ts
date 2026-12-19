import { env } from "../config/env.js";

/**
 * Branded email shell (batch 17). Every email goes through here (see sendEmail in
 * services/email.ts), so templates only write their body.
 *
 * Built for email clients, not browsers: tables for layout, inline styles, web-safe
 * fallback fonts, no images that need to load (the logo is text), and a 600px column
 * that shrinks on phones. Colours match the app: green #3F6614, paper #F3EDE1.
 */
export const BRAND = {
  green: "#3F6614",
  greenDark: "#16240F",
  lime: "#A3CB62",
  paper: "#F3EDE1",
  card: "#FFFFFF",
  ink: "#1A1A1A",
  muted: "#5C5F63",
  line: "#E7E0D2",
  amber: "#8A5300",
};

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** Gives bare <p>, <ul>, <li>, <a>, <hr> tags in a template body the brand look. */
function styleBody(html: string): string {
  return html
    .replace(/<p>/g, `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${BRAND.ink}">`)
    .replace(/<ul>/g, `<ul style="margin:0 0 16px;padding-left:20px;font-size:16px;line-height:1.6;color:${BRAND.ink}">`)
    .replace(/<ol>/g, `<ol style="margin:0 0 16px;padding-left:20px;font-size:16px;line-height:1.6;color:${BRAND.ink}">`)
    .replace(/<li>/g, `<li style="margin:0 0 6px">`)
    // Only plain links (<a href="...">). Buttons and footer links carry their own style.
    .replace(/<a href="([^"]*)">/g, `<a href="$1" style="color:${BRAND.green};font-weight:600">`)
    .replace(/<hr\s*\/?>/g, `<hr style="border:none;border-top:1px solid ${BRAND.line};margin:24px 0"/>`);
}

export function emailLayout(params: {
  bodyHtml: string;
  subject: string;
  /** Short line some inboxes show next to the subject. */
  preheader?: string;
  kind?: "transactional" | "marketing";
  unsubscribeUrl?: string;
  /** Optional big title above the body (marketing). */
  heading?: string;
}): string {
  const site = env.frontendUrl.replace(/\/$/, "");
  const kind = params.kind ?? "transactional";
  const preheader = (params.preheader ?? "").replace(/</g, "&lt;");
  const year = new Date().getFullYear();
  const heading = params.heading
    ? `<h1 style="margin:0 0 18px;font-family:${SERIF};font-size:28px;line-height:1.2;font-weight:700;color:${BRAND.ink}">${params.heading}</h1>`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${params.subject.replace(/</g, "&lt;")}</title>
<style>
  @media (max-width:620px){ .hh-wrap{width:100% !important} .hh-pad{padding:24px 20px !important} }
  a{color:${BRAND.green}}
</style>
</head>
<body style="margin:0;padding:0;background:${BRAND.paper};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${preheader}&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${BRAND.paper}">
<tr><td align="center" style="padding:24px 12px">
  <table role="presentation" class="hh-wrap" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px">
    <tr><td style="background:${BRAND.greenDark};border-radius:16px 16px 0 0;padding:22px 32px">
      <a href="${site}" style="text-decoration:none">
        <span style="font-family:${SERIF};font-size:24px;font-weight:700;color:#FFFFFF;letter-spacing:-0.3px">House<span style="color:${BRAND.lime}">Hunter</span></span>
      </a>
      <div style="font-family:${SANS};font-size:12px;color:rgba(238,234,224,0.7);margin-top:4px">Homes posted by the people moving out</div>
    </td></tr>
    <tr><td style="height:4px;background:${BRAND.lime};line-height:4px;font-size:0">&nbsp;</td></tr>
    <tr><td class="hh-pad" style="background:${BRAND.card};padding:32px;font-family:${SANS};color:${BRAND.ink}">
      ${heading}
      ${styleBody(params.bodyHtml)}
    </td></tr>
    <tr><td style="background:#FBF8F2;border-top:1px solid ${BRAND.line};border-radius:0 0 16px 16px;padding:20px 32px;font-family:${SANS};font-size:13px;line-height:1.6;color:${BRAND.muted}">
      <a href="${site}/contact" style="color:${BRAND.green};font-weight:600;text-decoration:none">Contact support</a>
      &nbsp;·&nbsp; <a href="${site}/how-it-works" style="color:${BRAND.muted};text-decoration:none">How it works</a>
      &nbsp;·&nbsp; <a href="${site}/community-guidelines" style="color:${BRAND.muted};text-decoration:none">Community guidelines</a>
      &nbsp;·&nbsp; <a href="${site}/terms" style="color:${BRAND.muted};text-decoration:none">Terms</a>
      <div style="margin-top:10px">Stay safe: HouseHunter staff will never ask for your password or a code, and never ask you to pay outside the app.</div>
      ${
        kind === "marketing" && params.unsubscribeUrl
          ? `<div style="margin-top:10px">You're getting this because you have a HouseHunter account. <a href="${params.unsubscribeUrl}" style="color:${BRAND.muted}">Unsubscribe from news and offers</a>. You'll still get emails about your account and bookings.</div>`
          : ""
      }
      <div style="margin-top:10px;color:#8A8C90">© ${year} HouseHunter Technologies Ltd · 12 Admiralty, Lekki Expressway, Lagos</div>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}

/** A large, easy-to-copy code box (verification and reset codes). */
export function codeBox(code: string): string {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 20px"><tr><td style="background:${BRAND.paper};border:1px dashed ${BRAND.green};border-radius:12px;padding:16px 24px;font-family:'SF Mono',Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:${BRAND.greenDark}">${code}</td></tr></table>`;
}

/** Plain-text version for clients that don't show HTML (and spam filters that like one). */
export function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href, label) => `${label.replace(/<[^>]+>/g, "")} (${href})`)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h1|h2|h3|li|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#\d+;/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
