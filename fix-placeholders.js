#!/usr/bin/env node
/*
 * HouseHunter: fill in the launch placeholders.
 *
 * Run from the househunter folder (the one that holds frontend/ and backend/):
 *   node fix-placeholders.js           -> dry run, shows what would change
 *   node fix-placeholders.js --apply   -> writes the changes
 *
 * Safe to run twice: anything already replaced is reported as "already done".
 * LEGAL_IS_DRAFT is left alone, so the "pending legal review" banner stays
 * until a lawyer has approved the Terms and Privacy text.
 */
const fs = require("fs");
const path = require("path");

const APPLY = process.argv.includes("--apply");

// ---- Decided values -------------------------------------------------------
const V = {
  entity: "HouseHunter Technologies Ltd",
  address: "12 Admiralty, Lekki Expressway, Lagos",
  supportEmail: "support@househunter.ng",
  privacyEmail: "privacy@househunter.ng",
  courts: "Lagos State",
  lastUpdated: "18 December 2026",
  serviceFeePercent: "10",
  themeColor: "#3F6614",
};

// Wording kept free of quote marks and apostrophes so it is safe inside JSX.
const LIABILITY =
  "To the extent the law allows, our total liability to you for any claim arising from HouseHunter is limited to the fees you paid us in the 12 months before the claim. We are not liable for indirect or consequential losses, such as loss of profit or opportunity.";
const DISPUTES =
  "Before starting court action, please contact us at the support address above. We will try to resolve the matter within 30 days.";
const SHARING =
  "We share data only with the services that run HouseHunter for us: Paystack (payments), Youverify (NIN checks), Brevo (text messages), Google (sign-in and maps), Cloudflare (video and file storage), Sentry (error reports, if enabled) and our email provider. Each receives only what it needs for that job.";

// ---- Edits: [file, label, find (string or RegExp), replacement, doneCheck] --
const edits = [
  ["frontend/lib/legal-config.ts", "Company name", "[LEGAL ENTITY NAME]", V.entity],
  ["frontend/lib/legal-config.ts", "Registered address", "[REGISTERED ADDRESS, NIGERIA]", V.address],
  ["frontend/lib/legal-config.ts", "Support email", "[SUPPORT EMAIL]", V.supportEmail],
  ["frontend/lib/legal-config.ts", "Privacy email", "[PRIVACY / DATA PROTECTION EMAIL]", V.privacyEmail],
  ["frontend/lib/legal-config.ts", "Courts state", "[STATE]", V.courts],
  ["frontend/lib/legal-config.ts", "Last updated date", /(LEGAL_LAST_UPDATED\s*(?::\s*string\s*)?=\s*)(["'`])\[DATE\]\2/, `$1"${V.lastUpdated}"`],

  ["frontend/app/terms/page.tsx", "Terms s.13 liability", "[LIMITATION OF LIABILITY — to be settled on legal review.]", LIABILITY],
  ["frontend/app/terms/page.tsx", "Terms s.15 disputes", "[ARBITRATION CLAUSE, IF ANY — to be settled on legal review.]", DISPUTES],

  ["frontend/app/privacy/page.tsx", "Privacy s.10 + data sharing", "[CONFIRM BEFORE LAUNCH.]", SHARING],

  ["frontend/public/manifest.json", "Theme colour", /("theme_color"\s*:\s*")#F3EDE1(")/i, `$1${V.themeColor}$2`],

  ["backend/.env.example", "Service fee (example)", /^SERVICE_FEE_PERCENT_OF_RENT=.*$/m, `SERVICE_FEE_PERCENT_OF_RENT=${V.serviceFeePercent}`],
];

// backend/.env: set the fee, adding the line if it is missing.
const ENV_FILE = "backend/.env";

// ---------------------------------------------------------------------------
const cache = new Map();
const read = (f) => {
  if (!cache.has(f)) cache.set(f, fs.existsSync(f) ? fs.readFileSync(f, "utf8") : null);
  return cache.get(f);
};

const report = { changed: [], done: [], missing: [], noFile: [] };

for (const [file, label, find, repl] of edits) {
  const text = read(file);
  if (text === null) { report.noFile.push(`${label} (${file} not found)`); continue; }
  const hit = typeof find === "string" ? text.includes(find) : find.test(text);
  if (hit) {
    const next = typeof find === "string" ? text.split(find).join(repl) : text.replace(find, repl);
    if (next === text) { report.done.push(label); continue; }
    cache.set(file, next);
    report.changed.push(`${label}  ->  ${file}`);
  } else {
    const plain = typeof repl === "string" ? repl.replace(/\$\d/g, "") : "";
    if (plain && text.includes(plain.slice(0, 40))) report.done.push(label);
    else report.missing.push(`${label} (${file})`);
  }
}

{
  const text = read(ENV_FILE);
  const line = `SERVICE_FEE_PERCENT_OF_RENT=${V.serviceFeePercent}`;
  if (text === null) {
    report.noFile.push(`Service fee (${ENV_FILE} not found; set it on the server)`);
  } else if (new RegExp(`^${line}\\s*$`, "m").test(text)) {
    report.done.push("Service fee (.env)");
  } else if (/^SERVICE_FEE_PERCENT_OF_RENT=.*$/m.test(text)) {
    cache.set(ENV_FILE, text.replace(/^SERVICE_FEE_PERCENT_OF_RENT=.*$/m, line));
    report.changed.push(`Service fee (.env)  ->  ${ENV_FILE}`);
  } else {
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    cache.set(ENV_FILE, text.replace(/\s*$/, "") + eol + line + eol);
    report.changed.push(`Service fee (.env, line added)  ->  ${ENV_FILE}`);
  }
}

if (APPLY) {
  const original = new Map();
  for (const f of cache.keys()) if (fs.existsSync(f)) original.set(f, fs.readFileSync(f, "utf8"));
  for (const [f, t] of cache) if (t !== null && t !== original.get(f)) fs.writeFileSync(f, t, "utf8");
}

const show = (title, list) => { if (list.length) { console.log(`\n${title}`); list.forEach((x) => console.log("  - " + x)); } };
console.log(APPLY ? "HouseHunter placeholders: APPLIED" : "HouseHunter placeholders: DRY RUN (nothing written; add --apply)");
show("Changed:", report.changed);
show("Already done:", report.done);
show("Not found (fix by hand, or send me the file):", report.missing);
show("File missing:", report.noFile);

if (!fs.existsSync("frontend") || !fs.existsSync("backend")) {
  console.log("\nWarning: run this from the househunter folder that contains frontend/ and backend/.");
}
