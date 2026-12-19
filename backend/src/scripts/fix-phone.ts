/**
 * Repairs the phone number on one account, found by email, and marks it verified so
 * the next login goes straight in without texting a code.
 *
 * For accounts whose phone field holds something that isn't a phone number (an
 * email typed into the wrong box), which makes every login or Google sign-in fail
 * with "Internal server error" when the app tries to text that "number".
 *
 * Usage (from the backend folder):
 *   npx tsx src/scripts/fix-phone.ts you@gmail.com 08031234567
 *   npx tsx src/scripts/fix-phone.ts --list      (shows every account with a bad phone)
 */
import "dotenv/config";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { UserModel } from "../models/User.js";
import { normalizePhone } from "../utils/phone.js";

// Same check as isDialablePhone in utils/phone.ts (batch 6), kept here so this
// script also works before batch 6 is applied.
const isDialablePhone = (p: string | undefined | null) =>
  Boolean(p) && /^\+?\d{10,15}$/.test(normalizePhone(p as string)) && !normalizePhone(p as string).startsWith("+000");

async function main() {
  const [emailArg, phoneArg] = process.argv.slice(2);
  await mongoose.connect(env.mongodbUri);

  if (!emailArg || emailArg === "--list") {
    const users = await UserModel.find({}, { email: 1, phone: 1, phoneVerified: 1, role: 1 }).lean();
    const bad = users.filter((u) => !isDialablePhone(u.phone) && !String(u.phone).startsWith("+000"));
    if (bad.length === 0) console.log("Every account has a valid phone number.");
    for (const u of bad) {
      console.log(`${u.email}  (role: ${u.role})  phone: "${u.phone}"  verified: ${u.phoneVerified}`);
    }
    if (!emailArg) console.log("\nTo fix one:  npx tsx src/scripts/fix-phone.ts <email> <phone>");
    await mongoose.disconnect();
    return;
  }

  if (!phoneArg || !isDialablePhone(phoneArg)) {
    console.error("Give a real phone number, e.g.  npx tsx src/scripts/fix-phone.ts you@gmail.com 08031234567");
    process.exit(1);
  }
  const phone = normalizePhone(phoneArg);
  const user = await UserModel.findOne({ email: emailArg.toLowerCase() });
  if (!user) {
    console.error(`No account with the email ${emailArg}. Run with --list to see accounts with a bad phone.`);
    process.exit(1);
  }
  const taken = await UserModel.findOne({ phone, _id: { $ne: user._id } }, { email: 1 }).lean();
  if (taken) {
    console.error(`${phone} is already used by ${taken.email}. Use a different number.`);
    process.exit(1);
  }

  const before = user.phone;
  user.phone = phone;
  user.phoneVerified = true;
  user.set("phoneOtp", undefined);
  await user.save();
  console.log(`Fixed ${user.email}: phone "${before}" -> ${phone}, marked verified. Log in again now.`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
