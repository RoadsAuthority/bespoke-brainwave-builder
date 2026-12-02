import { createFileRoute } from "@tanstack/react-router";

// Public, read-only open-data API: GET /api/v1/projects?region=Kunene&vote=V21&flagged=true
export const Route = createFileRoute("/api/v1/projects")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { loadLedger } = await import("@/server/ledger.server");
        const { apiProject, json } = await import("@/server/public-api.server");
        const L = await loadLedger();
        const q = new URL(request.url).searchParams;
        let projects = L.tenders.map((t) => apiProject(L, t));
        const region = q.get("region"), vote = q.get("vote");
        if (region) projects = projects.filter((p) => p.region.toLowerCase() === region.toLowerCase());
        if (vote) projects = projects.filter((p) => p.ministry.vote_id.toLowerCase() === vote.toLowerCase());
        if (q.get("flagged") === "true") projects = projects.filter((p) => p.red_flags.length > 0);
        return json({ source: L.source, generated_at: new Date().toISOString(), count: projects.length, projects });
      },
    },
  },
});
