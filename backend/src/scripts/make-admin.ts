/**
 * One-time CLI to promote an existing user to role: "admin", without needing to
 * touch the database by hand. Admin accounts can't be created via /api/auth/register
 * on purpose (that route only allows renter/occupant) — this is the intended way to
 * get the first (or any) admin account.
 *
 * Usage:
 *   npm run make-admin -- someone@example.com
 */
import { connectDb } from "../db/connection.js";
import { UserModel } from "../models/User.js";
import mongoose from "mongoose";

async function main() {
  const email = process.argv[2];
  if (!email) {
    console.error("Usage: npm run make-admin -- <email>");
    process.exit(1);
  }

  await connectDb();

  const user = await UserModel.findOne({ email: email.toLowerCase() });
  if (!user) {
    console.error(`No user found with email: ${email}`);
    await mongoose.disconnect();
    process.exit(1);
  }
  if (user.deletedAt) {
    console.error(`That account was deleted (deletedAt set) — can't promote it.`);
    await mongoose.disconnect();
    process.exit(1);
  }

  user.role = "admin";
  await user.save();

  console.log(`✓ ${user.email} is now an admin. Log out and back in to refresh their session.`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
