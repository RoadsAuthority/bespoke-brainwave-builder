import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Award, CalendarPlus, ClipboardCheck, ExternalLink, FileText } from "lucide-react";
import { READINESS, contractorName, nad, redFlags, schedule, tenderSlug } from "@/lib/data";
import { listOfficialTenders, type ExternalTender } from "@/lib/tenders.functions";
import { useLedger } from "@/lib/session";
import { Badge, PageHead, Stat } from "@/components/ui-bits";

const description = "Government tenders open for bids now, imported daily from the Central Procurement Board of Namibia, with a plain guide to bidding properly.";
export const Route = createFileRoute("/open-tenders")({
  loader: () => listOfficialTenders(),
  head: () => ({ meta: [{ title: "Open government tenders · OpenGov Namibia" }, { name: "description", content: description }, { property: "og:title", content: "Open government tenders · OpenGov Namibia" }, { property: "og:description", content: description }, { property: "og:type", content: "website" }] }),
  component: OpenTenders,
});

const when = (iso: string) => new Date(iso).toLocaleString("en-NA", { timeZone: "Africa/Windhoek", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-NA", { timeZone: "Africa/Windhoek", day: "numeric", month: "short", year: "numeric" });

/** A calendar reminder file, so bidders don't miss the deadline. Made in the browser; nothing is sent. */
function downloadReminder(t: ExternalTender) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
  const close = new Date(t.closes_at!);
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//OpenGov Namibia//Tenders//EN", "BEGIN:VEVENT",
    `UID:${t.id}@opengov-namibia`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(close)}`, `DTEND:${stamp(new Date(close.getTime() + 30 * 60_000))}`,
    `SUMMARY:${esc(`Tender closes: ${t.reference ?? t.title.slice(0, 60)}`)}`, `DESCRIPTION:${esc(`${t.title}\nBid through the official channel. Details: ${t.source_key}`)}`,
    `URL:${t.source_key}`, "BEGIN:VALARM", "TRIGGER:-P3D", "ACTION:DISPLAY", "DESCRIPTION:Tender closes in 3 days", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = `tender-${(t.reference ?? t.id).replace(/[^\w-]+/g, "-")}.ics`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function TenderCard({ t, now }: { t: ExternalTender; now: Date }) {
  const days = Math.ceil((new Date(t.closes_at!).getTime() - now.getTime()) / 86_400_000);
  return (
    <article className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap gap-2"><Badge tone={days <= 7 ? "danger" : "warn"}>{days <= 1 ? "Closes within a day" : `${days} days left`}</Badge><Badge>CPBN</Badge></div>
      <h3 className="font-medium">{t.title}</h3>
      <p className="font-mono text-xs text-muted-foreground">{t.reference}</p>
      <p className="text-sm">Closes <span className="font-medium">{when(t.closes_at!)}</span> (Windhoek time)</p>
      {t.documents.length > 0 && <p className="flex items-start gap-1 text-xs text-muted-foreground"><FileText className="mt-0.5 size-3 shrink-0" />Documents on CPBN: {t.documents.slice(0, 4).join(" · ")}{t.documents.length > 4 && ` +${t.documents.length - 4} more`}</p>}
      <div className="mt-auto flex flex-wrap gap-2 pt-2">
        <a href={t.source_key} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"><ExternalLink className="size-4" />Details and documents</a>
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
  return (
    <li className="flex flex-wrap items-start gap-3 p-3 text-sm">
      <Award className="mt-0.5 size-4 shrink-0 text-ok" />
      <div className="min-w-0 flex-1">
        {p ? <Link to="/projects/$slug" params={{ slug: tenderSlug(p) }} className="font-medium hover:underline">{t.title}</Link> : <p>{t.title}</p>}
        {p ? (
          <div className="mt-1 space-y-1">
            <p className="text-xs">Won by <span className="font-medium">{contractorName(L, p.contractor_id)}</span>{p.awarded_nad > 0 && <> for <span className="font-mono">{nad(p.awarded_nad)}</span></>} · {p.physical_progress_pct}% built
              {sc && p.status !== "Completed" && (sc.late ? ` · ${-sc.daysLeft} days late` : ` · due ${p.due_on}`)}</p>
            <div className="flex flex-wrap gap-1"><Badge tone={p.status === "Stalled" ? "danger" : p.status === "Completed" ? "ok" : "muted"}>{p.status}</Badge>
              {flags.map((f) => <Badge key={f.kind} tone={f.kind === "overrun" ? "warn" : "danger"}>{f.detail}</Badge>)}</div>
          </div>
        ) : <p className="mt-1 text-xs text-muted-foreground">Not tracked here yet. The winner is named in the award documents: <a href={t.source_key} target="_blank" rel="noopener noreferrer" className="text-primary underline">read the notice on CPBN</a>.</p>}
      </div>
      <span className="font-mono text-xs text-muted-foreground">{t.reference ?? ""} {t.notice_date ? day(`${t.notice_date}T12:00:00Z`) : ""}</span>
    </li>
  );
}

function OpenTenders() {
  const { open, awards, lastImport } = Route.useLoaderData();
  const now = new Date();
  const [done, setDone] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setDone((d) => { const n = new Set(d); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (<>
    <PageHead kicker="Official tenders" title="Government work open for bids, and how to bid properly." sub="Imported daily from the Central Procurement Board of Namibia (CPBN). Bids must go through the official channel named in each notice. This site can't accept them." />
    <div className="mb-6 grid gap-4 sm:grid-cols-3">
      <Stat label="Open now" value={String(open.length)} note="from CPBN" />
      <Stat label="Closing within 14 days" value={String(open.filter((t) => new Date(t.closes_at!).getTime() - now.getTime() < 14 * 86_400_000).length)} />
      <Stat label="Last checked" value={lastImport ? day(lastImport) : "Never"} note={lastImport ? undefined : "No import has run yet"} />
    </div>

    <div className="grid items-start gap-8 lg:grid-cols-[1fr_20rem]">
      <section>
        <h2 className="mb-3 font-display text-2xl">Open for bids</h2>
        {!open.length ? <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No open CPBN tenders right now{lastImport ? "" : ", or none have been imported yet"}. Smaller jobs on public projects are on <Link to="/opportunities" className="text-primary underline">Find work</Link>.</p> :
          <div className="grid gap-3 md:grid-cols-2">{open.map((t) => <TenderCard key={t.id} t={t} now={now} />)}</div>}

        {awards.length > 0 && <>
          <h2 className="mt-12 mb-3 font-display text-2xl">Who won, and are they delivering?</h2>
          <p className="mb-3 text-sm text-muted-foreground">Contracts the CPBN has awarded. Where a ministry tracks one here, you can see the winner, the money paid, the promised completion date and how far the work has got, and <span className="font-medium text-foreground">report what you see on site</span>.</p>
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">{awards.map((t) => <AwardRow key={t.id} t={t} />)}</ul>
        </>}
      </section>

      <aside className="space-y-4 lg:sticky lg:top-4">
        <section className="rounded-lg border border-border bg-card p-4 text-sm">
          <h2 className="font-display text-lg">How to bid properly</h2>
          <ol className="mt-2 list-decimal space-y-2 pl-5">
            <li>Open the notice on CPBN and read the <span className="font-medium">bidding document</span>: it says what to submit, where, and how.</li>
            <li>Check you qualify: some tenders are reserved for local, SME or youth-owned businesses.</li>
            <li>Get your documents ready early (checklist below). Certificates can take weeks.</li>
            <li>Submit <span className="font-medium">only</span> the way the notice says (e-procurement portal or tender box), before the closing time. Late bids are rejected.</li>
            <li>Go to the public bid opening if you can: it's your right, and you'll see the other prices.</li>
          </ol>
          <p className="mt-3 text-xs text-muted-foreground">Nobody legitimate asks for money to "guarantee" a tender. Report it to the Anti-Corruption Commission.</p>
        </section>
        <details className="rounded-lg border border-border bg-card p-4 text-sm">
          <summary className="flex cursor-pointer items-center gap-2 font-medium"><ClipboardCheck className="size-4" />Am I ready to bid? <span className="ml-auto font-mono text-xs">{done.size}/{READINESS.length}</span></summary>
          <ul className="mt-3 space-y-2">{READINESS.map((r) => (
            <li key={r.id}><label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={done.has(r.id)} onChange={() => toggle(r.id)} />{r.label}</label></li>))}</ul>
          <p className="mt-3 text-xs text-muted-foreground">Typical requirements. Each bidding document has the final list.</p>
        </details>
      </aside>
    </div>
  </>);
}
