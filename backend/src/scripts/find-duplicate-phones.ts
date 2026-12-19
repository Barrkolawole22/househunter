/**
 * One-time check: finds accounts sharing the same phone number. Run this BEFORE
 * deploying the new unique index on User.phone (models/User.ts) — if any duplicates
 * exist (and before this fix, they could), MongoDB will fail to build that index and
 * the constraint silently won't be enforced until the duplicates are resolved.
 *
 * This only reports — it changes nothing. Pick which account in each group should
 * keep the number, then either delete/suspend the others from /admin/users or have
 * them use the "forgot password" + "change phone" flow to set a different one.
 *
 * Usage:
 *   npx tsx src/scripts/find-duplicate-phones.ts
 */
import "dotenv/config";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { UserModel } from "../models/User.js";
import { normalizePhone } from "../utils/phone.js";

async function main() {
  await mongoose.connect(env.mongodbUri);

  const users = await UserModel.find({}, { name: 1, email: 1, phone: 1, createdAt: 1, role: 1 });
  const byPhone = new Map<string, typeof users>();
  for (const u of users) {
    const key = normalizePhone(u.phone);
    byPhone.set(key, [...(byPhone.get(key) ?? []), u]);
  }

  const duplicates = [...byPhone.entries()].filter(([, group]) => group.length > 1);

  if (duplicates.length === 0) {
    console.log("No duplicate phone numbers found — safe to deploy the unique index.");
  } else {
    console.log(`Found ${duplicates.length} phone number(s) shared by more than one account:\n`);
    for (const [phone, group] of duplicates) {
      console.log(`Phone ${phone} (normalized) — ${group.length} accounts:`);
      for (const u of group) {
        console.log(
          `  - ${u._id} | ${u.name} | ${u.email} | role=${u.role} | stored as "${u.phone}" | created ${u.createdAt?.toISOString()}`
        );
      }
      console.log("");
    }
    console.log("Resolve these (merge, delete, or change one account's number) before relying on the unique index.");
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
