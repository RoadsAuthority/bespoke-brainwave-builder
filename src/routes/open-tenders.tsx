import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Award, CalendarPlus, ChevronRight, FileText, Search } from "lucide-react";
import { contractorName, redFlags, schedule } from "@/lib/data";
import { listOfficialTenders, type ExternalTender } from "@/lib/tenders.functions";
import { useLedger } from "@/lib/session";
import { Badge, PageHead, Stat } from "@/components/ui-bits";
import { BidGuide, downloadReminder, fmtDay, fmtWhen, winnersLine } from "@/components/official-tender";

const description = "Government tenders open for bids now, who won past tenders and whether they're delivering. Imported daily from the Central Procurement Board of Namibia.";
export const Route = createFileRoute("/open-tenders")({
  loader: () => listOfficialTenders(),
  head: () => ({ meta: [{ title: "Open government tenders · OpenGov Namibia" }, { name: "description", content: description }, { property: "og:title", content: "Open government tenders · OpenGov Namibia" }, { property: "og:description", content: description }, { property: "og:type", content: "website" }] }),
  component: OpenTenders,
});

function TenderCard({ t, now }: { t: ExternalTender; now: Date }) {
  const days = Math.ceil((new Date(t.closes_at!).getTime() - now.getTime()) / 86_400_000);
  return (
    <article className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap gap-2"><Badge tone={days <= 7 ? "danger" : "warn"}>{days <= 1 ? "Closes within a day" : `${days} days left`}</Badge><Badge>CPBN</Badge></div>
      <h3 className="font-medium"><Link to="/open-tenders/$id" params={{ id: t.id }} className="hover:underline">{t.title}</Link></h3>
      <p className="font-mono text-xs text-muted-foreground">{t.reference}</p>
      <p className="text-sm">Closes <span className="font-medium">{fmtWhen(t.closes_at!)}</span> (Windhoek time)</p>
      {t.documents.length > 0 && <p className="flex items-start gap-1 text-xs text-muted-foreground"><FileText className="mt-0.5 size-3 shrink-0" />{t.documents.length} document{t.documents.length > 1 ? "s" : ""}</p>}
      <div className="mt-auto flex flex-wrap gap-2 pt-2">
        <Link to="/open-tenders/$id" params={{ id: t.id }} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground">Details<ChevronRight className="size-4" /></Link>
        <button type="button" onClick={() => downloadReminder(t)} className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-sm"><CalendarPlus className="size-4" />Remind me</button>
      </div>
    </article>
  );
}

function AwardRow({ t }: { t: ExternalTender }) {
  const L = useLedger();
  const p = t.tracked_by ? L.tenders.find((x) => x.tender_id === t.tracked_by) : undefined;
  const sc = p && schedule(p);
  const flags = p ? redFlags([p], L.jobs) : [];
  const winner = t.award ? winnersLine(t.award) : p?.contractor_id ? contractorName(L, p.contractor_id) : null;
  return (
    <li>
      <Link to="/open-tenders/$id" params={{ id: t.id }} className="flex flex-wrap items-start gap-3 p-3 text-sm hover:bg-muted/60">
        <Award className={`mt-0.5 size-4 shrink-0 ${winner ? "text-ok" : "text-muted-foreground"}`} />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{t.title}</p>
          <p className="mt-1 text-xs">{winner ? <>Won by <span className="font-medium">{winner}</span></> : <span className="text-muted-foreground">Winner not confirmed here yet</span>}
            {p && <> · {p.physical_progress_pct}% built{sc && p.status !== "Completed" && (sc.late ? ` · ${-sc.daysLeft} days late` : ` · due ${p.due_on}`)}</>}</p>
          {(p || flags.length > 0) && <div className="mt-1 flex flex-wrap gap-1">{p && <Badge tone={p.status === "Stalled" ? "danger" : p.status === "Completed" ? "ok" : "muted"}>Tracking: {p.status}</Badge>}
            {flags.map((f) => <Badge key={f.kind} tone={f.kind === "overrun" ? "warn" : "danger"}>{f.detail}</Badge>)}</div>}
        </div>
        <span className="font-mono text-xs text-muted-foreground">{t.reference ?? ""}</span>
        <ChevronRight className="size-4 self-center text-muted-foreground" />
      </Link>
    </li>
  );
}

function OpenTenders() {
  const { open, awards, lastImport } = Route.useLoaderData();
  const now = new Date();
  const [term, setTerm] = useState("");
  const [shown, setShown] = useState(30);
  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  const list = awards.filter((t) => words.every((w) => `${t.title} ${t.reference ?? ""} ${t.award?.winners.map((x) => x.name).join(" ") ?? ""}`.toLowerCase().includes(w)));
  return (<>
    <PageHead kicker="Official tenders" title="Government work open for bids, who won, and whether they deliver." sub="Imported daily from the Central Procurement Board of Namibia (CPBN). Bids must go through the official channel named in each notice. This site can't accept them." />
    <div className="mb-6 grid gap-4 sm:grid-cols-3">
      <Stat label="Open now" value={String(open.length)} note="from CPBN" />
      <Stat label="Awards with confirmed winners" value={String(awards.filter((t) => t.award).length)} note={`of ${awards.length} award notices`} />
      <Stat label="Last checked" value={lastImport ? fmtDay(lastImport) : "Never"} note={lastImport ? undefined : "No import has run yet"} />
    </div>

    <div className="grid items-start gap-8 lg:grid-cols-[1fr_20rem]">
      <section className="min-w-0">
        <h2 className="mb-3 font-display text-2xl">Open for bids</h2>
        {!open.length ? <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No open CPBN tenders right now{lastImport ? "" : ", or none have been imported yet"}. Smaller jobs on public projects are on <Link to="/opportunities" className="text-primary underline">Find work</Link>.</p> :
          <div className="grid gap-3 md:grid-cols-2">{open.map((t) => <TenderCard key={t.id} t={t} now={now} />)}</div>}

        {awards.length > 0 && <>
          <h2 className="mt-12 mb-1 font-display text-2xl">Who won, and are they delivering?</h2>
          <p className="mb-3 text-sm text-muted-foreground">Every contract the CPBN has awarded. Open one to see the winners and amounts, and, where a ministry tracks it, the money paid, the promised completion date and how far the work has got.</p>
          <label className="relative mb-3 block"><Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <input className="w-full rounded-md border border-input bg-background py-2 pr-3 pl-8 text-sm" placeholder="Search by project, place, reference or company" value={term} onChange={(e) => { setTerm(e.target.value); setShown(30); }} /></label>
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">{list.slice(0, shown).map((t) => <AwardRow key={t.id} t={t} />)}
            {!list.length && <li className="p-4 text-sm text-muted-foreground">No matching awards.</li>}</ul>
          {list.length > shown && <button type="button" className="mt-3 text-sm text-primary underline" onClick={() => setShown(shown + 30)}>Show more ({list.length - shown} left)</button>}
        </>}
      </section>
      <BidGuide />
    </div>
  </>);
}
