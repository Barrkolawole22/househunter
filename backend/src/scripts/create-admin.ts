/**
 * Create (or promote) an admin or CS (customer support) account.
 *
 * There is deliberately no HTTP route for this: registration only ever allows
 * "renter"/"occupant", so a staff account can never be created through the API.
 * Run it on the machine that can reach the database (backend/.env must point at it).
 *
 * Usage (from the backend folder):
 *   npm run create-admin -- <email> <admin|cs> "<Full Name>"
 *       -> asks for the password (hidden), so it doesn't end up in your shell history
 *   npm run create-admin -- <email> <password> [admin|cs] ["Full Name"]
 *       -> the older form, still works
 *
 * The name matters: it's the badge other staff see on support tickets this person
 * handles, and what customers see on replies (first name only).
 *
 * If the email already exists, that account is promoted to the role (and gets the new
 * password and name if given). Otherwise a new, pre-verified account is created so it
 * can sign in straight away. Staff are asked to set up two-step sign-in in
 * Admin/CS > Security (required once REQUIRE_STAFF_2FA=true).
 */
import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import readline from "node:readline";
import { env } from "../config/env.js";
import { UserModel } from "../models/User.js";
import { isDialablePhone } from "../utils/phone.js";

const ROLES = ["admin", "cs"] as const;
type Role = (typeof ROLES)[number];
const isRole = (s?: string): s is Role => !!s && (ROLES as readonly string[]).includes(s);

/** Asks each question in turn without echoing the answers (one reader for all of them). */
function askHidden(questions: string[]): Promise<string[]> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    let current = "";
    out._writeToOutput = (s: string) => {
      // Show the question and line breaks; hide what's typed.
      if (s.includes(current) || s === "\r\n" || s === "\n") out.output.write(s);
    };
    const answers: string[] = [];
    const next = () => {
      if (answers.length === questions.length) {
        rl.close();
        return resolve(answers);
      }
      current = questions[answers.length];
      rl.question(current, (a) => {
        if (process.stdin.isTTY) process.stdout.write("\n");
        answers.push(a);
        next();
      });
    };
    rl.on("close", () => {
      while (answers.length < questions.length) answers.push("");
      resolve(answers);
    });
    next();
  });
}

function usage(): never {
  console.error(
    [
      "Usage:",
      '  npm run create-admin -- <email> <admin|cs> "<Full Name>"      (asks for the password)',
      '  npm run create-admin -- <email> <password> [admin|cs] ["Full Name"]',
    ].join("\n")
  );
  process.exit(1);
}

async function main() {
  const args = process.argv.slice(2);
  const email = args[0]?.trim().toLowerCase();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) usage();

  let role: Role;
  let name: string | undefined;
  let password: string;

  if (isRole(args[1])) {
    role = args[1];
    name = args[2]?.trim();
    const [first, again] = await askHidden([`Password for ${email} (min 8 characters, hidden): `, "Type it again: "]);
    password = first;
    if (password !== again) {
      console.error("The two passwords don't match. Nothing was changed.");
      process.exit(1);
    }
  } else {
    if (!args[1]) usage();
    password = args[1];
    role = isRole(args[2]) ? args[2] : "admin";
    name = args[3]?.trim();
  }

  if (password.length < 8) {
    console.error("Password must be at least 8 characters. Nothing was changed.");
    process.exit(1);
  }
  if (name !== undefined && name.length < 2) name = undefined;

  await mongoose.connect(env.mongodbUri);
  const passwordHash = await bcrypt.hash(password, 10);
  const existing = await UserModel.findOne({ email });

  if (existing) {
    existing.role = role;
    existing.passwordHash = passwordHash;
    existing.phoneVerified = true;
    if (name) existing.name = name;
    // A hand-made account can have something that isn't a phone number in the phone
    // field. Swap it for a placeholder so nothing tries to text it.
    if (!isDialablePhone(existing.phone)) existing.phone = `+000${Date.now().toString().slice(-10)}`;
    existing.suspended = false;
    existing.deletedAt = undefined;
    // Bump the token version so any old session picks up the new role on next sign-in.
    (existing as any).tokenVersion = ((existing as any).tokenVersion ?? 0) + 1;
    await existing.save();
    console.log(`Done: ${email} is now ${role === "cs" ? "CS (customer support)" : "an admin"}, named "${existing.name}".`);
  } else {
    // Phone numbers are unique, so each staff account gets its own placeholder number.
    await UserModel.create({
      name: name || (role === "cs" ? "Support Agent" : "Admin"),
      email,
      phone: `+000${Date.now().toString().slice(-10)}`,
      passwordHash,
      role,
      phoneVerified: true,
      emailVerified: true,
    });
    console.log(`Done: created ${role === "cs" ? "CS" : "admin"} account ${email}, named "${name || (role === "cs" ? "Support Agent" : "Admin")}".`);
    if (!name) console.log('Tip: give staff a real name (run again with a name) so their badge on support tickets is clear.');
  }
  console.log(`Sign in at ${env.frontendUrl}/login, then go to ${role === "cs" ? "/cs" : "/admin"}. Set up two-step sign-in under Security.`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
