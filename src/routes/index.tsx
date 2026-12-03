import { createFileRoute, Link } from "@tanstack/react-router";
import { redFlags, jobsTotals, nad } from "@/lib/data";
import { useLedger } from "@/lib/session";
import { commitmentSummary } from "@/lib/commitments";
import { PageHead, Stat, Bar } from "@/components/ui-bits";

const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0);
export const Route = createFileRoute("/")({ head: () => ({ meta: [{ title: "Public money, followed · OpenGov Namibia" }, { name: "description", content: "Follow Namibia's budget from allocation to tenders, contractors and delivery on the ground." }, { property: "og:title", content: "Public money, followed · OpenGov Namibia" }, { property: "og:description", content: "Follow Namibia's budget from allocation to tenders, contractors and delivery on the ground." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: Index });
function Index() {
  const L = useLedger();
  const { votes, tenders, jobs: jobsList } = L;
  const commitments = commitmentSummary(L, L.commitments, new Date());
  const alloc = votes.reduce((s, v) => s + v.allocated_nad, 0), spent = votes.reduce((s, v) => s + v.spent_nad, 0);
  const flags = redFlags(tenders, jobsList);
  const jobs = jobsTotals(tenders, jobsList);
  const paid = tenders.reduce((s, t) => s + t.paid_to_date_nad, 0);
  return (<>
    <PageHead kicker="FY 2026/27 · National ledger" title="Every dollar, from vote to verified delivery, and the jobs it creates." sub="Budget allocations → tenders → contractor payouts → local jobs → physical milestones → citizen checks." />
    <div className="grid gap-4 sm:grid-cols-4">
      <Stat label="Allocated" value={nad(alloc)} note={`${votes.length} votes tracked`} />
      <Stat label="Spent" value={nad(spent)} note={`${pct(spent, alloc).toFixed(1)}% execution`} />
      <Stat label="Unspent" value={nad(alloc - spent)} />
      <Stat label="Red flags" value={String(flags.length)} note={`across ${tenders.length} projects`} />
    </div>
    {commitments.rows.length > 0 && <section className="mt-6 rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h2 className="font-display text-2xl">Promises, checked</h2><p className="text-sm text-muted-foreground">Ministries rate their own progress each quarter. We check it against the evidence.</p></div>
        <Link to="/commitments" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">See all commitments →</Link>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-4">
        <Stat label="On track" value={String(commitments.green)} note={`of ${commitments.rows.length} commitments`} />
        <Stat label="At risk / off track" value={`${commitments.amber} / ${commitments.red}`} />
        <Stat label="Too-optimistic ratings" value={String(commitments.mismatches)} note="ministry rating better than evidence" />
        <Stat label="Overdue reports" value={String(commitments.overdueReports)} />
      </div>
    </section>}
    <section className="mt-6 rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h2 className="font-display text-2xl">Jobs from public money</h2><p className="text-sm text-muted-foreground">Counted on site by community monitors.</p></div>
        <Link to="/opportunities" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Find work near you →</Link>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-4">
        <Stat label="Workers on site" value={String(jobs.workers)} note={`${(paid > 0 ? jobs.workers / (paid / 1e6) : 0).toFixed(2)} per N$1m paid`} />
        <Stat label="Local hires" value={`${jobs.local} / ${jobs.promised}`} note="counted vs promised" />
        <Stat label="Youth (18–35)" value={String(jobs.youth)} note={`${pct(jobs.youth, jobs.workers).toFixed(0)}% of workers`} />
        <Stat label="Open positions" value={String(jobs.openPositions)} note={`+ ${jobs.subcontracts} SME subcontracts`} />
      </div>
    </section>
    <h2 className="mt-12 mb-4 font-display text-2xl">Execution by ministry</h2>
    <div className="space-y-4">{votes.map((v) => { const r = pct(v.spent_nad, v.allocated_nad); return (
      <div key={v.vote_id} className="rounded-lg border border-border bg-card p-4">
        <div className="mb-2 flex justify-between gap-4 text-sm"><span><span className="font-mono text-primary">{v.vote_id}</span> {v.ministry}</span><span className="font-mono">{r.toFixed(0)}%</span></div>
        <Bar value={r} tone={r < 40 ? "warn" : "primary"} />
      </div>); })}</div>
    <Link to="/red-flags" className="mt-10 inline-block rounded-md bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground">See {flags.length} red flags →</Link>
  </>);
}
