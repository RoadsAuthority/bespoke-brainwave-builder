import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

// Neon's HTTP driver: one fetch per query, works in Node and on Cloudflare Workers alike.
let client: NeonQueryFunction<false, false> | undefined;

export const hasDatabase = () => Boolean(process.env["DATABASE_URL"]);

export function db() {
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("The database is not configured.");
  return (client ??= neon(url));
}
