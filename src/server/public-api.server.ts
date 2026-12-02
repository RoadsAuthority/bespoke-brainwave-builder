import { contractorName, jobsFor, ministryName, paidPct, redFlags, tenderSlug, type Ledger, type Tender } from "@/lib/data";

/** Shape of a project in the public JSON API (/api/v1/projects). Keep it stable: others may build on it. */
export function apiProject(L: Ledger, t: Tender) {
  const jobs = jobsFor(L, t.tender_id);
  return {
    id: tenderSlug(t),
    tender_id: t.tender_id,
    title: t.title,
    region: t.region,
    status: t.status,
    ministry: { vote_id: t.vote_id, name: ministryName(L, t.vote_id) },
    contractor: t.contractor_id ? { id: t.contractor_id, name: contractorName(L, t.contractor_id) } : null,
    procurement: { entity: t.procuring_entity, method: t.method },
    money_nad: { budgeted: t.budgeted_nad, awarded: t.awarded_nad, paid_to_date: t.paid_to_date_nad, paid_pct: Math.round(paidPct(t)) },
    physical_progress_pct: t.physical_progress_pct,
    contract_period: { starts_on: t.starts_on ?? null, due_on: t.due_on ?? null },
    award_notice_url: t.source_url ?? null,
    jobs: jobs ? { local_promised: jobs.local_jobs_promised, workers_counted: jobs.workers_counted, local_counted: jobs.local_counted,
      youth_counted: jobs.youth_counted, counted_on: jobs.counted_on || null, openings: jobs.openings, subcontracts: jobs.subcontracts } : null,
    red_flags: redFlags([t], L.jobs).map((f) => ({ kind: f.kind, detail: f.detail })),
    is_demo: !!t.is_demo || L.source === "sample",
  };
}

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body, null, 2), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "public, max-age=60" },
});
