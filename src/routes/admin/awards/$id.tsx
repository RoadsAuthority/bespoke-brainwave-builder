import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, ExternalLink, Plus, RefreshCw, Sparkles, Trash2, Upload } from "lucide-react";
import { nad, tenderSlug } from "@/lib/data";
import { parseAmount } from "@/lib/cpbn";
import { getAwardNotice, publishAward, readAward, unpublishAward, type AwardReading, type PublishedAward } from "@/lib/tenders.functions";
import { readError } from "@/lib/errors";
import { Badge, PageHead } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { AwardChecks, AwardWinners, fmtDay } from "@/components/official-tender";

export const Route = createFileRoute("/admin/awards/$id")({
  loader: async ({ params }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.id)) throw notFound();
    const n = await getAwardNotice({ data: { id: params.id } });
    if (!n) throw notFound();
    return n;
  },
  component: AdminAward,
});

const input = "w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm";
type Row = { name: string; amount: string };
const money = (n: number | null) => (n === null ? "" : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

/** The editable form, filled from what's published, else from the AI's reading. */
function formFrom(published: PublishedAward | null, reading: AwardReading | null) {
  if (published) return { rows: published.winners.map((w) => ({ name: w.name, amount: money(w.amount_nad) })), total: money(published.total_nad), vat: published.includes_vat, date: published.notice_date ?? "" };
  if (reading?.found) return { rows: reading.winners.map((w) => ({ name: w.name, amount: money(w.amount_nad) })), total: money(reading.total_nad), vat: reading.includes_vat, date: reading.notice_date ?? "" };
  return { rows: [{ name: "", amount: "" }], total: "", vat: true, date: "" };
}

function AdminAward() {
  const n = Route.useLoaderData();
  const router = useRouter();
  const valid = (r: AwardReading | null) => (r && Array.isArray(r.winners) ? r : null);
  const [reading, setReading] = useState<AwardReading | null>(valid(n.reading));
  const [form, setForm] = useState(() => formFrom(n.award, valid(n.reading)));
  const [busy, setBusy] = useState<"" | "read" | "publish">("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const read = async (force: boolean) => {
    setBusy("read"); setError(""); setSaved("");
    try {
      const r = await readAward({ data: { id: n.id, force } });
      setReading(r);
      if (!n.award) setForm(formFrom(null, r));
    } catch (e) { setError(readError(e)); } finally { setBusy(""); }
  };
  const setRow = (i: number, patch: Partial<Row>) => setForm({ ...form, rows: form.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const amounts = form.rows.map((r) => (r.amount.trim() ? parseAmount(r.amount) : null));
  const badAmount = form.rows.some((r, i) => r.amount.trim() && amounts[i] === null);
  const sum = amounts.every((a) => a !== null) ? Math.round(amounts.reduce((s, a) => s + (a ?? 0), 0) * 100) / 100 : null;
  const total = form.total.trim() ? parseAmount(form.total) : null;
  const totalMismatch = form.rows.length > 1 && total !== null && sum !== null && Math.round(total * 100) !== Math.round(sum * 100);

  const publish = async () => {
    setBusy("publish"); setError(""); setSaved("");
    try {
      if (badAmount || (form.total.trim() && total === null)) throw new Error("Write amounts as numbers, e.g. 60,869,844.05.");
      await publishAward({ data: { id: n.id, winners: form.rows.map((r, i) => ({ name: r.name.trim(), amount_nad: amounts[i] ?? null })),
        total_nad: total ?? (form.rows.length === 1 ? amounts[0] ?? null : sum), includes_vat: form.vat, notice_date: form.date || null } });
      await router.invalidate();
      setSaved("Published. The winners now show on the public award page.");
    } catch (e) { setError(readError(e)); } finally { setBusy(""); }
  };
  const unpublish = async () => {
    if (!window.confirm("Take the winners off the public award page?")) return;
    try { await unpublishAward({ data: { id: n.id } }); await router.invalidate(); setSaved("Unpublished."); } catch (e) { setError(readError(e)); }
  };

  return (<>
    <Link to="/admin/awards" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />All awards</Link>
    <PageHead kicker={n.reference ?? "Award notice"} title={n.title} />
    <div className="mb-6 flex flex-wrap items-center gap-3 text-sm">
      {n.award ? <Badge tone="ok">Published {fmtDay(n.award.published_at)}</Badge> : <Badge tone="warn">Not published</Badge>}
      <Link to="/open-tenders/$id" params={{ id: n.id }} className="inline-flex items-center gap-1 text-primary underline"><ExternalLink className="size-4" />Public award page</Link>
      <a href={n.source_key} target="_blank" rel="noopener noreferrer" className="text-muted-foreground underline">Notice on CPBN</a>
    </div>

    <div className="grid items-start gap-8 lg:grid-cols-2">
      <section className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-4 text-sm">
        <h2 className="font-display text-xl">1 · What the AI read</h2>
        {!reading ? (<>
          <p className="text-muted-foreground">The winners and amounts are in a scanned award document on CPBN. The AI reads it (usually 10–60 seconds) and the app checks its reading.</p>
          <Button type="button" disabled={!!busy} onClick={() => read(false)}><Sparkles />{busy === "read" ? "Reading the award notice…" : "Read the award with AI"}</Button>
        </>) : !reading.found ? (
          <p className="text-muted-foreground">The AI couldn't find a winner in "{reading.document_name}". <a href={reading.pdf_url} target="_blank" rel="noopener noreferrer" className="text-primary underline">Open the document</a> and type the winners in step 2.</p>
        ) : (<>
          <ul className="divide-y divide-border rounded-md border border-border">{reading.winners.map((w) => (
            <li key={w.name} className="flex flex-wrap justify-between gap-2 p-2"><span>{w.name}{w.lines > 1 && <span className="text-xs text-muted-foreground"> · {w.lines} items</span>}</span><span className="font-mono">{w.amount_nad === null ? "unclear" : nad(w.amount_nad)}</span></li>))}</ul>
          {reading.total_nad !== null && <p>Total <span className="font-mono">N$ {money(reading.total_nad)}</span>{reading.includes_vat && " incl. VAT"}{reading.notice_date && ` · notice dated ${reading.notice_date}`}</p>}
          <AwardChecks reading={reading} />
          <p className="text-xs text-muted-foreground">Read by {reading.model} from <a href={reading.pdf_url} target="_blank" rel="noopener noreferrer" className="text-primary underline">{reading.document_name}</a>. Names can be misread: compare them with the document.</p>
        </>)}
        {reading && <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={!!busy} onClick={() => read(true)}><RefreshCw />{busy === "read" ? "Reading again…" : "Read again"}</Button>
          {reading.found && <Button type="button" variant="ghost" size="sm" onClick={() => setForm(formFrom(null, reading))}>Copy into step 2</Button>}
        </div>}
      </section>

      <section className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-4 text-sm">
        <h2 className="font-display text-xl">2 · Check and publish</h2>
        <p className="text-xs text-muted-foreground">Correct anything that doesn't match the official document. Company names exactly as printed.</p>
        <fieldset disabled={!!busy} className="min-w-0 space-y-2">
          {form.rows.map((r, i) => (
            <div key={i} className="grid items-center gap-2 sm:grid-cols-[1fr_10rem_auto]">
              <input className={input} aria-label={`Winner ${i + 1} name`} placeholder="Company name" maxLength={200} value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} />
              <input className={`${input} font-mono ${r.amount.trim() && amounts[i] === null ? "border-destructive" : ""}`} aria-label={`Winner ${i + 1} amount (N$)`} placeholder="N$ amount" inputMode="decimal" value={r.amount} onChange={(e) => setRow(i, { amount: e.target.value })} />
              <Button type="button" variant="ghost" size="icon" aria-label="Remove winner" disabled={form.rows.length === 1} onClick={() => setForm({ ...form, rows: form.rows.filter((_, j) => j !== i) })}><Trash2 /></Button>
            </div>))}
          <Button type="button" variant="outline" size="sm" onClick={() => setForm({ ...form, rows: [...form.rows, { name: "", amount: "" }] })}><Plus />Add winner</Button>
          <div className="grid gap-3 pt-2 sm:grid-cols-2">
            <label className="block">Total awarded (N$)<input className={`${input} mt-1 font-mono`} inputMode="decimal" value={form.total} onChange={(e) => setForm({ ...form, total: e.target.value })} placeholder={sum !== null ? money(sum) : ""} /></label>
            <label className="block">Notice dated<input className={`${input} mt-1`} type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.vat} onChange={(e) => setForm({ ...form, vat: e.target.checked })} />Amounts include VAT</label>
          {totalMismatch && <p className="text-xs text-warn-foreground">The winners' amounts add up to N$ {money(sum)}, not the total you entered.</p>}
        </fieldset>
        {error && <p role="alert" className="text-destructive">{error}</p>}
        {saved && <p role="status" className="text-ok">{saved}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={!!busy} onClick={publish}><Upload />{busy === "publish" ? "Publishing…" : n.award ? "Update published winners" : "Publish winners"}</Button>
          {n.award && <Button type="button" variant="outline" onClick={unpublish}>Unpublish</Button>}
        </div>
        {n.award && <div className="pt-2"><p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">What the public sees now</p><AwardWinners award={n.award} /></div>}
      </section>
    </div>

    <section className="mt-8 rounded-lg border border-border bg-card p-4 text-sm">
      <h2 className="font-display text-xl">3 · Track delivery (optional)</h2>
      {n.tracked_by ? (
        <p className="mt-2">Delivery is tracked as project <Link to="/admin/projects/$slug" params={{ slug: tenderSlug({ tender_id: n.tracked_by }) }} className="text-primary underline">{n.tracked_by}</Link>: post progress updates and photos there.</p>
      ) : (<>
        <p className="mt-2 text-muted-foreground">Turn this award into a project to show the public the money paid, the promised completion date and progress on site, with automatic warnings when it runs late.</p>
        <Link to="/admin/projects/new" search={{ from: n.id }} className="mt-3 inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 font-medium hover:bg-muted">Track delivery as a project</Link>
      </>)}
    </section>
  </>);
}
