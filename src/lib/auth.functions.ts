import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Server-only modules are imported inside handlers so they never reach the browser bundle.

export const getMe = createServerFn({ method: "GET" }).handler(async () => {
  const { currentUser } = await import("@/server/auth.server");
  return currentUser();
});

const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(200);
const signInInput = z.object({ email, password: z.string().min(1, "Enter your password.").max(200) });
export const signUpInput = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100),
  email,
  password: z.string().min(10, "Use at least 10 characters for your password.").max(200),
});

let dummyHash: Promise<string> | undefined;

export const signIn = createServerFn({ method: "POST" })
  .validator((d: unknown) => signInInput.parse(d))
  .handler(async ({ data }) => {
    const { db } = await import("@/server/db.server");
    const { verifyPassword, hashPassword } = await import("@/server/password");
    const { startSession } = await import("@/server/auth.server");
    const [user] = await db()`select id, password_hash from users where email = ${data.email}`;
    // Verify against a dummy hash for unknown emails so response time doesn't reveal which emails exist.
    const ok = user ? await verifyPassword(data.password, user["password_hash"]) : (await verifyPassword(data.password, await (dummyHash ??= hashPassword("dummy-password"))), false);
    if (!user || !ok) throw new Error("Email or password is incorrect.");
    await startSession(user["id"]);
    return { ok: true };
  });

export const signUp = createServerFn({ method: "POST" })
  .validator((d: unknown) => signUpInput.parse(d))
  .handler(async ({ data }) => {
    const { db } = await import("@/server/db.server");
    const { hashPassword } = await import("@/server/password");
    const { startSession } = await import("@/server/auth.server");
    try {
      const [user] = await db()`insert into users (email, name, password_hash, role) values (${data.email}, ${data.name}, ${await hashPassword(data.password)}, 'citizen') returning id`;
      await startSession(user!["id"]);
    } catch (e) {
      if ((e as { code?: string }).code === "23505") throw new Error("An account with this email already exists. Sign in instead.");
      throw e;
    }
    return { ok: true };
  });

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const { endSession } = await import("@/server/auth.server");
  await endSession();
  return { ok: true };
});
