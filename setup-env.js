#!/usr/bin/env node
/*
 * GoodNeighbour: fill in the settings placeholders that can be filled automatically, and
 * list the ones only you can fill (keys from Paystack, Brevo, Google and so on).
 * It never prints a secret value: only setting names and what's wrong with them.
 *
 * Run from the househunter folder:
 *   node setup-env.js                                  -> dry run: shows what it would change
 *   node setup-env.js --apply                          -> makes the changes
 *   node setup-env.js --apply --domain househunter.ng  -> also sets your live addresses:
 *        homepage  https://househunter.ng       NEXT_PUBLIC_SITE_URL
 *        app       https://app.househunter.ng   NEXT_PUBLIC_APP_URL, FRONTEND_URL (email links)
 *        API       https://api.househunter.ng   NEXT_PUBLIC_API_URL (change with --api-url https://...)
 *        ALLOWED_ORIGINS = all three site addresses (homepage, www, app)
 *        EMAIL_FROM / VAPID_SUBJECT / TECH_ALERT_EMAIL based on the domain, if still placeholders
 *   Use --domain only for the LIVE server's settings, not on your laptop.
 *
 * What it fills automatically (only when missing, blank or a placeholder):
 *   JWT_SECRET         a long random secret (changing it signs everyone out once)
 *   VAPID_* keys       push-notification keys
 *   KYC_API_KEY        copied from KYC_PROVIDER_API_KEY if that's the name you used
 *   MARKETING_*        MARKETING_PER_MINUTE=60, MARKETING_DAILY_LIMIT=300 (Brevo free plan)
 *   manifest.json      theme colour -> brand green; checks the app icons exist
 * Before changing a file it saves a copy next to it: .env.before-setup
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const argVal = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const DOMAIN = (argVal("--domain") || "").replace(/^https?:\/\//, "").replace(/\/.*$/, "").trim();
const API_URL = (argVal("--api-url") || (DOMAIN ? `https://api.${DOMAIN}` : "")).replace(/\/$/, "");
const ROOT = process.cwd();
const BACKEND_ENV = path.join(ROOT, "backend", ".env");
const FRONTEND_ENV = path.join(ROOT, "frontend", ".env.local");
const MANIFEST = path.join(ROOT, "frontend", "public", "manifest.json");

if (!fs.existsSync(path.join(ROOT, "backend")) || !fs.existsSync(path.join(ROOT, "frontend"))) {
  console.error("Run this from the househunter folder (the one with frontend and backend inside).");
  process.exit(1);
}
if (DOMAIN && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(DOMAIN)) {
  console.error(`"${DOMAIN}" doesn't look like a domain. Example: --domain househunter.ng`);
  process.exit(1);
}

/* ---------- tiny .env reader/writer that keeps comments and order ---------- */
function loadEnv(file) {
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const lines = text.split(/\r?\n/);
  const get = (key) => {
    for (const l of lines) {
      const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (m && m[1] === key) return m[2].replace(/^["']|["']$/g, "").trim();
    }
    return undefined;
  };
  const set = (key, value) => {
    const i = lines.findIndex((l) => new RegExp(`^\\s*${key}\\s*=`).test(l));
    const line = `${key}=${value}`;
    if (i >= 0) lines[i] = line;
    else {
      if (lines.length && lines[lines.length - 1] === "") lines.splice(lines.length - 1, 0, line);
      else lines.push(line);
    }
  };
  return { exists: Boolean(text), get, set, text: () => lines.join(text.includes("\r\n") ? "\r\n" : "\n") };
}

const isPlaceholder = (v) =>
  v === undefined || v === "" || /change[_ -]?me|your[_ -]|^x{3,}$|placeholder|example\.com|<[^@>]*>|\[.*\]|^todo$/i.test(v);

const changes = { backend: [], frontend: [], manifest: [] };
const todo = []; // [where, key, what to do]

/* ---------------- backend/.env ---------------- */
const be = loadEnv(BACKEND_ENV);
if (!be.exists) {
  console.error("backend/.env not found. Copy backend/.env.example to backend/.env first, then run this again.");
  process.exit(1);
}
const beSet = (key, value, why) => { be.set(key, value); changes.backend.push(`${key}: ${why}`); };

// JWT secret
const jwt = be.get("JWT_SECRET");
if (isPlaceholder(jwt) || jwt.length < 32) {
  beSet("JWT_SECRET", crypto.randomBytes(48).toString("hex"), jwt ? "was a default or too short; new random secret (everyone signs in again once)" : "added a random secret");
}

// KYC key name mismatch
if (isPlaceholder(be.get("KYC_API_KEY")) && !isPlaceholder(be.get("KYC_PROVIDER_API_KEY"))) {
  beSet("KYC_API_KEY", be.get("KYC_PROVIDER_API_KEY"), "copied from KYC_PROVIDER_API_KEY (the code reads KYC_API_KEY)");
}

// VAPID keys for push notifications
if (isPlaceholder(be.get("VAPID_PUBLIC_KEY")) || isPlaceholder(be.get("VAPID_PRIVATE_KEY"))) {
  let webpush;
  try { webpush = require(path.join(ROOT, "backend", "node_modules", "web-push")); } catch {}
  if (webpush) {
    const k = webpush.generateVAPIDKeys();
    beSet("VAPID_PUBLIC_KEY", k.publicKey, "generated (push notifications)");
    beSet("VAPID_PRIVATE_KEY", k.privateKey, "generated (push notifications)");
  } else {
    todo.push(["backend/.env", "VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY", "run  cd backend ; npm install  then run this script again"]);
  }
}

// Marketing limits (batch 17)
if (be.get("MARKETING_PER_MINUTE") === undefined) beSet("MARKETING_PER_MINUTE", "60", "added (marketing email speed)");
if (be.get("MARKETING_DAILY_LIMIT") === undefined) beSet("MARKETING_DAILY_LIMIT", "300", "added (Brevo free plan limit; raise it if your plan allows more)");

// Live addresses
if (DOMAIN) {
  const site = `https://${DOMAIN}`;
  const app = `https://app.${DOMAIN}`;
  const origins = `${site},https://www.${DOMAIN},${app}`;
  if (be.get("FRONTEND_URL") !== app) beSet("FRONTEND_URL", app, "set to the app address (links in emails, payment returns)");
  if (be.get("ALLOWED_ORIGINS") !== origins) beSet("ALLOWED_ORIGINS", origins, "homepage, www and app addresses");
  if (isPlaceholder(be.get("EMAIL_FROM")) || /househunter\.ng/.test(be.get("EMAIL_FROM") || "") && DOMAIN !== "househunter.ng")
    beSet("EMAIL_FROM", `GoodNeighbour <no-reply@${DOMAIN}>`, "set from your domain");
  const vs = be.get("VAPID_SUBJECT");
  if (isPlaceholder(vs) || (/househunter\.ng/.test(vs || "") && DOMAIN !== "househunter.ng")) beSet("VAPID_SUBJECT", `mailto:support@${DOMAIN}`, "set from your domain");
  if (isPlaceholder(be.get("TECH_ALERT_EMAIL"))) beSet("TECH_ALERT_EMAIL", `tech@${DOMAIN}`, "set from your domain (change it to the address your developer reads)");
}

/* ---- things only you can fill: report, never print values ---- */
const need = (key, what) => { if (isPlaceholder(be.get(key))) todo.push(["backend/.env", key, what]); };
need("MONGODB_URI", "your production database (MongoDB Atlas: copy the mongodb+srv://... string)");
const mongo = be.get("MONGODB_URI") || "";
if (/localhost|127\.0\.0\.1/.test(mongo)) todo.push(["backend/.env", "MONGODB_URI", "points at this computer; fine for testing, use Atlas on the live server"]);
need("PAYSTACK_SECRET_KEY", "from Paystack > Settings > API Keys");
need("PAYSTACK_PUBLIC_KEY", "from Paystack > Settings > API Keys");
if (/^sk_test_/.test(be.get("PAYSTACK_SECRET_KEY") || "")) todo.push(["backend/.env", "PAYSTACK_SECRET_KEY", "is a TEST key; use the live key (sk_live_...) on the live server"]);
need("KYC_API_KEY", "your Youverify API key (NIN checks)");
need("GOOGLE_CLIENT_ID", "Google Cloud > APIs & Services > Credentials > OAuth client ID");
need("GOOGLE_MAPS_API_KEY", "Google Cloud: a server key with the Geocoding API enabled");
need("BREVO_API_KEY", "Brevo > SMTP & API > API keys (for text messages)");
need("SMTP_HOST", "smtp-relay.brevo.com if you use Brevo");
need("SMTP_USER", "Brevo > SMTP & API > SMTP: your SMTP login");
need("SMTP_PASS", "Brevo > SMTP & API > SMTP: generate an SMTP key");
need("EMAIL_FROM", 'e.g. GoodNeighbour <no-reply@yourdomain>  (or run with --domain)');
if (be.get("KYC_BYPASS") === "true") todo.push(["backend/.env", "KYC_BYPASS", "is true: NIN checks are skipped. Set false (it's ignored when NODE_ENV=production)"]);
if ((be.get("STORAGE_DRIVER") || "local") === "local") todo.push(["backend/.env", "STORAGE_DRIVER", "is local: uploads are lost on most hosts when you redeploy. Use s3 (Cloudflare R2) on the live server"]);
if ((be.get("NODE_ENV") || "") !== "production") todo.push(["backend/.env", "NODE_ENV", "set NODE_ENV=production on the live server (not on your laptop)"]);
if (/localhost/.test(be.get("FRONTEND_URL") || "http://localhost") && !DOMAIN) todo.push(["backend/.env", "FRONTEND_URL", "is localhost; on the live server run with --domain yourdomain"]);
if (!isPlaceholder(be.get("TERMII_API_KEY"))) todo.push(["backend/.env", "TERMII_API_KEY", "not used any more (texts go through Brevo); you can delete the line"]);

/* ---------------- frontend/.env.local ---------------- */
const fe = loadEnv(FRONTEND_ENV);
const feSet = (key, value, why) => { fe.set(key, value); changes.frontend.push(`${key}: ${why}`); };
if (DOMAIN) {
  if (fe.get("NEXT_PUBLIC_API_URL") !== API_URL) feSet("NEXT_PUBLIC_API_URL", API_URL, "set to your live backend");
  if (fe.get("NEXT_PUBLIC_SITE_URL") !== `https://${DOMAIN}`) feSet("NEXT_PUBLIC_SITE_URL", `https://${DOMAIN}`, "homepage address");
  if (fe.get("NEXT_PUBLIC_APP_URL") !== `https://app.${DOMAIN}`) feSet("NEXT_PUBLIC_APP_URL", `https://app.${DOMAIN}`, "app address");
}
const gid = be.get("GOOGLE_CLIENT_ID");
if (isPlaceholder(fe.get("NEXT_PUBLIC_GOOGLE_CLIENT_ID")) && !isPlaceholder(gid)) feSet("NEXT_PUBLIC_GOOGLE_CLIENT_ID", gid, "copied from the backend's GOOGLE_CLIENT_ID (must be the same)");
if (fe.get("NEXT_PUBLIC_DARK_MODE_PREVIEW") === "true") feSet("NEXT_PUBLIC_DARK_MODE_PREVIEW", "false", "turned off for launch");
if (isPlaceholder(fe.get("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY"))) todo.push(["frontend/.env.local", "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY", "a browser key restricted to your site's address"]);
if (isPlaceholder(fe.get("NEXT_PUBLIC_API_URL")) && !DOMAIN) todo.push(["frontend/.env.local", "NEXT_PUBLIC_API_URL", "on the live server run with --domain yourdomain"]);

/* ---------------- manifest.json ---------------- */
let manifest;
try { manifest = JSON.parse(fs.readFileSync(MANIFEST, "utf8")); } catch {}
if (manifest) {
  if (manifest.theme_color !== "#3F6614") { manifest.theme_color = "#3F6614"; changes.manifest.push("theme_color: brand green #3F6614 (phone status bar)"); }
  if (!manifest.background_color) { manifest.background_color = "#F3EDE1"; changes.manifest.push("background_color: #F3EDE1 (splash screen)"); }
  for (const icon of manifest.icons || []) {
    const p = path.join(ROOT, "frontend", "public", String(icon.src || "").replace(/^\//, ""));
    if (!fs.existsSync(p)) todo.push(["frontend/public", icon.src, "icon file missing (batch 18 adds icons/icon-192.png, icon-512.png, icon-maskable-512.png)"]);
  }
} else {
  todo.push(["frontend/public", "manifest.json", "not found or not valid JSON; can't set the theme colour"]);
}

/* ---------------- report + write ---------------- */
const total = changes.backend.length + changes.frontend.length + changes.manifest.length;
console.log(`${APPLY ? "Changing" : "Would change"} ${total} setting(s)${DOMAIN ? ` (live domain: ${DOMAIN})` : ""}:`);
for (const [file, list] of [["backend/.env", changes.backend], ["frontend/.env.local", changes.frontend], ["frontend/public/manifest.json", changes.manifest]]) {
  if (!list.length) continue;
  console.log(`\n  ${file}`);
  list.forEach((c) => console.log(`    - ${c}`));
}
if (!total) console.log("  nothing to fill automatically.");

if (todo.length) {
  console.log(`\nStill needs you (${todo.length}):`);
  for (const [where, key, what] of todo) console.log(`  [${where}] ${key}: ${what}`);
}

if (!APPLY) {
  console.log(`\nNothing written. To apply, run:  node setup-env.js --apply${DOMAIN ? ` --domain ${DOMAIN}` : ""}`);
  process.exit(0);
}
const backupAndWrite = (file, content) => {
  if (fs.existsSync(file)) fs.copyFileSync(file, file.replace(/(\.env(\.local)?)$/, "$1.before-setup").replace(/manifest\.json$/, "manifest.before-setup.json"));
  fs.writeFileSync(file, content);
};
if (changes.backend.length) backupAndWrite(BACKEND_ENV, be.text());
if (changes.frontend.length) backupAndWrite(FRONTEND_ENV, fe.text());
if (changes.manifest.length) backupAndWrite(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
console.log("\nSaved. Copies of the old files are next to them (*.before-setup). Restart the backend and frontend.");
if (changes.frontend.length) console.log("The frontend reads .env.local when it builds: restart npm run dev, or rebuild for production.");
