import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, Award, CalendarClock, CalendarPlus, ExternalLink, FileText, Megaphone } from "lucide-react";
import { contractorName, nad, paidPct, redFlags, schedule, tenderSlug } from "@/lib/data";
import { getOfficialTender } from "@/lib/tenders.functions";
import { useLedger, useMe } from "@/lib/session";
import { isStaff } from "@/lib/auth-types";
import { Badge, Bar, PageHead, Stat } from "@/components/ui-bits";
import { AwardWinners, BidGuide, downloadReminder, fmtDay, fmtWhen } from "@/components/official-tender";

// Every official tender and award gets its own page here, so people don't have to dig through CPBN.
export const Route = createFileRoute("/open-tenders_/$id")({
  loader: async ({ params }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.id)) throw notFound();
    const t = await getOfficialTender({ data: { id: params.id } });
    if (!t) throw notFound();
    return t;
  },
  head: ({ loaderData }) => {
    const title = `${loaderData?.title.slice(0, 80) ?? "Tender"} · OpenGov Namibia`;
    const description = loaderData?.status === "awarded" ? "Who won this government tender, for how much, and whether the work is being delivered." : "A government tender open for bids, with the closing date and how to bid properly.";
    return { meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "article" }] };
  },
  notFoundComponent: () => (<div className="py-16 text-center"><h1 className="font-display text-3xl">Tender not found</h1><Link to="/open-tenders" className="mt-6 inline-block text-primary underline">All tenders</Link></div>),
  component: OfficialTender,
});

function Delivery({ tenderId }: { tenderId: string }) {
  const L = useLedger();
  const p = L.tenders.find((x) => x.tender_id === tenderId);
  if (!p) return null;
  const sc = schedule(p), flags = redFlags([p], L.jobs), paid = paidPct(p);
  return (
    <div className="space-y-4 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={p.status === "Stalled" ? "danger" : p.status === "Completed" ? "ok" : "muted"}>{p.status}</Badge>
        {flags.map((f) => <Badge key={f.kind} tone={f.kind === "overrun" ? "warn" : "danger"}>{f.detail}</Badge>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Contractor" value={contractorName(L, p.contractor_id)} />
        <Stat label="Paid so far" value={nad(p.paid_to_date_nad)} note={p.awarded_nad ? `${paid.toFixed(0)}% of ${nad(p.awarded_nad)}` : undefined} />
        <Stat label="Work done" value={`${p.physical_progress_pct}%`} />
        <Stat label={sc?.late ? "Late by" : "Promised completion"} value={!sc ? "Not published" : sc.late ? `${-sc.daysLeft} days` : p.due_on!} note={sc && !sc.late && p.status !== "Completed" ? `${sc.daysLeft} days left` : undefined} />
      </div>
      <div className="grid gap-2 text-xs sm:grid-cols-2"><div>Paid {paid.toFixed(0)}%<Bar value={paid} tone="warn" /></div><div>Built {p.physical_progress_pct}%<Bar value={p.physical_progress_pct} /></div></div>
      <div className="flex flex-wrap gap-2">
        <Link to="/projects/$slug" params={{ slug: tenderSlug(p) }} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground">Full progress and photos</Link>
        <Link to="/projects/$slug" params={{ slug: tenderSlug(p) }} hash="report" className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-sm"><Megaphone className="size-4" />Report what you see on site</Link>
      </div>
    </div>
  );
}

function OfficialTender() {
  const t = Route.useLoaderData();
  const me = useMe();
  const open = t.status === "open" && !!t.closes_at && new Date(t.closes_at) > new Date();
  const days = t.closes_at ? Math.ceil((new Date(t.closes_at).getTime() - Date.now()) / 86_400_000) : 0;
  return (<>
    <Link to="/open-tenders" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />All tenders</Link>
    <PageHead kicker={`${t.reference ?? "No reference"} · Central Procurement Board`} title={t.title} />
    <div className="mb-8 flex flex-wrap items-center gap-2">
      {t.status === "awarded" ? <Badge tone="ok">Awarded</Badge> : open ? <Badge tone={days <= 7 ? "danger" : "warn"}>{days <= 1 ? "Closes within a day" : `Open: ${days} days left`}</Badge> : <Badge>Closed</Badge>}
      {isStaff(me) && t.status === "awarded" && <Link to="/admin/awards/$id" params={{ id: t.id }} className="ml-auto rounded-md border border-border px-3 py-1.5 text-sm">Manage this award</Link>}
    </div>

    <div className="grid items-start gap-8 lg:grid-cols-[1fr_20rem]">
      <div className="min-w-0 space-y-10">
        {t.status === "awarded" ? (<>
          <section>
            <h2 className="mb-3 flex items-center gap-2 font-display text-2xl"><Award className="size-5" />Who won</h2>
            {t.award ? <AwardWinners award={t.award} /> : (
              <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">The winners haven't been confirmed on this site yet. Staff check each award notice before the names and amounts are shown here.</p>)}
          </section>
          <section>
            <h2 className="mb-3 flex items-center gap-2 font-display text-2xl"><CalendarClock className="size-5" />Are they delivering?</h2>
            {t.tracked_by ? <Delivery tenderId={t.tracked_by} /> : (
              <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">No ministry is tracking delivery of this contract here yet. Once one does, you'll see the money paid, the promised completion date and progress on site, and you can report what you see.</p>)}
          </section>
        </>) : (
          <section className="space-y-3 rounded-lg border border-border bg-card p-4 text-sm">
            {t.closes_at && <p>Bids close <span className="font-medium">{fmtWhen(t.closes_at)}</span> (Windhoek time).</p>}
            <p className="text-muted-foreground">By law, bids for this tender go through the official channel named in the bidding document (the e-procurement portal or the tender box). This site can't accept them.</p>
            <div className="flex flex-wrap gap-2">
              {open && <button type="button" onClick={() => downloadReminder(t)} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground"><CalendarPlus className="size-4" />Remind me 3 days before</button>}
              <a href={t.source_key} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5"><ExternalLink className="size-4" />Get the bidding document from CPBN</a>
            </div>
          </section>
        )}

        {t.documents.length > 0 && <section>
          <h2 className="mb-3 flex items-center gap-2 font-display text-xl"><FileText className="size-5" />Official documents</h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-card text-sm">{t.documents.map((d) => <li key={d} className="p-2.5">{d}</li>)}</ul>
          <p className="mt-2 text-xs text-muted-foreground">Published by the Central Procurement Board. <a href={t.source_key} target="_blank" rel="noopener noreferrer" className="text-primary underline">Original notice on cpbn.com.na</a>{t.notice_date && ` · dated ${fmtDay(`${t.notice_date}T12:00:00Z`)}`}</p>
        </section>}
      </div>
      {open && <BidGuide />}
    </div>
  </>);
}
