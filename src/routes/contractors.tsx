import { createFileRoute, Link } from "@tanstack/react-router";
import { contractorStats, nad, redFlags, tenderSlug } from "@/lib/data";
import { useLedger } from "@/lib/session";
import { PageHead, Bar } from "@/components/ui-bits";
export const Route = createFileRoute("/contractors")({ head: () => ({ meta: [{ title: "Contractor registry · OpenGov Namibia" }, { name: "description", content: "Track record of every company winning public tenders: total awarded, paid and average completion." }, { property: "og:title", content: "Contractor registry · OpenGov Namibia" }, { property: "og:description", content: "Track record of every company winning public tenders: total awarded, paid and average completion." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: Contractors });
function Contractors() {
  const L = useLedger();
  const rows = L.contractors.map((c) => ({ c, s: contractorStats(L, c.contractor_id) })).sort((a, b) => b.s.awarded - a.s.awarded);
  return (<>
    <PageHead kicker="Module 4" title="Contractor track record" sub="Ranked by total public funds awarded, with the local jobs each company actually created and any contracts running late." />
    <div className="overflow-x-auto rounded-lg border border-border bg-card"><table className="w-full text-sm">
      <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Company</th><th className="p-3">Contracts</th><th className="p-3">Awarded</th><th className="p-3">Paid</th><th className="p-3">Local hires</th><th className="p-3">Youth</th><th className="p-3">Late / behind</th><th className="p-3">Jobs / N$1m</th><th className="p-3 w-40">Avg completion</th></tr></thead>
      <tbody>{rows.map(({ c, s }) => <tr key={c.contractor_id} className="border-t border-border">
        <td className="p-3"><p className="font-medium">{c.company_name}</p>{c.jv_partners.length > 0 && <p className="text-xs text-muted-foreground">JV: {c.jv_partners.join(", ")}</p>}</td>
        <td className="p-3 font-mono">{s.tenders.length}</td><td className="p-3 font-mono">{nad(s.awarded)}</td><td className="p-3 font-mono">{nad(s.paid)}</td>
        <td className={`p-3 font-mono ${s.jobs.local < s.jobs.promised / 2 ? "text-destructive" : ""}`}>{s.jobs.local} / {s.jobs.promised}</td><td className="p-3 font-mono">{s.jobs.youth}</td>
        <td className="p-3">{(() => { const bad = redFlags(s.tenders, L.jobs).filter((f) => f.kind === "late" || f.kind === "behind"); return bad.length ? <ul className="space-y-1 text-xs text-destructive">{bad.map((f) => <li key={f.tender.tender_id}><Link to="/projects/$slug" params={{ slug: tenderSlug(f.tender) }} className="underline">{f.tender.tender_id}</Link>: {f.detail}</li>)}</ul> : <span className="font-mono text-xs text-muted-foreground">None</span>; })()}</td><td className="p-3 font-mono">{s.jobsPerMillion.toFixed(1)}</td>
        <td className="p-3"><span className="font-mono text-xs">{s.avg.toFixed(0)}%</span><Bar value={s.avg} /></td></tr>)}</tbody>
    </table></div>
  </>);
}
