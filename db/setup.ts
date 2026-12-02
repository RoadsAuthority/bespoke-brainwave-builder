// Creates the tables in your Neon database and (unless --no-demo) loads the sample data marked as demo.
//   npm run db:setup                 schema + demo data
//   npm run db:setup -- --no-demo    schema only
//   npm run db:setup -- --remove-demo  delete all demo rows once real data is in
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { votes, contractors, tenders, tenderJobs, sampleCommitments, sampleQuarterlyReports } from "../src/lib/data.ts";

const url = process.env["DATABASE_URL"];
if (!url) { console.error("DATABASE_URL is not set. Put it in .env.local (see .env.example)."); process.exit(1); }
const sql = neon(url);
const args = new Set(process.argv.slice(2));

if (args.has("--remove-demo")) {
  await sql`delete from commitments where is_demo`;
  await sql`delete from projects where is_demo`;
  await sql`delete from contractors c where not exists (select 1 from projects p where p.contractor_id = c.contractor_id)`;
  await sql`delete from ministries m where is_demo and not exists (select 1 from projects p where p.vote_id = m.vote_id) and not exists (select 1 from users u where u.vote_id = m.vote_id)`;
  console.log("Demo rows removed (ministries still referenced by real projects or staff were kept).");
  process.exit(0);
}

const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8").replace(/^\s*--.*$/gm, "");
for (const stmt of schema.split(/;\s*$/m).map((s) => s.trim()).filter(Boolean)) await sql.query(stmt);
console.log("Schema ready.");

if (!args.has("--no-demo")) {
  for (const v of votes)
    await sql`insert into ministries (vote_id, name, accounting_officer, sector, fiscal_year, allocated_nad, spent_nad, achievements, is_demo)
      values (${v.vote_id}, ${v.ministry}, ${v.accounting_officer}, ${v.sector}, ${v.fiscal_year}, ${v.allocated_nad}, ${v.spent_nad}, ${v.achievements}, true)
      on conflict (vote_id) do nothing`;
  for (const c of contractors)
    await sql`insert into contractors (contractor_id, company_name, jv_partners) values (${c.contractor_id}, ${c.company_name}, ${c.jv_partners}) on conflict do nothing`;
  for (const t of tenders) {
    const j = tenderJobs.find((x) => x.tender_id === t.tender_id);
    await sql`insert into projects (tender_id, vote_id, contractor_id, title, region, procuring_entity, method, budgeted_nad, awarded_nad, paid_to_date_nad,
        physical_progress_pct, status, local_jobs_promised, workers_counted, local_counted, youth_counted, counted_on, openings, subcontracts, is_demo)
      values (${t.tender_id}, ${t.vote_id}, ${t.contractor_id}, ${t.title}, ${t.region}, ${t.procuring_entity}, ${t.method}, ${t.budgeted_nad}, ${t.awarded_nad},
        ${t.paid_to_date_nad}, ${t.physical_progress_pct}, ${t.status}, ${j?.local_jobs_promised ?? 0}, ${j?.workers_counted ?? 0}, ${j?.local_counted ?? 0},
        ${j?.youth_counted ?? 0}, ${j?.counted_on ?? null}, ${JSON.stringify(j?.openings ?? [])}, ${JSON.stringify(j?.subcontracts ?? [])}, true)
      on conflict (tender_id) do nothing`;
  }
  for (const c of sampleCommitments)
    await sql`insert into commitments (id, vote_id, ndp_goal, title, indicator, unit, baseline, target, start_date, due_date, responsible_official, tracking_since, tender_ids, is_demo)
      values (${c.id}, ${c.vote_id}, ${c.ndp_goal}, ${c.title}, ${c.indicator}, ${c.unit}, ${c.baseline}, ${c.target}, ${c.start_date}, ${c.due_date},
        ${c.responsible_official}, ${c.tracking_since}, ${c.tender_ids}, true)
      on conflict (id) do nothing`;
  for (const r of sampleQuarterlyReports)
    await sql`insert into quarterly_reports (id, commitment_id, quarter, rating, actual_value, narrative, created_at)
      values (${r.id}, ${r.commitment_id}, ${r.quarter}, ${r.rating}, ${r.actual_value}, ${r.narrative}, ${r.created_at})
      on conflict do nothing`;
  console.log(`Demo data loaded: ${votes.length} ministries, ${contractors.length} contractors, ${tenders.length} projects, ${sampleCommitments.length} commitments.`);
}
