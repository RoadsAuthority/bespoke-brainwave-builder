import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, Pencil } from "lucide-react";
import { ministryName, paidPct, redFlags, tenderSlug, type Ledger } from "@/lib/data";
import { canManage } from "@/lib/auth-types";
import { suggestRating } from "@/lib/commitments";
import { useLedger, useMe } from "@/lib/session";
import { Badge, Bar, DemoTag, PageHead, Stat } from "@/components/ui-bits";
import { CommitmentProgress, QuarterTimeline, RatingBadge } from "@/components/commitments";
import { DocumentCard } from "@/components/documents";
import { listDocuments } from "@/lib/documents.functions";
import type { DocumentRow } from "@/lib/documents";

export const Route = createFileRoute("/commitments/$id")({
  loader: ({ params }) => listDocuments({ data: { scope: "public", commitment_id: params.id } }).catch(() => [] as DocumentRow[]),
  head: ({ params, matches }) => {
    const L = (matches[0]?.loaderData as { ledger?: Ledger } | undefined)?.ledger;
    const c = L?.commitments.find((x) => x.id === params.id);
    const title = `${c?.title ?? "Commitment"} · OpenGov Namibia`;
    const description = "Who promised it, by when, quarterly progress ratings and the evidence behind them.";
    return { meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] };
  },
  component: CommitmentPage,
});

function CommitmentPage() {
  const { id } = Route.useParams();
  const L = useLedger();
  const me = useMe();
  const docs = Route.useLoaderData();
  const now = new Date();
  const c = L.commitments.find((x) => x.id === id);
  if (!c) return (<div className="py-16 text-center"><h1 className="font-display text-3xl">Commitment not found</h1><Link to="/commitments" className="mt-6 inline-block text-primary underline">All commitments</Link></div>);
  const s = suggestRating(L, c, now);
  const projects = c.tender_ids.map((tid) => L.tenders.find((t) => t.tender_id === tid)).filter((t) => !!t);
  return (<>
    <PageHead kicker={`${c.vote_id} · ${ministryName(L, c.vote_id)}`} title={c.title} sub={c.ndp_goal || undefined} />
    <div className="mb-8 flex flex-wrap items-center gap-2">
      <DemoTag show={c.is_demo} />
      {canManage(me, c.vote_id) && <Link to="/admin/commitments/$id" params={{ id: c.id }} className="ml-auto inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-sm"><Pencil className="size-4" />Edit or file a quarterly report</Link>}
    </div>

    <div className="grid gap-4 sm:grid-cols-4">
      <Stat label="Responsible official" value={c.responsible_official || "Not named"} />
      <Stat label="Target" value={`${c.target.toLocaleString("en-NA")} ${c.unit}`} note={`from ${c.baseline.toLocaleString("en-NA")} at start`} />
      <Stat label="Timeline" value={c.due_date} note={`started ${c.start_date}`} />
      <Stat label="Time used" value={`${Math.round(s.elapsed * 100)}%`} />
    </div>
    <div className="mt-4 rounded-lg border border-border bg-card p-4"><CommitmentProgress c={c} actual={s.actual} progress={s.progress} /></div>

    <div className="mt-6 grid gap-4 md:grid-cols-2">
      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="font-display text-xl">The ministry's own rating</h2>
        <div className="mt-3"><RatingBadge rating={s.selfRating} /></div>
        <p className="mt-2 text-sm text-muted-foreground">{s.selfRating ? "From the latest quarterly report." : "No quarterly report has been filed yet."}</p>
      </section>
      <section className={`rounded-lg border bg-card p-5 ${s.mismatch ? "border-destructive/60" : "border-border"}`}>
        <h2 className="font-display text-xl">What the evidence suggests</h2>
        <div className="mt-3"><RatingBadge rating={s.rating} /></div>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">{s.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        {s.mismatch && <p className="mt-3 flex items-start gap-1 text-sm text-destructive"><AlertTriangle className="mt-0.5 size-4 shrink-0" />The ministry's rating is more optimistic than the evidence.</p>}
      </section>
    </div>

    <h2 className="mt-12 mb-4 font-display text-2xl">Quarterly reports</h2>
    <QuarterTimeline L={L} c={c} now={now} />

    {docs.length > 0 && <>
      <h2 className="mt-12 mb-4 font-display text-2xl">Source documents, in plain language</h2>
      <div className="grid gap-3 md:grid-cols-2">{docs.map((d) => <DocumentCard key={d.id} L={L} doc={d} />)}</div>
    </>}

    <h2 className="mt-12 mb-4 font-display text-2xl">Projects delivering this</h2>
    {!projects.length ? <p className="text-sm text-muted-foreground">No projects linked yet.</p> :
      <div className="grid gap-3 md:grid-cols-2">{projects.map((t) => (
        <article key={t.tender_id} className="rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <Link to="/projects/$slug" params={{ slug: tenderSlug(t) }} className="font-medium hover:underline">{t.title}</Link>
            <Badge tone={t.status === "Stalled" ? "danger" : t.status === "Completed" ? "ok" : "muted"}>{t.status}</Badge>
          </div>
          <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2"><div>Paid {paidPct(t).toFixed(0)}%<Bar value={paidPct(t)} tone="warn" /></div><div>Built {t.physical_progress_pct}%<Bar value={t.physical_progress_pct} /></div></div>
          {redFlags([t], L.jobs).map((f) => <p key={f.kind} className="mt-2 text-xs text-destructive">{f.detail}</p>)}
        </article>))}</div>}
  </>);
}
