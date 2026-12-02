import { createFileRoute, Link } from "@tanstack/react-router";
import { Pencil, Plus, ExternalLink } from "lucide-react";
import { jobsTotals, nad, paidPct, redFlags, tenderSlug } from "@/lib/data";
import { useLedger, useMe } from "@/lib/session";
import { Badge, Bar, DemoTag, PageHead, Stat } from "@/components/ui-bits";

export const Route = createFileRoute("/admin/")({ component: Dashboard });

const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0);

function Dashboard() {
  const L = useLedger();
  const me = useMe()!;
  const superadmin = me.role === "superadmin";
  const tenders = superadmin ? L.tenders : L.tenders.filter((t) => t.vote_id === me.vote_id);
  const votes = superadmin ? L.votes : L.votes.filter((v) => v.vote_id === me.vote_id);
  const flags = redFlags(tenders, L.jobs);
  const jobs = jobsTotals(tenders, L.jobs);
  const awarded = tenders.reduce((s, t) => s + t.awarded_nad, 0), paid = tenders.reduce((s, t) => s + t.paid_to_date_nad, 0);
  const avg = tenders.length ? tenders.reduce((s, t) => s + t.physical_progress_pct, 0) / tenders.length : 0;
  return (<>
    <PageHead kicker={superadmin ? "Superadmin · all ministries" : "Ministry dashboard"} title={superadmin ? "Everything, at a glance" : votes[0]?.ministry ?? "Your ministry"} />
    {L.source === "sample" && <p role="alert" className="mb-6 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">The app isn't connected to the database (DATABASE_URL is not set), so nothing can be saved. Showing sample data.</p>}
    <div className="grid gap-4 sm:grid-cols-4">
      <Stat label="Projects" value={String(tenders.length)} note={`${tenders.filter((t) => t.status === "Stalled").length} stalled`} />
      <Stat label="Awarded" value={nad(awarded)} note={`${nad(paid)} paid (${pct(paid, awarded).toFixed(0)}%)`} />
      <Stat label="Avg. work completed" value={`${avg.toFixed(0)}%`} />
      <Stat label="Red flags" value={String(flags.length)} note={`${jobs.youth} youth of ${jobs.workers} workers on site`} />
    </div>

    {superadmin && <>
      <h2 className="mt-10 mb-3 font-display text-2xl">By ministry</h2>
      <div className="overflow-x-auto rounded-lg border border-border bg-card"><table className="w-full text-sm">
        <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Vote</th><th className="p-3">Allocated</th><th className="p-3 w-40">Spent</th><th className="p-3">Projects</th><th className="p-3">Red flags</th></tr></thead>
        <tbody>{votes.map((v) => { const ts = tenders.filter((t) => t.vote_id === v.vote_id); const r = pct(v.spent_nad, v.allocated_nad); return (
          <tr key={v.vote_id} className="border-t border-border">
            <td className="p-3"><span className="font-mono text-primary">{v.vote_id}</span> {v.ministry}<DemoTag show={v.is_demo} /></td>
            <td className="p-3 font-mono">{nad(v.allocated_nad)}</td>
            <td className="p-3"><span className="font-mono text-xs">{r.toFixed(0)}%</span><Bar value={r} tone={r < 40 ? "warn" : "primary"} /></td>
            <td className="p-3 font-mono">{ts.length}</td>
            <td className={`p-3 font-mono ${redFlags(ts, L.jobs).length ? "text-destructive" : ""}`}>{redFlags(ts, L.jobs).length}</td>
          </tr>); })}</tbody>
      </table></div>
    </>}

    <div className="mt-10 mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-display text-2xl">Projects</h2>
      <Link to="/admin/projects/new" className="inline-flex items-center gap-1 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"><Plus className="size-4" />New project</Link>
    </div>
    {!tenders.length ? <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No projects yet. Create the first one.</p> :
    <div className="overflow-x-auto rounded-lg border border-border bg-card"><table className="w-full text-sm">
      <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Project</th><th className="p-3">Status</th><th className="p-3 w-32">Built</th><th className="p-3 w-32">Paid</th><th className="p-3">Flags</th><th className="p-3"><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{tenders.map((t) => { const f = redFlags([t], L.jobs); const slug = tenderSlug(t); return (
        <tr key={t.tender_id} className="border-t border-border align-top">
          <td className="p-3"><p className="font-medium">{t.title}<DemoTag show={t.is_demo} /></p><p className="font-mono text-xs text-muted-foreground">{t.tender_id} · {t.region}</p></td>
          <td className="p-3"><Badge tone={t.status === "Stalled" ? "danger" : t.status === "Completed" ? "ok" : "muted"}>{t.status}</Badge></td>
          <td className="p-3"><span className="font-mono text-xs">{t.physical_progress_pct}%</span><Bar value={t.physical_progress_pct} /></td>
          <td className="p-3"><span className="font-mono text-xs">{paidPct(t).toFixed(0)}%</span><Bar value={paidPct(t)} tone="warn" /></td>
          <td className="p-3">{f.map((x) => <p key={x.kind} className="text-xs text-destructive">{x.detail}</p>)}</td>
          <td className="p-3"><div className="flex gap-1">
            <Link to="/admin/projects/$slug" params={{ slug }} aria-label={`Edit ${t.title}`} className="rounded p-1.5 hover:bg-muted"><Pencil className="size-4" /></Link>
            <Link to="/projects/$slug" params={{ slug }} aria-label={`View ${t.title}`} className="rounded p-1.5 hover:bg-muted"><ExternalLink className="size-4" /></Link></div></td>
        </tr>); })}</tbody>
    </table></div>}
  </>);
}
