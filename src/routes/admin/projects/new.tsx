import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Award, CircleAlert, CircleCheck, CircleHelp, ExternalLink, FileText, RefreshCw, Search, Sparkles } from "lucide-react";
import { REGIONS, nad, tenderSlug } from "@/lib/data";
import { projectFromNotice } from "@/lib/cpbn";
import { getAwardNotice, listAwardNotices, readAward, type AwardReading } from "@/lib/tenders.functions";
import { readError } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { PageHead } from "@/components/ui-bits";
import { ProjectForm } from "@/components/project-form";

export const Route = createFileRoute("/admin/projects/new")({
  validateSearch: (s: Record<string, unknown>): { from?: string } =>
    typeof s["from"] === "string" && /^[0-9a-f-]{36}$/i.test(s["from"]) ? { from: s["from"] } : {},
  loaderDeps: ({ search }) => ({ from: search.from }),
  loader: async ({ deps }) => ({ notice: deps.from ? await getAwardNotice({ data: { id: deps.from } }) : null }),
  component: NewProject,
});

type Notice = NonNullable<Awaited<ReturnType<typeof getAwardNotice>>>;

/** Award documents worth opening first: they name the winner and the amount. */
const isAwardDoc = (d: string) => /notice of (procurement )?award|selection of award|executive summary/i.test(d);

function NoticePicker() {
  const q = useQuery({ queryKey: ["award-notices"], queryFn: () => listAwardNotices() });
  const [term, setTerm] = useState("");
  const [showTracked, setShowTracked] = useState(false);
  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  const list = (q.data ?? []).filter((n) => (showTracked || !n.tracked_by) && words.every((w) => `${n.title} ${n.reference ?? ""}`.toLowerCase().includes(w)));
  return (
    <details className="mb-8 rounded-lg border border-border bg-card p-4" open>
      <summary className="flex cursor-pointer items-center gap-2 font-display text-lg"><Award className="size-5 text-ok" />Start from a CPBN award notice</summary>
      <p className="mt-2 text-sm text-muted-foreground">Pick a contract the Central Procurement Board has awarded, so the public can follow whether the winner delivers. Title, number and method are filled in for you.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-1"><Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <input className="w-full rounded-md border border-input bg-background py-2 pr-3 pl-8 text-sm" placeholder="Search, e.g. clinic, Oshikoto, W/ONB" value={term} onChange={(e) => setTerm(e.target.value)} /></label>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={showTracked} onChange={(e) => setShowTracked(e.target.checked)} />Show ones already tracked</label>
      </div>
      {q.isLoading ? <p className="mt-3 text-sm text-muted-foreground">Loading notices…</p> :
        q.error ? <p role="alert" className="mt-3 text-sm text-destructive">Couldn't load award notices.</p> :
        !q.data?.length ? <p className="mt-3 text-sm text-muted-foreground">No award notices imported yet. A superadmin can import them under Tender imports.</p> :
        <ul className="mt-3 max-h-80 divide-y divide-border overflow-y-auto rounded-md border border-border">{list.slice(0, 100).map((n) => (
          <li key={n.id} className="flex flex-wrap items-center gap-2 p-2 text-sm">
            <span className="min-w-0 flex-1">{n.title} <span className="font-mono text-xs text-muted-foreground">{n.reference}</span>
              {n.ai_winner_count > 0 ? <span className="block text-xs text-ok"><Sparkles className="mr-1 inline size-3" />Winner read: {n.ai_winners.join(", ")}{n.ai_winner_count > 3 && ` +${n.ai_winner_count - 3} more`}</span>
                : n.ai_pending ? <span className="block text-xs text-muted-foreground">Waiting for the AI to read the award</span>
                : n.ai_error ? <span className="block text-xs text-muted-foreground">AI couldn't read it: {n.ai_error}</span> : null}</span>
            {n.tracked_by
              ? <Link to="/admin/projects/$slug" params={{ slug: tenderSlug({ tender_id: n.tracked_by }) }} className="text-xs text-primary underline">Already tracked</Link>
              : <Link to="/admin/projects/new" search={{ from: n.id }} className="rounded-md border border-border px-2 py-1 text-xs font-medium hover:bg-muted">Track this contract</Link>}
          </li>))}
          {!list.length && <li className="p-3 text-sm text-muted-foreground">No matching notices.</li>}
        </ul>}
    </details>
  );
}

function Check({ ok, yes, no, unknown }: { ok: boolean | null; yes: string; no: string; unknown: string }) {
  const [Icon, cls, text] = ok === true ? [CircleCheck, "text-ok", yes] : ok === false ? [CircleAlert, "text-destructive", no] : [CircleHelp, "text-muted-foreground", unknown];
  return <li className={`flex items-start gap-1.5 ${cls}`}><Icon className="mt-0.5 size-4 shrink-0" />{text}</li>;
}

function FromNotice({ n, reading, onRead, chosen, onChoose }: { n: Notice; reading: AwardReading | null; onRead: (r: AwardReading) => void; chosen: number; onChoose: (i: number) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const docs = n.documents.filter(isAwardDoc);
  const read = async (force: boolean) => {
    setBusy(true); setError("");
    try { onRead(await readAward({ data: { id: n.id, force } })); } catch (e) { setError(readError(e)); } finally { setBusy(false); }
  };
  return (
    <div className="mb-6 space-y-3 rounded-lg border border-primary/40 bg-card p-4 text-sm">
      <p className="font-medium">Filling in from CPBN notice {n.reference}</p>
      {n.tracked_by && <p role="alert" className="text-destructive">This notice is already tracked by project {n.tracked_by}.</p>}
      {!reading ? (<>
        <p className="text-muted-foreground">The winner and amount are in the award document on CPBN. The AI can read it for you (up to 2 minutes); you check the result before saving.</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" disabled={busy} onClick={() => read(false)}><Sparkles />{busy ? "Reading the award notice…" : "Read the award with AI"}</Button>
          <a href={n.source_key} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline"><ExternalLink className="size-4" />Or open it on CPBN</a>
        </div>
        {docs.length > 0 && <p className="flex items-start gap-1 text-xs text-muted-foreground"><FileText className="mt-0.5 size-3 shrink-0" />Award documents: {docs.join(" · ")}</p>}
      </>) : !reading.found ? (
        <p className="text-muted-foreground">The AI couldn't find a winner in "{reading.document_name}". <a href={reading.pdf_url} target="_blank" rel="noopener noreferrer" className="text-primary underline">Open the document</a> and fill in the form yourself.</p>
      ) : (<>
        {reading.winners.length > 1 ? (
          <fieldset><legend className="font-medium">{reading.winners.length} suppliers won parts of this tender. A project follows one contract: pick it.</legend>
            <div className="mt-2 grid gap-1">{reading.winners.map((w, i) => (
              <label key={w.name} className="flex flex-wrap items-center gap-2 rounded-md px-2 py-1 hover:bg-muted">
                <input type="radio" name="winner" checked={chosen === i} onChange={() => onChoose(i)} />
                <span className="min-w-0 flex-1">{w.name}{w.lines > 1 && <span className="text-xs text-muted-foreground"> · {w.lines} items</span>}</span>
                <span className="font-mono">{w.amount_nad === null ? "amount unclear" : nad(w.amount_nad)}</span>
              </label>))}</div>
          </fieldset>
        ) : (
          <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
            <dt className="text-muted-foreground">Winner</dt><dd className="font-medium">{reading.winners[0]!.name}</dd>
            <dt className="text-muted-foreground">Amount</dt><dd><span className="font-mono">N$ {reading.total_text || reading.winners[0]!.amount_nad}</span>{reading.includes_vat && " incl. VAT"}</dd>
          </dl>
        )}
        <dl className="grid gap-x-6 gap-y-1 text-xs sm:grid-cols-[auto_1fr]">
          {reading.winners.length > 1 && reading.total_nad !== null && <><dt className="text-muted-foreground">Total, all suppliers</dt><dd className="font-mono">{nad(reading.total_nad)}{reading.includes_vat && " incl. VAT"}</dd></>}
          {reading.amount_words && <><dt className="text-muted-foreground">In words</dt><dd>{reading.amount_words}</dd></>}
          {reading.notice_date && <><dt className="text-muted-foreground">Notice dated</dt><dd>{reading.notice_date}</dd></>}
        </dl>
        <ul className="space-y-1 text-xs">
          {reading.checks.rows_add_up !== null && <Check ok={reading.checks.rows_add_up} yes="Each line of the award table adds up to the printed total." no="The lines don't add up to the printed total: some amounts may be misread. Check the document." unknown="" />}
          <Check ok={reading.checks.amount_matches_words} yes="The amount in figures matches the amount written in words." no="The amount in figures does NOT match the amount in words. Check the document." unknown="No amount in words to cross-check. Check the figures against the document." />
          <Check ok={reading.checks.reference_matches} yes={`Reference ${reading.reference_printed} matches this notice.`} no={`The document says ${reading.reference_printed || "a different reference"}. Make sure it's the right notice.`} unknown="The reference number couldn't be checked." />
        </ul>
        <p className="text-xs text-muted-foreground">Read by AI ({reading.model}) from <a href={reading.pdf_url} target="_blank" rel="noopener noreferrer" className="text-primary underline">{reading.document_name}</a>. The winner and amount are filled in below: compare them with the document, add the contract period, then save. Nothing is public until you save.</p>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => read(true)}><RefreshCw />{busy ? "Reading again…" : "Read again"}</Button>
      </>)}
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </div>
  );
}

function NewProject() {
  const { notice } = Route.useLoaderData();
  const { from } = Route.useSearch();
  // Readings saved before per-winner totals existed are ignored (read again).
  const [reading, setReading] = useState<AwardReading | null>(notice?.reading && Array.isArray(notice.reading.winners) ? notice.reading : null);
  const [chosen, setChosen] = useState(0);
  // Winners confirmed on the Awards page (possibly corrected) come before the AI's raw reading.
  const published = notice?.award ?? null;
  const winner = published ? published.winners[chosen] : reading?.found ? reading.winners[chosen] : undefined;
  const prefill = notice ? { ...projectFromNotice(notice, REGIONS), source_url: notice.source_key,
    ...(winner ? { contractor_name: winner.name, ...(winner.amount_nad !== null ? { awarded_nad: Math.round(winner.amount_nad) } : {}) } : {}) } : undefined;
  return (<>
    <PageHead kicker="New project" title="Add a project" sub="Enter what's on the award notice. You can post progress updates with photos once it's saved." />
    {notice && published ? (
      <div className="mb-6 space-y-2 rounded-lg border border-primary/40 bg-card p-4 text-sm">
        <p className="font-medium">Filling in from CPBN notice {notice.reference}: winners confirmed on the <Link to="/admin/awards/$id" params={{ id: notice.id }} className="text-primary underline">Awards page</Link></p>
        {notice.tracked_by && <p role="alert" className="text-destructive">This notice is already tracked by project {notice.tracked_by}.</p>}
        {published.winners.length > 1 && <fieldset><legend>{published.winners.length} suppliers won parts of this tender. A project follows one contract: pick it.</legend>
          <div className="mt-2 grid gap-1">{published.winners.map((w, i) => (
            <label key={w.name} className="flex flex-wrap items-center gap-2 rounded-md px-2 py-1 hover:bg-muted">
              <input type="radio" name="winner" checked={chosen === i} onChange={() => setChosen(i)} />
              <span className="min-w-0 flex-1">{w.name}</span><span className="font-mono">{w.amount_nad === null ? "not stated" : nad(w.amount_nad)}</span>
            </label>))}</div></fieldset>}
        <p className="text-xs text-muted-foreground">The winner and amount are filled in below. Add the contract period from the signed contract, then save.</p>
      </div>
    ) : notice ? <FromNotice key={notice.id} n={notice} reading={reading} onRead={(r) => { setChosen(0); setReading(r); }} chosen={chosen} onChoose={setChosen} />
      : from ? <p role="alert" className="mb-6 text-sm text-destructive">That award notice wasn't found.</p> : <NoticePicker />}
    <ProjectForm key={`${notice?.id ?? "blank"}-${reading?.read_at ?? ""}-${chosen}`} {...(prefill ? { prefill } : {})} />
  </>);
}
