#!/usr/bin/env node
/*
 * GoodNeighbour settings check (batch 14).
 *
 * Run from the househunter folder:
 *   node fix-env.js            -> dry run: shows what it would do, changes nothing
 *   node fix-env.js --apply    -> makes the changes
 *
 * What it does:
 *   1. Lists settings the backend code reads that are missing from backend/.env
 *      (names only, never values).
 *   2. Adds the three money settings that are missing, with the values the app
 *      already uses by default, so they are visible and easy to change:
 *      VIEWING_DEPOSIT_AMOUNT=30000, OCCUPANT_INCENTIVE_AMOUNT=25000, LOW_RENT_THRESHOLD=150000
 *   3. NIN key name: your .env has KYC_PROVIDER_API_KEY, but the code may read
 *      KYC_API_KEY. If the code reads KYC_API_KEY and not the other, it adds
 *      KYC_API_KEY with the same value (your old line stays).
 *   4. Checks frontend/.env.local for NEXT_PUBLIC_API_URL.
 *   5. The stray folder named "backend/src/{config,db,models,...}" (made by a
 *      mkdir command that PowerShell didn't expand): removes it only if it is
 *      empty; otherwise lists what's inside.
 * A copy of backend/.env is saved as backend/.env.before-batch14 before any change.
 */
const fs = require("fs");
const path = require("path");
const APPLY = process.argv.includes("--apply");
const ROOT = process.cwd();
const say = (s = "") => console.log(s);

const ENV = path.join(ROOT, "backend", ".env");
if (!fs.existsSync(path.join(ROOT, "backend"))) {
  console.error("Run this from the househunter folder (the one with backend/ and frontend/).");
  process.exit(1);
}

// ---- What the backend code reads ------------------------------------------
function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "dist", "build", ".git"].includes(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, acc);
    else if (/\.(t|j)s$/.test(e.name)) acc.push(f);
  }
  return acc;
}
const src = fs.existsSync(path.join(ROOT, "backend", "src")) ? walk(path.join(ROOT, "backend", "src")) : [];
const used = new Set();
for (const f of src) {
  const t = fs.readFileSync(f, "utf8");
  for (const m of t.matchAll(/process\.env\.([A-Z0-9_]+)|process\.env\[\s*["'`]([A-Z0-9_]+)["'`]\s*\]|\b(?:str|num|bool|int|env|required|optional|get)\(\s*["'`]([A-Z][A-Z0-9_]{2,})["'`]/g)) {
    used.add(m[1] || m[2] || m[3]);
  }
}

// ---- Read backend/.env ------------------------------------------------------
const raw = fs.existsSync(ENV) ? fs.readFileSync(ENV, "utf8") : "";
const eol = raw.includes("\r\n") ? "\r\n" : "\n";
const vals = new Map();
raw.split(/\r?\n/).forEach((l) => {
  const m = l.match(/^\s*([A-Z0-9_]+)\s*=(.*)$/);
  if (m) vals.set(m[1], m[2].trim());
});
const has = (k) => vals.has(k) && vals.get(k) !== "";

say(APPLY ? "GoodNeighbour settings check: APPLYING" : "GoodNeighbour settings check: DRY RUN (add --apply to make changes)");
say(`backend/.env: ${vals.size} settings. Backend code reads ${used.size} settings.`);

// 1. Missing
const missing = [...used].filter((k) => !vals.has(k) && !/^NODE_ENV$|^npm_/.test(k)).sort();
say(`\n1. Read by the code but not in backend/.env (${missing.length}). Defaults apply for these:`);
say(missing.length ? "   " + missing.join(", ") : "   (none)");
const unused = [...vals.keys()].filter((k) => used.size && !used.has(k)).sort();
say(`\n   In backend/.env but never read by the code (${unused.length}), safe to remove later:`);
say(unused.length ? "   " + unused.join(", ") : "   (none)");

// 2 + 3. Lines to add
const add = [];
for (const [k, v] of [["VIEWING_DEPOSIT_AMOUNT", "30000"], ["OCCUPANT_INCENTIVE_AMOUNT", "25000"], ["LOW_RENT_THRESHOLD", "150000"]]) {
  if (!vals.has(k)) add.push([k, v, "money setting, same as the current default"]);
}
const readsNew = used.has("KYC_API_KEY"), readsOld = used.has("KYC_PROVIDER_API_KEY");
say("\n3. NIN check key:");
if (readsNew && !readsOld && has("KYC_PROVIDER_API_KEY") && !has("KYC_API_KEY")) {
  add.push(["KYC_API_KEY", vals.get("KYC_PROVIDER_API_KEY"), "copied from KYC_PROVIDER_API_KEY, which the code does not read"]);
  say("   The code reads KYC_API_KEY, but your key is under KYC_PROVIDER_API_KEY. NIN checks can't use it. Fixing.");
} else if (readsOld) {
  say("   The code reads KYC_PROVIDER_API_KEY. Your .env is correct.");
} else if (has("KYC_API_KEY")) {
  say("   KYC_API_KEY is set. OK.");
} else {
  say("   Couldn't tell which name the code reads. Check backend/src/config for KYC.");
}

say(`\n2. Lines to add to backend/.env (${add.length}):`);
add.forEach(([k, , why]) => say(`   ${k}  (${why})`));
if (!add.length) say("   (nothing to add)");

if (APPLY && add.length) {
  fs.copyFileSync(ENV, ENV + ".before-batch14");
  const block = [eol + "# Added by batch 14 (fix-env.js)", ...add.map(([k, v]) => `${k}=${v}`)].join(eol) + eol;
  fs.writeFileSync(ENV, raw.replace(/\s*$/, "") + eol + block, "utf8");
  say("   Done. Backup saved as backend/.env.before-batch14");
}

// 4. Frontend
say("\n4. Frontend settings:");
const fe = path.join(ROOT, "frontend", ".env.local");
const feRaw = fs.existsSync(fe) ? fs.readFileSync(fe, "utf8") : "";
if (/^\s*NEXT_PUBLIC_API_URL\s*=\s*\S+/m.test(feRaw)) say("   NEXT_PUBLIC_API_URL is set. OK.");
else say("   NEXT_PUBLIC_API_URL is not set, so the app uses http://localhost:4000. Fine on your laptop;\n   on the live server set it to https://api.househunter.ng (or wherever the backend runs).");

// 5. Stray folder
say("\n5. Stray folder from a mkdir that didn't expand:");
const srcDir = path.join(ROOT, "backend", "src");
const stray = fs.existsSync(srcDir) ? fs.readdirSync(srcDir).filter((n) => n.startsWith("{") && n.includes(",")) : [];
if (!stray.length) say("   (none found)");
for (const n of stray) {
  const full = path.join(srcDir, n);
  const files = [];
  (function list(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); e.isDirectory() ? list(f) : files.push(path.relative(ROOT, f)); } })(full);
  if (files.length) {
    say(`   backend/src/${n} has ${files.length} file(s), so it was left alone:`);
    files.slice(0, 20).forEach((f) => say("     " + f));
  } else if (APPLY) {
    fs.rmSync(full, { recursive: true });
    say(`   Removed empty folder backend/src/${n}`);
  } else {
    say(`   backend/src/${n} is empty. It will be removed with --apply.`);
  }
}
say("\nRestart the backend after --apply so it picks up the changes.");
