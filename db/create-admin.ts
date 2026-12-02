// Creates (or promotes) a superadmin account.
//   npm run db:create-admin -- you@example.com "Your Name"
// You will be asked for a password (min 10 characters). Promoting an existing account keeps its password.
import { createInterface } from "node:readline/promises";
import { neon } from "@neondatabase/serverless";
import { hashPassword } from "../src/server/password.ts";

const url = process.env["DATABASE_URL"];
if (!url) { console.error("DATABASE_URL is not set. Put it in .env.local (see .env.example)."); process.exit(1); }
const [emailArg, ...nameParts] = process.argv.slice(2);
const email = emailArg?.trim().toLowerCase();
const name = nameParts.join(" ").trim() || "Administrator";
if (!email || !email.includes("@")) { console.error('Usage: npm run db:create-admin -- you@example.com "Your Name"'); process.exit(1); }

const sql = neon(url);
const [existing] = await sql`select id from users where email = ${email}`;
if (existing) {
  await sql`update users set role = 'superadmin', vote_id = null where email = ${email}`;
  console.log(`${email} is now a superadmin.`);
  process.exit(0);
}
const rl = createInterface({ input: process.stdin, output: process.stdout });
const password = (await rl.question("Password for the new superadmin (min 10 characters): ")).trim();
rl.close();
if (password.length < 10) { console.error("Password too short."); process.exit(1); }
await sql`insert into users (email, name, password_hash, role) values (${email}, ${name}, ${await hashPassword(password)}, 'superadmin')`;
console.log(`Superadmin ${email} created. Sign in at /login.`);
