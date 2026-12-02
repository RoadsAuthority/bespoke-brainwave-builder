import { db, hasDatabase } from "./db.server";
import { sampleLedger, type BidStat, type Commitment, type Ledger, type Opening, type QuarterlyReport, type Subcontract, type Tender } from "@/lib/data";

const n = (v: unknown) => Number(v ?? 0); // bigint columns arrive as strings

export async function loadLedger(): Promise<Ledger> {
  if (!hasDatabase()) return sampleLedger;
  const sql = db();
  const [m, c, p, cm, qr, qs, ap] = await Promise.all([
    sql`select * from ministries order by vote_id`,
    sql`select * from contractors order by company_name`,
    sql`select *, counted_on::text as counted_on_s, starts_on::text as starts_on_s, due_on::text as due_on_s from projects order by created_at desc`,
    sql`select *, start_date::text as start_date_s, due_date::text as due_date_s, tracking_since::text as tracking_since_s from commitments order by due_date`,
    sql`select r.*, coalesce(array_agg(ph.id order by ph.created_at) filter (where ph.id is not null), '{}') as photo_ids
        from quarterly_reports r left join photos ph on ph.report_id = r.id group by r.id`,
    // Public counts only. The winner's business name is public once awarded; nothing else about bidders is.
    sql`select subcontract_id as id, count(*) filter (where status <> 'withdrawn')::int as quotes,
          count(*) filter (where status <> 'withdrawn' and youth_owned)::int as youth_quotes,
          max(business_name) filter (where status = 'awarded') as awarded_to
        from subcontract_quotes group by subcontract_id`,
    sql`select opening_id as id, count(*) filter (where status <> 'withdrawn')::int as applications from job_applications group by opening_id`,
  ]);
  const bidStats: Record<string, BidStat> = {};
  for (const r of qs) bidStats[r["id"]] = { quotes: n(r["quotes"]), youth_quotes: n(r["youth_quotes"]), applications: 0, awarded_to: r["awarded_to"] ?? null };
  for (const r of ap) bidStats[r["id"]] = { quotes: 0, youth_quotes: 0, awarded_to: null, ...bidStats[r["id"]], applications: n(r["applications"]) };
  const day = (v: unknown) => String(v ?? "").slice(0, 10); // date columns are selected as text
  return {
    source: "database",
    bidStats,
    votes: m.map((r) => ({ vote_id: r["vote_id"], ministry: r["name"], accounting_officer: r["accounting_officer"], sector: r["sector"], fiscal_year: r["fiscal_year"],
      allocated_nad: n(r["allocated_nad"]), spent_nad: n(r["spent_nad"]), achievements: r["achievements"] ?? [], is_demo: r["is_demo"] })),
    contractors: c.map((r) => ({ contractor_id: r["contractor_id"], company_name: r["company_name"], jv_partners: r["jv_partners"] ?? [] })),
    tenders: p.map((r): Tender => ({ tender_id: r["tender_id"], vote_id: r["vote_id"], contractor_id: r["contractor_id"] ?? "", title: r["title"], region: r["region"],
      procuring_entity: r["procuring_entity"], method: r["method"], budgeted_nad: n(r["budgeted_nad"]), awarded_nad: n(r["awarded_nad"]),
      paid_to_date_nad: n(r["paid_to_date_nad"]), physical_progress_pct: n(r["physical_progress_pct"]), status: r["status"], is_demo: r["is_demo"],
      ...(r["starts_on_s"] ? { starts_on: day(r["starts_on_s"]) } : {}), ...(r["due_on_s"] ? { due_on: day(r["due_on_s"]) } : {}),
      ...(r["source_url"] ? { source_url: r["source_url"] as string } : {}) })),
    jobs: p.map((r) => ({ tender_id: r["tender_id"], local_jobs_promised: n(r["local_jobs_promised"]), workers_counted: n(r["workers_counted"]),
      local_counted: n(r["local_counted"]), youth_counted: n(r["youth_counted"]),
      counted_on: r["counted_on_s"] ? day(r["counted_on_s"]) : "",
      openings: (r["openings"] ?? []) as Opening[], subcontracts: (r["subcontracts"] ?? []) as Subcontract[] })),
    commitments: cm.map((r): Commitment => ({ id: r["id"], vote_id: r["vote_id"], ndp_goal: r["ndp_goal"], title: r["title"], indicator: r["indicator"], unit: r["unit"],
      baseline: n(r["baseline"]), target: n(r["target"]), start_date: day(r["start_date_s"]), due_date: day(r["due_date_s"]),
      responsible_official: r["responsible_official"], tracking_since: day(r["tracking_since_s"]), tender_ids: r["tender_ids"] ?? [], is_demo: r["is_demo"] })),
    reports: qr.map((r): QuarterlyReport => ({ id: r["id"], commitment_id: r["commitment_id"], quarter: r["quarter"], rating: r["rating"], actual_value: n(r["actual_value"]),
      narrative: r["narrative"], created_at: new Date(r["created_at"]).toISOString(), edited_at: r["edited_at"] ? new Date(r["edited_at"]).toISOString() : null, photo_ids: r["photo_ids"] ?? [] })),
  };
}
