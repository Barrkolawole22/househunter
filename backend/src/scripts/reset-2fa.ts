/**
 * Turns off two-step sign-in for one account (lost phone, changed JWT_SECRET) and
 * signs that account out everywhere. Run on the server, from the backend folder:
 *
 *   npx tsx src/scripts/reset-2fa.ts someone@example.com
 *
 * Another admin can also do this from Admin > Users > View > "Reset two-step sign-in".
 */
import mongoose from "mongoose";
import { connectDb } from "../db/connection.js";
import { UserModel } from "../models/User.js";

async function main() {
  const email = process.argv[2];
  if (!email) {
    console.error("Usage: npx tsx src/scripts/reset-2fa.ts <email>");
    process.exit(1);
  }
  await connectDb();
  const user = await UserModel.findOneAndUpdate(
    { email: email.toLowerCase() },
    { $unset: { totp: "" }, $inc: { tokenVersion: 1 } },
    { new: true }
  );
  if (!user) {
    console.error(`No user found with email: ${email}`);
  } else {
    console.log(`✓ Two-step sign-in is off for ${user.email}. They've been signed out and can set it up again under Admin > Security.`);
  }
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
