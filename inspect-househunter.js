#!/usr/bin/env node
/*
 * GoodNeighbour project inspector (batch 13).
 *
 * Run from the househunter folder (the one with frontend/ and backend/):
 *   node inspect-househunter.js
 *
 * It only READS files. It writes one report, househunter-inspect-report.txt,
 * which you can send back so the next batch matches your real code.
 *
 * What it looks for:
 *   1. Admin files and folders, and when each was last changed
 *   2. Admin access checks in the backend (isAdmin, requireAdmin, role checks)
 *   3. Whether admin screens use the backend fee settings or typed-in numbers
 *   4. Every frontend page (route) and every backend API route
 *   5. Login/session details (cookie or token names), search filter names,
 *      the /api/config/public response and the listings endpoint
 *   6. .env setting NAMES only (never their values)
 *
 * Secrets are never printed: .env values are skipped, and anything that looks
 * like a key or token in a code line is replaced with [hidden].
 */
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "dist", "build", "out", "coverage", ".turbo", ".vercel", "uploads", "_to_delete"]);
const CODE_EXT = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".json"]);
const MAX_FILE = 400 * 1024;

const lines = [];
const out = (s = "") => lines.push(s);
const rel = (p) => path.relative(ROOT, p).split(path.sep).join("/");

function redact(s) {
  return s
    .replace(/(sk|pk)_(live|test)_[A-Za-z0-9]+/g, "[hidden]")
    .replace(/(mongodb(\+srv)?:\/\/)[^\s'"`]+/g, "$1[hidden]")
    .replace(/(xkeysib-|SG\.|AIza)[A-Za-z0-9_\-.]+/g, "[hidden]")
    .replace(/(["'`])[A-Za-z0-9_\-+/=]{32,}\1/g, "$1[hidden]$1")
    .replace(/((secret|password|passwd|token|apikey|api_key|private_key)\s*[:=]\s*)(["'`])[^"'`]+\3/gi, "$1$3[hidden]$3");
}
const clip = (s, n = 170) => { const t = redact(s.trim()); return t.length > n ? t.slice(0, n) + " …" : t; };
const fmtDate = (d) => d.toISOString().slice(0, 16).replace("T", " ");

// ---- Walk the project ------------------------------------------------------
const files = [];
const dirs = [];
function walk(dir) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name) || e.name.startsWith(".")) continue;
      dirs.push(full);
      walk(full);
    } else if (e.isFile()) {
      files.push(full);
    }
  }
}
const parts = ["frontend", "backend"].filter((d) => fs.existsSync(path.join(ROOT, d)));
if (!parts.length) {
  console.error("Can't find frontend/ or backend/ here. Run this from the househunter folder.");
  process.exit(1);
}
parts.forEach((p) => walk(path.join(ROOT, p)));

const code = files.filter((f) => CODE_EXT.has(path.extname(f)) && !/package-lock\.json$|\.min\.js$/.test(f));
const cache = new Map();
function read(f) {
  if (!cache.has(f)) {
    let t = "";
    try { if (fs.statSync(f).size <= MAX_FILE) t = fs.readFileSync(f, "utf8"); } catch {}
    cache.set(f, t);
  }
  return cache.get(f);
}
function grep(fileList, re, max = 400) {
  const hits = [];
  for (const f of fileList) {
    const t = read(f);
    if (!t) continue;
    const ls = t.split(/\r?\n/);
    for (let i = 0; i < ls.length; i++) {
      re.lastIndex = 0;
      if (re.test(ls[i])) { hits.push({ f, n: i + 1, line: ls[i] }); if (hits.length >= max) return hits; }
    }
  }
  return hits;
}
const show = (hits, max = 60) => {
  if (!hits.length) { out("  (none found)"); return; }
  hits.slice(0, max).forEach((h) => out(`  ${rel(h.f)}:${h.n}  ${clip(h.line)}`));
  if (hits.length > max) out(`  … and ${hits.length - max} more`);
};
const mtime = (f) => { try { return fs.statSync(f).mtime; } catch { return new Date(0); } };

out("GoodNeighbour project inspection");
out(`Run: ${fmtDate(new Date())}   Folder: ${path.basename(ROOT)}`);
out(`Scanned ${files.length} files (${code.length} code files) in ${parts.join(", ")}`);

// ---- 1. Admin files and folders ------------------------------------------
out("\n==================== 1. ADMIN FILES AND FOLDERS ====================");
const adminRe = /admin|dashboard|backoffice|moderat|staff/i;
const adminDirs = dirs.filter((d) => adminRe.test(path.basename(d)));
const adminFiles = files.filter((f) => adminRe.test(rel(f)) && CODE_EXT.has(path.extname(f)));
out(`Folders (${adminDirs.length}):`);
adminDirs.length ? adminDirs.forEach((d) => out(`  ${rel(d)}/`)) : out("  (none found)");
out(`\nFiles (${adminFiles.length}), newest first, with last-changed date:`);
const recentAll = code.map(mtime).sort((a, b) => b - a);
const newestCode = recentAll[0] || new Date(0);
adminFiles.sort((a, b) => mtime(b) - mtime(a)).slice(0, 150).forEach((f) => out(`  ${fmtDate(mtime(f))}  ${rel(f)}`));
if (!adminFiles.length) out("  (none found)");
out(`\nNewest code change anywhere: ${fmtDate(newestCode)}`);
if (adminFiles.length) {
  const newestAdmin = mtime(adminFiles[0]);
  const days = Math.round((newestCode - newestAdmin) / 86400000);
  out(`Newest admin change:         ${fmtDate(newestAdmin)}${days > 0 ? `  (${days} day(s) older than the newest code change)` : "  (up to date with recent changes)"}`);
}

// Frontend admin routes
const pageFiles = files.filter((f) => {
  const r = rel(f);
  if (/^frontend\/(src\/)?app\/.*\/?page\.(t|j)sx?$/.test(r)) return true;
  return /^frontend\/(src\/)?pages\/.*\.(t|j)sx?$/.test(r) && !/\/(_app|_document|_error)\.|\/pages\/api\//.test(r);
});
const routeOf = (f) => {
  let r = rel(f).replace(/^frontend\/(src\/)?/, "");
  if (r.startsWith("app/")) r = r.replace(/^app/, "").replace(/\/page\.(t|j)sx?$/, "");
  else r = r.replace(/^pages/, "").replace(/\.(t|j)sx?$/, "").replace(/\/index$/, "");
  r = r.replace(/\/\([^)]*\)/g, ""); // route groups
  return r || "/";
};
const adminRoutes = pageFiles.filter((f) => adminRe.test(rel(f))).map(routeOf);
out("\nAdmin pages you can open in the browser (with an admin account):");
adminRoutes.length ? [...new Set(adminRoutes)].sort().forEach((r) => out(`  http://localhost:3000${r}`)) : out("  (no admin pages found in the frontend)");

// ---- 2. Admin access checks ----------------------------------------------
out("\n==================== 2. ADMIN ACCESS CHECKS ====================");
show(grep(code, /isAdmin|requireAdmin|adminOnly|ensureAdmin|verifyAdmin|role\s*[!=]==?\s*['"`](super)?admin|roles?\.includes\(\s*['"`]admin|['"`]admin['"`]\s*[,\]]|ADMIN_(EMAILS?|KEY|TOKEN|SECRET)/));
out("\nHow an account becomes admin (scripts, seeds, role fields):");
show(grep(code.filter((f) => /seed|script|migrat|model|schema|user/i.test(rel(f))), /role|isAdmin|admin/i), 30);

// ---- 3. Fees inside admin: settings or typed-in? -------------------------
out("\n==================== 3. FEES IN ADMIN SCREENS ====================");
const adminCode = adminFiles.filter((f) => /\.(t|j)sx?$/.test(f));
out("Uses backend settings / public config:");
show(grep(adminCode, /config\/public|VIEWING_DEPOSIT_AMOUNT|OCCUPANT_COMMITMENT_FEE|OCCUPANT_INCENTIVE_AMOUNT|SERVICE_FEE_PERCENT_OF_RENT|LOW_RENT_THRESHOLD|usePublicConfig|publicConfig/), 30);
out("\nNumbers typed in directly (may be out of date):");
show(grep(adminCode, /\b(30[,_]?000|25[,_]?000|1[,_]?000|150[,_]?000)\b|\b(2|20)\s*%|percent\s*[:=]\s*(2|20)\b/), 40);

// ---- 4. Routes -------------------------------------------------------------
out("\n==================== 4. FRONTEND PAGES ====================");
[...new Set(pageFiles.map(routeOf))].sort().forEach((r) => out(`  ${r}`));
if (!pageFiles.length) out("  (none found)");

out("\n==================== 4b. BACKEND API ROUTES ====================");
const backendCode = code.filter((f) => /^backend\//.test(rel(f)) && /\.(t|j)s$/.test(f));
out("Mounted routers (app.use):");
show(grep(backendCode, /app\.use\(\s*['"`]\/|router\.use\(\s*['"`]\//), 80);
out("\nEndpoints:");
show(grep(backendCode, /\b(router|app|r)\.(get|post|put|patch|delete)\(\s*['"`]/), 300);

// ---- 5. Login, search, config, listings ----------------------------------
out("\n==================== 5. LOGIN, SEARCH, CONFIG, LISTINGS ====================");
out("Login/session cookie or token names:");
show(grep(code, /res\.cookie\(|cookies\(\)\.(get|set)\(|cookies\.(get|set)\(|localStorage\.(get|set)Item\(|sessionStorage\.(get|set)Item\(|Authorization['"`]?\s*:/), 40);
out("\nExisting middleware (frontend):");
const mw = files.filter((f) => /^frontend\/(src\/)?middleware\.(t|j)s$/.test(rel(f)));
mw.length ? mw.forEach((f) => out(`  ${rel(f)}`)) : out("  (no frontend/middleware file)");
out("\nSearch filter names the listings page reads:");
show(grep(code.filter((f) => /^frontend\//.test(rel(f))), /searchParams\.get\(\s*['"`]|useSearchParams|query\.(q|city|beds|bedrooms|minRent|maxRent|area)\b/), 40);
out("\nSearch filters the backend accepts:");
show(grep(backendCode.filter((f) => /listing|search/i.test(rel(f))), /req\.query\.\w+|const\s*\{[^}]*\}\s*=\s*req\.query/), 40);
out("\nPublic config route (what the homepage reads for fees):");
const cfg = grep(backendCode, /config\/public|['"`]\/public['"`]/, 10);
show(cfg, 10);
for (const h of cfg.slice(0, 2)) {
  const ls = read(h.f).split(/\r?\n/);
  out(`  --- ${rel(h.f)} lines ${h.n}-${Math.min(ls.length, h.n + 25)} ---`);
  ls.slice(h.n - 1, h.n + 25).forEach((l, i) => out(`  ${String(h.n + i).padStart(5)}  ${clip(l, 150)}`));
}
out("\nListings endpoints (what the homepage hero tries: GET /api/listings?limit=12&sort=newest):");
show(grep(backendCode, /['"`]\/(api\/)?listings?['"`/?]/), 30);
out("\nListing fields (schema/model):");
const model = backendCode.filter((f) => /listing/i.test(path.basename(f)) && /model|schema/i.test(rel(f)));
model.forEach((f) => {
  out(`  --- ${rel(f)} ---`);
  read(f).split(/\r?\n/).filter((l) => /^\s{2,6}\w+\s*:/.test(l)).slice(0, 60).forEach((l) => out(`    ${clip(l, 120)}`));
});
if (!model.length) out("  (no listing model file found)");

// ---- 6. .env names only --------------------------------------------------
out("\n==================== 6. SETTINGS NAMES (.env, values hidden) ====================");
for (const p of ["backend/.env", "backend/.env.example", "frontend/.env.local", "frontend/.env", "frontend/.env.example"]) {
  const f = path.join(ROOT, p);
  if (!fs.existsSync(f)) continue;
  const keys = fs.readFileSync(f, "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => /^[A-Z0-9_]+\s*=/.test(l))
    .map((l) => { const [k, ...v] = l.split("="); return `${k.trim()}${v.join("=").trim() ? "" : "  (empty)"}`; });
  out(`${p}: ${keys.length} settings`);
  out("  " + keys.join(", "));
}

const report = path.join(ROOT, "househunter-inspect-report.txt");
fs.writeFileSync(report, lines.join("\n") + "\n", "utf8");

// Short summary on screen
console.log(`\nGoodNeighbour inspection done.`);
console.log(`  Admin folders: ${adminDirs.length}   Admin files: ${adminFiles.length}   Admin pages: ${new Set(adminRoutes).size}`);
if (adminRoutes.length) console.log(`  Open: http://localhost:3000${[...new Set(adminRoutes)].sort()[0]}  (sign in with an admin account)`);
console.log(`  Frontend pages: ${new Set(pageFiles.map(routeOf)).size}   Backend endpoints found: ${grep(backendCode, /\b(router|app|r)\.(get|post|put|patch|delete)\(\s*['"`]/, 2000).length}`);
console.log(`\nFull report: ${rel(report)}  (no secrets in it; send it back to me)`);
