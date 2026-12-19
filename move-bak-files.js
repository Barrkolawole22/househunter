#!/usr/bin/env node
/*
 * Moves the old "*.bak-YYYYMMDD-HHMMSS" copies out of your source folders
 * (the scan found about 1,246 of them in backend/src and frontend) into one folder,
 * _old_backups/, keeping their paths. Nothing is deleted: look through
 * _old_backups/ and delete it yourself when you're happy.
 *
 * Run from the househunter folder:
 *   node move-bak-files.js            -> dry run, lists what would move
 *   node move-bak-files.js --apply    -> moves them
 */
const fs = require("fs");
const path = require("path");
const APPLY = process.argv.includes("--apply");
const ROOT = process.cwd();
const DEST = path.join(ROOT, "_old_backups");
const SKIP = new Set(["node_modules", ".next", ".git", "dist", "build", "_old_backups", "_to_delete"]);
const found = [];
(function walk(dir) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(full); }
    else if (/\.bak(-\d{8}-\d{6})?$|\.bak-\d{8}-\d{6}/.test(e.name)) found.push(full);
  }
})(ROOT);
const bytes = found.reduce((n, f) => n + fs.statSync(f).size, 0);
console.log(`${APPLY ? "Moving" : "Would move"} ${found.length} backup file(s), ${(bytes / 1048576).toFixed(1)} MB, into _old_backups/`);
const byFolder = {};
for (const f of found) { const d = path.relative(ROOT, path.dirname(f)); byFolder[d] = (byFolder[d] || 0) + 1; }
Object.entries(byFolder).sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([d, n]) => console.log(`  ${String(n).padStart(4)}  ${d}`));
if (!APPLY) { console.log("\nNothing moved. Run again with --apply to move them."); process.exit(0); }
for (const f of found) {
  const to = path.join(DEST, path.relative(ROOT, f));
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(f, to);
}
console.log("\nDone. Check the app still runs, then delete the _old_backups folder whenever you like.");
