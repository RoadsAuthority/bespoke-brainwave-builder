import { createFileRoute, Link } from "@tanstack/react-router";
import { nad } from "@/lib/data";
import { useLedger } from "@/lib/session";
import { PageHead, Bar, Badge, DemoTag } from "@/components/ui-bits";
export const Route = createFileRoute("/budget")({ head: () => ({ meta: [{ title: "Budget votes · OpenGov Namibia" }, { name: "description", content: "Allocated, spent and remaining funds per ministry, with the accountable official and verified achievements." }, { property: "og:title", content: "Budget votes · OpenGov Namibia" }, { property: "og:description", content: "Allocated, spent and remaining funds per ministry, with the accountable official and verified achievements." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: Budget });
function Budget() {
  const { votes, tenders } = useLedger();
  return (<>
    <PageHead kicker="Module 2" title="Budget votes & accountability" sub="Each vote, who answers for it, and what it delivered." />
    <div className="grid gap-5 md:grid-cols-2">{votes.map((v) => { const rem = v.allocated_nad - v.spent_nad, r = v.allocated_nad > 0 ? (v.spent_nad / v.allocated_nad) * 100 : 0; return (
      <article key={v.vote_id} className="rounded-lg border border-border bg-card p-5">
        <div className="flex items-start justify-between gap-2"><div><p className="font-mono text-xs text-primary">{v.vote_id} · {v.fiscal_year}</p><h3 className="font-display text-lg">{v.ministry}<DemoTag show={v.is_demo} /></h3></div><Badge>{v.sector}</Badge></div>
        <p className="mt-1 text-sm text-muted-foreground">Accounting Officer: {v.accounting_officer}</p>
        <dl className="mt-4 grid grid-cols-4 gap-2 text-sm">
          {[["Allocated", nad(v.allocated_nad)], ["Spent", nad(v.spent_nad)], ["Remaining", nad(rem)], ["Rate", r.toFixed(1) + "%"]].map(([k, x]) => <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="font-mono">{x}</dd></div>)}
        </dl>
        <div className="mt-3"><Bar value={r} /></div>
        <ul className="mt-4 space-y-1 text-sm">{v.achievements.map((a) => <li key={a}>✓ {a}</li>)}</ul>
        {(() => { const n = tenders.filter((t) => t.vote_id === v.vote_id).length; return <p className="mt-3 text-xs text-muted-foreground">{n ? <Link to="/tenders" className="underline hover:text-foreground">{n} project{n === 1 ? "" : "s"} funded from this vote</Link> : "No projects linked yet"}</p>; })()}
      </article>); })}</div>
  </>);
}
