import { createFileRoute } from "@tanstack/react-router";

// GET /api/v1/projects/:id — one project with its public (non-hidden) progress timeline.
export const Route = createFileRoute("/api/v1/projects/$id")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const { loadLedger } = await import("@/server/ledger.server");
        const { apiProject, json } = await import("@/server/public-api.server");
        const { tenderBySlug } = await import("@/lib/data");
        const L = await loadLedger();
        const t = tenderBySlug(L, params.id);
        if (!t) return json({ error: "Project not found" }, 404);
        const { db, hasDatabase } = await import("@/server/db.server");
        const origin = new URL(request.url).origin;
        const updates = !hasDatabase() ? [] : (await db()`
          select u.id, u.kind, u.observation_status, u.progress_pct, u.comment, u.created_at,
            coalesce(array_agg(p.id order by p.created_at) filter (where p.id is not null), '{}') as photo_ids
          from progress_updates u left join photos p on p.update_id = u.id
          where u.tender_id = ${t.tender_id} and not u.hidden group by u.id order by u.created_at desc limit 100`)
          .map((r) => ({ id: r["id"], kind: r["kind"], observation: r["observation_status"], progress_pct: r["progress_pct"], comment: r["comment"],
            created_at: new Date(r["created_at"]).toISOString(), photos: (r["photo_ids"] as string[]).map((id) => `${origin}/api/photos/${id}`) }));
        return json({ source: L.source, project: apiProject(L, t), updates });
      },
    },
  },
});
