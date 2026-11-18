import { createFileRoute, Link } from "@tanstack/react-router";
import { votes, tenders, redFlags, nad } from "@/lib/data";
import { PageHead, Stat, Bar } from "@/components/ui-bits";
export const Route = createFileRoute("/")({ head: () => ({ meta: [{ title: "Public money, followed · OpenGov Namibia" }, { name: "description", content: "Follow Namibia's budget from allocation to tenders, contractors and delivery on the ground." }, { property: "og:title", content: "Public money, followed · OpenGov Namibia" }, { property: "og:description", content: "Follow Namibia's budget from allocation to tenders, contractors and delivery on the ground." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: Index });
function Index() {
  const alloc = votes.reduce((s, v) => s + v.allocated_nad, 0), spent = votes.reduce((s, v) => s + v.spent_nad, 0);
  const flags = redFlags();
  return (<>
    <PageHead kicker="FY 2026/27 · National ledger" title="Every dollar, from vote to verified delivery." sub="Budget allocations → tenders → contractor payouts → physical milestones → citizen checks." />
    <div className="grid gap-4 sm:grid-cols-4">
      <Stat label="Allocated" value={nad(alloc)} note={`${votes.length} votes tracked`} />
      <Stat label="Spent" value={nad(spent)} note={`${((spent / alloc) * 100).toFixed(1)}% execution`} />
      <Stat label="Unspent" value={nad(alloc - spent)} />
      <Stat label="Red flags" value={String(flags.length)} note={`across ${tenders.length} tenders`} />
    </div>
    <h2 className="mt-12 mb-4 font-display text-2xl">Execution by ministry</h2>
    <div className="space-y-4">{votes.map((v) => { const r = (v.spent_nad / v.allocated_nad) * 100; return (
      <div key={v.vote_id} className="rounded-lg border border-border bg-card p-4">
        <div className="mb-2 flex justify-between gap-4 text-sm"><span><span className="font-mono text-primary">{v.vote_id}</span> {v.ministry}</span><span className="font-mono">{r.toFixed(0)}%</span></div>
        <Bar value={r} tone={r < 40 ? "warn" : "primary"} />
      </div>); })}</div>
    <Link to="/red-flags" className="mt-10 inline-block rounded-md bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground">See {flags.length} red flags →</Link>
  </>);
}
