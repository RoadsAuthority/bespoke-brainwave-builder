import { createFileRoute } from "@tanstack/react-router";

// Public, read-only: GET /api/v1/documents?vote=V21&kind=quarterly_report&commitment=<uuid>
// Published summaries only; the documents' full text is not exposed.
export const Route = createFileRoute("/api/v1/documents")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { hasDatabase } = await import("@/server/db.server");
        const { json } = await import("@/server/public-api.server");
        const url = new URL(request.url);
        const q = url.searchParams;
        if (!hasDatabase()) return json({ source: "sample", generated_at: new Date().toISOString(), count: 0, documents: [] });
        const { loadDocuments } = await import("@/server/documents.server");
        const cid = q.get("commitment");
        const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        let rows = await loadDocuments({ publishedOnly: true, ...(cid && uuid.test(cid) ? { commitmentId: cid } : {}) });
        if (cid && !uuid.test(cid)) rows = [];
        const vote = q.get("vote"), kind = q.get("kind");
        if (vote) rows = rows.filter((d) => d.vote_id.toLowerCase() === vote.toLowerCase());
        if (kind) rows = rows.filter((d) => d.kind === kind);
        return json({
          source: "database", generated_at: new Date().toISOString(), count: rows.length,
          documents: rows.map((d) => ({
            id: d.id, url: `${url.origin}/documents/${d.id}`, title: d.title, kind: d.kind, vote_id: d.vote_id, commitment_id: d.commitment_id,
            source_url: d.source_url, page_count: d.page_count, headline: d.headline, summary: d.summary,
            key_points: d.key_points.map((p) => ({ text: p.text, quote: p.quote, page: p.page })), youth_and_jobs: d.youth_and_jobs,
            drafted_by_ai: !!d.ai_model, checked_by: d.reviewer_role === "superadmin" ? "platform_staff" : "ministry_staff", published_at: d.published_at,
          })),
        });
      },
    },
  },
});
