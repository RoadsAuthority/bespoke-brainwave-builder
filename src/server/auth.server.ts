import { getCookie, setCookie, deleteCookie } from "@tanstack/react-start/server";
import { db, hasDatabase } from "./db.server";
import { randomToken, sha256Hex } from "./password";
import type { Role, SessionUser } from "@/lib/auth-types";

const COOKIE = "og_session";
const DAYS = 30;

/** Sessions are random tokens in an HttpOnly cookie; only their SHA-256 is stored. */
export async function startSession(userId: string) {
  const token = randomToken();
  const sql = db();
  await sql`delete from sessions where expires_at < now()`;
  await sql`insert into sessions (token_hash, user_id, expires_at) values (${await sha256Hex(token)}, ${userId}, now() + make_interval(days => ${DAYS}))`;
  setCookie(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env["NODE_ENV"] === "production", path: "/", maxAge: DAYS * 86400 });
}

export async function currentUser(): Promise<SessionUser | null> {
  if (!hasDatabase()) return null;
  const token = getCookie(COOKIE);
  if (!token) return null;
  const rows = await db()`select u.id, u.email, u.name, u.role, u.vote_id from sessions s join users u on u.id = s.user_id
    where s.token_hash = ${await sha256Hex(token)} and s.expires_at > now()`;
  return (rows[0] as SessionUser | undefined) ?? null;
}

export async function endSession() {
  const token = getCookie(COOKIE);
  if (token && hasDatabase()) await db()`delete from sessions where token_hash = ${await sha256Hex(token)}`;
  deleteCookie(COOKIE, { path: "/" });
}

export async function requireUser(...roles: Role[]) {
  const user = await currentUser();
  if (!user) throw new Error("Please sign in first.");
  if (roles.length && !roles.includes(user.role)) throw new Error("You don't have permission to do that.");
  return user;
}

export async function endAllSessionsFor(userId: string) {
  await db()`delete from sessions where user_id = ${userId}`;
}
