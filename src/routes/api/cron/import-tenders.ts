import { createFileRoute } from "@tanstack/react-router";

// Daily tender import, called by the GitHub Actions schedule in .github/workflows/import-tenders.yml:
//   POST /api/cron/import-tenders   with header   Authorization: Bearer <CRON_SECRET>
export const Route = createFileRoute("/api/cron/import-tenders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
        const secret = process.env["CRON_SECRET"];
        if (!secret || secret.length < 24) return reply(503, { error: "CRON_SECRET is not set up on this site." });
        const { hasDatabase } = await import("@/server/db.server");
        if (!hasDatabase()) return reply(503, { error: "The database is not configured." });
        // Compare hashes, so the check takes the same time however much of the secret is right.
        const { sha256Hex } = await import("@/server/password");
        const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
        if ((await sha256Hex(given)) !== (await sha256Hex(secret))) return reply(401, { error: "Unauthorized" });
        const { importCpbn } = await import("@/server/tender-import.server");
        try {
          return reply(200, { ok: true, ...(await importCpbn("schedule")) });
        } catch (e) {
          return reply(502, { ok: false, error: e instanceof Error ? e.message : String(e) });
        }
      },
    },
  },
});
