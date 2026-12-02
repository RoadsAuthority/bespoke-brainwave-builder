import { createFileRoute } from "@tanstack/react-router";
import { canManage } from "@/lib/auth-types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const notFound = () => new Response("Not found", { status: 404 });

export const Route = createFileRoute("/api/photos/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!UUID.test(params.id)) return notFound();
        const { db, hasDatabase } = await import("@/server/db.server");
        if (!hasDatabase()) return notFound();
        // A photo belongs to a progress update (may be hidden by moderators) or a quarterly report (always public).
        const [row] = await db()`select p.mime, encode(p.data, 'base64') as b64, coalesce(u.hidden, false) as hidden, pr.vote_id
          from photos p
          left join progress_updates u on u.id = p.update_id
          left join projects pr on pr.tender_id = u.tender_id
          where p.id = ${params.id}`;
        if (!row) return notFound();
        if (row["hidden"]) {
          // Hidden reports stay visible to the staff who moderate them.
          const { currentUser } = await import("@/server/auth.server");
          if (!canManage(await currentUser(), row["vote_id"])) return notFound();
        }
        const bytes = Uint8Array.from(atob(row["b64"]), (c) => c.charCodeAt(0));
        return new Response(bytes, {
          headers: {
            "content-type": row["mime"],
            "cache-control": row["hidden"] ? "private, no-store" : "public, max-age=86400",
            "x-content-type-options": "nosniff",
            "content-security-policy": "default-src 'none'",
          },
        });
      },
    },
  },
});
