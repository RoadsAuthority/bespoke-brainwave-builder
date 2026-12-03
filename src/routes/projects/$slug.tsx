import { createFileRoute, Link } from "@tanstack/react-router";
import { Users, Briefcase, Megaphone, Pencil, CalendarClock, ExternalLink } from "lucide-react";
import { tenderBySlug, voteById, contractorById, jobsFor, jobsPerMillion, explainTender, redFlags, paidPct, nad, schedule, SCHEDULE_RULE, type Ledger } from "@/lib/data";
import { canManage } from "@/lib/auth-types";
import { useLedger, useMe } from "@/lib/session";
import { PageHead, Bar, Badge, Stat, DemoTag } from "@/components/ui-bits";
import { OpeningCard, SubcontractCard } from "@/components/opportunity-cards";
import { UpdateForm, UpdatesTimeline } from "@/components/updates";

export const Route = createFileRoute("/projects/$slug")({
  head: ({ params, matches }) => {
    const ledger = (matches[0]?.loaderData as { ledger?: Ledger } | undefined)?.ledger;
    const t = ledger && tenderBySlug(ledger, params.slug);
    const title = `${t?.title ?? "Project"} · OpenGov Namibia`;
    const description = "Where the money came from, what has been built, who is working on site, and what residents report.";
    return { meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] };
  },
  component: Project,
});

function Project() {
  const { slug } = Route.useParams();
  const L = useLedger();
  const me = useMe();
  const t = tenderBySlug(L, slug);
  if (!t) return (<div className="py-16 text-center"><h1 className="font-display text-3xl">Project not found</h1><p className="mt-2 text-muted-foreground">It may have been renamed or removed.</p><Link to="/tenders" className="mt-6 inline-block text-primary underline">Browse all projects</Link></div>);
  const v = voteById(L, t.vote_id), c = contractorById(L, t.contractor_id), j = jobsFor(L, t.tender_id);
  const flags = redFlags([t], L.jobs);
  const paid = paidPct(t);
  const sc = schedule(t);
  return (<>
    <PageHead kicker={`${t.tender_id} · ${t.region}`} title={t.title} sub={explainTender(L, t)} />
    <div className="mb-8 flex flex-wrap items-center gap-2">
      <Badge tone={t.status === "Stalled" ? "danger" : t.status === "Completed" ? "ok" : "muted"}>{t.status}</Badge>
      <DemoTag show={t.is_demo} />
      {flags.map((f) => <Badge key={f.kind} tone={f.kind === "overrun" ? "warn" : "danger"}>{f.detail}</Badge>)}
      {canManage(me, t.vote_id) && <Link to="/admin/projects/$slug" params={{ slug }} className="ml-auto inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-sm"><Pencil className="size-4" />Edit project</Link>}
    </div>

    <h2 className="mb-4 font-display text-2xl">Follow the money</h2>
    <ol className="grid gap-3 sm:grid-cols-4">
      {[["Budget vote", v ? `${v.vote_id} · ${v.ministry}` : t.vote_id], ["Tender", [t.method, t.procuring_entity].filter(Boolean).join(" · ") || "Not yet published"],
        ["Contractor", c ? c.company_name + (c.jv_partners.length ? ` (JV: ${c.jv_partners.join(", ")})` : "") : "Not yet appointed"], ["Delivery", `${t.physical_progress_pct}% built`]].map(([k, x], i) => (
        <li key={k} className="rounded-lg border border-border bg-card p-4"><p className="font-mono text-xs text-primary">{i + 1} · {k}</p><p className="mt-1 text-sm">{x}</p></li>))}
    </ol>
    <div className="mt-4 grid gap-4 sm:grid-cols-4">
      <Stat label="Estimated" value={nad(t.budgeted_nad)} />
      <Stat label="Awarded" value={nad(t.awarded_nad)} />
      <Stat label="Paid to date" value={nad(t.paid_to_date_nad)} note={`${paid.toFixed(0)}% of award`} />
      <Stat label="Still payable" value={nad(Math.max(0, t.awarded_nad - t.paid_to_date_nad))} />
    </div>
    <div className="mt-4 grid gap-2 rounded-lg border border-border bg-card p-4 text-xs sm:grid-cols-2"><div>Paid {paid.toFixed(0)}%<Bar value={paid} tone="warn" /></div><div>Built {t.physical_progress_pct}%<Bar value={t.physical_progress_pct} /></div></div>

    <h2 className="mt-12 mb-4 flex items-center gap-2 font-display text-2xl"><CalendarClock className="size-5" />Is the contractor on time?</h2>
    {sc ? (
      <div className="rounded-lg border border-border bg-card p-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Work started" value={t.starts_on ?? "Not given"} />
          <Stat label="Promised completion" value={t.due_on!} />
          <Stat label={t.status === "Completed" ? "Status" : sc.late ? "Late by" : "Time left"} value={t.status === "Completed" ? "Completed" : sc.late ? `${-sc.daysLeft} days` : `${sc.daysLeft} days`} />
        </div>
        {sc.elapsedPct !== null && t.status !== "Completed" && (
          <div className="mt-4 grid gap-2 text-xs sm:grid-cols-2">
            <div>Contract time used {sc.elapsedPct.toFixed(0)}%<Bar value={sc.elapsedPct} tone={sc.elapsedPct - t.physical_progress_pct > SCHEDULE_RULE.behindByPct ? "danger" : "warn"} /></div>
            <div>Work done {t.physical_progress_pct}%<Bar value={t.physical_progress_pct} /></div>
          </div>)}
        <p className="mt-3 text-xs text-muted-foreground">Work done should keep pace with time used. If you live nearby and see something different, post an update below.</p>
      </div>
    ) : <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">The ministry hasn't published the contract period yet, so lateness can't be checked.</p>}
    {t.source_url && <a href={t.source_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm text-primary underline"><ExternalLink className="size-4" />Official award notice</a>}

    {j && (j.local_jobs_promised > 0 || j.workers_counted > 0) && <>
      <h2 className="mt-12 mb-4 flex items-center gap-2 font-display text-2xl"><Users className="size-5" />Jobs on this project</h2>
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Workers on site" value={String(j.workers_counted)} note={j.counted_on ? `Counted ${j.counted_on}` : undefined} />
        <Stat label="Local hires" value={`${j.local_counted} / ${j.local_jobs_promised}`} note="counted vs promised in bid" />
        <Stat label="Youth (18–35)" value={String(j.youth_counted)} note={j.workers_counted ? `${((j.youth_counted / j.workers_counted) * 100).toFixed(0)}% of workers` : undefined} />
        <Stat label="Jobs per N$1m paid" value={jobsPerMillion(t, j).toFixed(1)} />
      </div>
      {j.local_jobs_promised > 0 && <div className="mt-3 rounded-lg border border-border bg-card p-4 text-xs">Local hiring vs promise<Bar value={(j.local_counted / j.local_jobs_promised) * 100} tone={j.local_counted < j.local_jobs_promised / 2 ? "danger" : "primary"} /></div>}
    </>}

    {j && (j.openings.length > 0 || j.subcontracts.length > 0) && <>
      <h2 className="mt-12 mb-4 flex items-center gap-2 font-display text-2xl"><Briefcase className="size-5" />Work available</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {j.openings.map((o) => <OpeningCard key={o.role} opening={o} tender={t} showProject={false} />)}
        {j.subcontracts.map((s) => <SubcontractCard key={s.package} sub={s} tender={t} showProject={false} />)}
      </div>
    </>}

    <h2 id="report" className="mt-12 mb-4 flex scroll-mt-4 items-center gap-2 font-display text-2xl"><Megaphone className="size-5" />Progress from the ground</h2>
    <div className="grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <UpdateForm key={t.tender_id} tenders={[t]} defaultTenderId={t.tender_id} lockProject />
      <UpdatesTimeline tenderId={t.tender_id} />
    </div>
  </>);
}
