import { createFileRoute } from "@tanstack/react-router";

// Public, read-only: GET /api/v1/commitments?vote=V21&rating=red&mismatch=true
export const Route = createFileRoute("/api/v1/commitments")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { loadLedger } = await import("@/server/ledger.server");
        const { json } = await import("@/server/public-api.server");
        const { ministryName } = await import("@/lib/data");
        const { suggestRating, quarterTimeline } = await import("@/lib/commitments");
        const L = await loadLedger();
        const now = new Date();
        const origin = new URL(request.url).origin;
        const q = new URL(request.url).searchParams;
        let rows = L.commitments.map((c) => {
          const s = suggestRating(L, c, now);
          return {
            id: c.id, title: c.title, ndp_goal: c.ndp_goal, ministry: { vote_id: c.vote_id, name: ministryName(L, c.vote_id) },
            responsible_official: c.responsible_official, indicator: c.indicator, unit: c.unit, baseline: c.baseline, target: c.target,
            start_date: c.start_date, due_date: c.due_date, linked_tender_ids: c.tender_ids,
            latest_value: s.actual, progress_pct: Math.round(s.progress * 100), time_used_pct: Math.round(s.elapsed * 100),
            self_rating: s.selfRating, evidence_rating: s.rating, evidence_reasons: s.reasons, rating_mismatch: s.mismatch,
            quarters: quarterTimeline(c, L.reports, now).map((t) => t.state === "reported"
              ? { quarter: t.quarter, status: "reported", rating: t.report.rating, value: t.report.actual_value, narrative: t.report.narrative,
                  filed_at: t.report.created_at, edited_at: t.report.edited_at ?? null, photos: t.report.photo_ids.map((id) => `${origin}/api/photos/${id}`) }
              : { quarter: t.quarter, status: t.state }),
            is_demo: !!c.is_demo || L.source === "sample",
          };
        });
        const vote = q.get("vote"), rating = q.get("rating");
        if (vote) rows = rows.filter((r) => r.ministry.vote_id.toLowerCase() === vote.toLowerCase());
        if (rating) rows = rows.filter((r) => r.evidence_rating === rating);
        if (q.get("mismatch") === "true") rows = rows.filter((r) => r.rating_mismatch);
        return json({ source: L.source, generated_at: now.toISOString(), count: rows.length, commitments: rows });
      },
    },
  },
});
