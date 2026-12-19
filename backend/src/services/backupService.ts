import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import mongoose from "mongoose";
import { env } from "../config/env.js";

/**
 * App-level daily backup: dumps every collection in the connected database to a
 * timestamped, gzip-compressed JSON file, then prunes old backup folders with the
 * tiered retention in selectBackupsToDelete (daily for 30 days, then one per month for
 * 12). No mongodump binary required — this works purely through the existing Mongoose
 * connection, which is what makes it host-agnostic (see the caveat about ephemeral
 * disks in config/env.ts).
 *
 * This is a restore-by-hand safety net, not a point-in-time replica: a restore means
 * writing each collection's JSON back with a script, which is fine for disaster
 * recovery but isn't a substitute for real DB-level backups (e.g. Atlas's continuous
 * backup) if you have them.
 */
export async function runDatabaseBackup(): Promise<{ folder: string; collections: number }> {
  const db = mongoose.connection.db;
  if (!db) throw new Error("No active database connection");

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const folder = path.join(env.backupDir, stamp);
  await fs.mkdir(folder, { recursive: true });

  const collections = await db.listCollections().toArray();
  for (const { name } of collections) {
    const docs = await db.collection(name).find({}).toArray();
    const json = JSON.stringify(docs);
    const gzipped = zlib.gzipSync(json);
    await fs.writeFile(path.join(folder, `${name}.json.gz`), gzipped);
  }

  await pruneOldBackups();
  return { folder, collections: collections.length };
}

const BACKUP_NAME = /^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/;

/** Backup folders are named from an ISO timestamp (see runDatabaseBackup); anything
 *  else in the folder is left alone. */
export function parseBackupName(name: string): Date | null {
  const m = BACKUP_NAME.exec(name);
  if (!m) return null;
  const date = new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Tiered retention: keep everything newer than `dailyDays`; beyond that keep only the
 * first backup of each calendar month (UTC) until it is older than `monthlyMonths`
 * (approximated as 31 days each); delete the rest. Pure so it can be tested.
 */
export function selectBackupsToDelete(names: string[], now: Date, dailyDays: number, monthlyMonths: number): string[] {
  const dayMs = 86_400_000;
  const dated = names
    .map((name) => ({ name, date: parseBackupName(name) }))
    .filter((x): x is { name: string; date: Date } => x.date !== null)
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  const monthlyKeepers = new Set<string>();
  const seenMonths = new Set<string>();
  for (const { name, date } of dated) {
    const month = `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
    if (!seenMonths.has(month)) {
      seenMonths.add(month);
      monthlyKeepers.add(name);
    }
  }

  const dailyCutoff = now.getTime() - dailyDays * dayMs;
  const monthlyCutoff = now.getTime() - monthlyMonths * 31 * dayMs;
  return dated
    .filter(({ name, date }) => {
      const t = date.getTime();
      if (t >= dailyCutoff) return false;
      if (monthlyKeepers.has(name) && t >= monthlyCutoff) return false;
      return true;
    })
    .map((x) => x.name);
}

async function pruneOldBackups() {
  let entries: string[];
  try {
    entries = await fs.readdir(env.backupDir);
  } catch {
    return; // directory doesn't exist yet — nothing to prune
  }
  const doomed = selectBackupsToDelete(entries, new Date(), env.backupRetentionDays, env.backupMonthlyRetentionMonths);
  for (const name of doomed) {
    await fs.rm(path.join(env.backupDir, name), { recursive: true, force: true });
  }
}
