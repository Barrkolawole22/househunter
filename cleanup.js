#!/usr/bin/env node
/*
 * GoodNeighbour cleanup: deletes backup copies and temporary files.
 *
 * Run from the househunter folder:
 *   node cleanup.js                  -> dry run: lists what would be deleted, deletes nothing
 *   node cleanup.js --apply          -> deletes them
 *
 * Optional extras (add to either command):
 *   --build-cache   also delete frontend/.next and *.tsbuildinfo (rebuilt next time you run the app)
 *   --helpers       also delete the one-off scripts and READMEs from earlier batches
 *                   (fix-placeholders.js, move-bak-files.js, fix-env.js, inspect-househunter.js,
 *                   BATCH-*-README.txt, setup-env.js) and this script itself
 *
 * What counts as backup/temp:
 *   files:   *.bak  *.bak-20261201-101010  *.bak1  *.old  *.orig  *.rej  *.tmp  *.temp
 *            *.swp  *.swo  *~  .DS_Store  Thumbs.db  desktop.ini  npm-debug.log*  yarn-error.log*
 *   folders: _old_backups  _to_delete  (made by earlier cleanup steps)
 *
 * Never touched: node_modules, .git, .env files, uploads, and anything else.
 */
const fs = require("fs");
const path = require("path");

const APPLY = process.argv.includes("--apply");
const BUILD_CACHE = process.argv.includes("--build-cache");
const HELPERS = process.argv.includes("--helpers");
const ROOT = process.cwd();

if (!fs.existsSync(path.join(ROOT, "frontend")) || !fs.existsSync(path.join(ROOT, "backend"))) {
  console.error("Run this from the househunter folder (the one with frontend and backend inside).");
  process.exit(1);
}

const NEVER_ENTER = new Set(["node_modules", ".git", "uploads"]);
const TEMP_FOLDERS = new Set(["_old_backups", "_to_delete"]);
const TEMP_FILE = [
  /\.bak(\d*|[-.].*)?$/i, // x.bak, x.bak1, x.bak-20261201-101010, x.bak.ts
  /\.(old|orig|rej|tmp|temp|swp|swo)$/i,
  /~$/,
  /^(\.DS_Store|Thumbs\.db|desktop\.ini)$/i,
  /^(npm-debug|yarn-error|yarn-debug)\.log/i,
];
const isEnvFile = (name) => /^\.env/i.test(name);
const HELPER_FILES = new Set([
  "fix-placeholders.js",
  "move-bak-files.js",
  "fix-env.js",
  "inspect-househunter.js",
  "inspect-report.txt",
  "househunter-inspect-report.txt",
  "setup-env.js",
  "cleanup.js",
]);

const files = [];
const folders = [];

(function walk(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) {
      if (NEVER_ENTER.has(e.name)) continue;
      if (TEMP_FOLDERS.has(e.name)) { folders.push(full); continue; }
      if (BUILD_CACHE && e.name === ".next" && path.basename(dir) === "frontend") { folders.push(full); continue; }
      if (e.name === ".next" || e.name === "dist") continue; // build output: only with --build-cache
      walk(full);
      continue;
    }
    if (isEnvFile(e.name)) continue;
    const atRoot = dir === ROOT;
    if (TEMP_FILE.some((re) => re.test(e.name))) files.push(full);
    else if (BUILD_CACHE && /\.tsbuildinfo$/.test(e.name)) files.push(full);
    else if (HELPERS && atRoot && (HELPER_FILES.has(e.name) || /^BATCH-\d+[a-z]?-README\.txt$/i.test(e.name))) files.push(full);
  }
})(ROOT);

function sizeOf(p) {
  try {
    const st = fs.statSync(p);
    if (!st.isDirectory()) return st.size;
    return fs.readdirSync(p).reduce((n, c) => n + sizeOf(path.join(p, c)), 0);
  } catch {
    return 0;
  }
}
function countIn(p) {
  try {
    return fs.readdirSync(p, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? countIn(path.join(p, e.name)) : 1), 0);
  } catch {
    return 0;
  }
}

const mb = (n) => (n / 1048576).toFixed(1) + " MB";
const totalBytes = files.reduce((n, f) => n + sizeOf(f), 0) + folders.reduce((n, d) => n + sizeOf(d), 0);

console.log(`${APPLY ? "Deleting" : "Would delete"}: ${files.length} file(s) and ${folders.length} folder(s), ${mb(totalBytes)} in total\n`);
for (const d of folders) console.log(`  [folder] ${path.relative(ROOT, d)}  (${countIn(d)} files, ${mb(sizeOf(d))})`);

const byFolder = {};
for (const f of files) {
  const d = path.relative(ROOT, path.dirname(f)) || ".";
  byFolder[d] = (byFolder[d] || 0) + 1;
}
const rows = Object.entries(byFolder).sort((a, b) => b[1] - a[1]);
rows.slice(0, 30).forEach(([d, n]) => console.log(`  ${String(n).padStart(5)}  ${d}`));
if (rows.length > 30) console.log(`  ... and ${rows.length - 30} more folders`);
if (files.length && files.length <= 15) files.forEach((f) => console.log(`         ${path.relative(ROOT, f)}`));

if (!APPLY) {
  console.log("\nNothing deleted. To delete these, run:  node cleanup.js --apply" + (BUILD_CACHE ? " --build-cache" : "") + (HELPERS ? " --helpers" : ""));
  process.exit(0);
}

let failed = 0;
for (const f of files) {
  try { fs.rmSync(f, { force: true }); } catch (err) { failed++; console.error(`  couldn't delete ${path.relative(ROOT, f)}: ${err.code || err.message}`); }
}
for (const d of folders) {
  try { fs.rmSync(d, { recursive: true, force: true }); } catch (err) { failed++; console.error(`  couldn't delete ${path.relative(ROOT, d)}: ${err.code || err.message}`); }
}
console.log(failed ? `\nDone, but ${failed} item(s) couldn't be deleted (open in an editor or a running dev server? close it and run again).` : "\nDone. Restart the app and check it still runs.");
