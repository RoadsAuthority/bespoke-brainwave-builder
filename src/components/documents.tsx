import { Link, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, FileText, Plus, Save, Sparkles, Trash2, Upload, X } from "lucide-react";
import { ministryName, type Ledger } from "@/lib/data";
import { DOC_KINDS, DOC_KIND_LABEL, MAX_DOC_CHARS, MAX_DOC_PAGES, MAX_KEY_POINTS, publishProblems, type CheckedPoint, type DocKind, type DocumentRow } from "@/lib/documents";
import { createDocument, deleteDocument, generateSummary, saveDocument, setPublished } from "@/lib/documents.functions";
import { useLedger, useMe } from "@/lib/session";
import { readError } from "@/lib/errors";
import { Badge } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";

const input = "mt-1 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm";
const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="block min-w-0 text-sm">{label}{children}{hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}</label>
);
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-NA", { day: "numeric", month: "short", year: "numeric" }) : "");

// ---------- public ----------

export function DocumentCard({ L, doc }: { L: Ledger; doc: DocumentRow }) {
  return (
    <article className="rounded-lg border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{DOC_KIND_LABEL[doc.kind]} · {ministryName(L, doc.vote_id)}{doc.published_at && ` · ${fmtDate(doc.published_at)}`}</p>
      <Link to="/documents/$id" params={{ id: doc.id }} className="mt-1 block font-medium hover:underline">{doc.headline || doc.title}</Link>
      {doc.headline && <p className="mt-1 text-xs text-muted-foreground">{doc.title}</p>}
    </article>
  );
}

/** How the summary was made, in words the public can trust or question. */
export function Provenance({ doc }: { doc: DocumentRow }) {
  const checker = doc.reviewer_role === "superadmin" ? "OpenGov Namibia staff" : "ministry staff";
  const made = doc.ai_model ? "Summary drafted by AI from the original document" : "Summary written by staff from the original document";
  return (
    <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
      {made}{doc.status === "published" ? `, checked by ${checker} on ${fmtDate(doc.published_at)}.` : ". Not yet checked or published."}{" "}
      Every key point quotes the document and was matched to its text automatically. Page numbers are the PDF file's pages. If the summary and the original disagree, the original is correct.
      {doc.ai_model && doc.focus_from !== null && doc.focus_to !== null && (doc.focus_from > 1 || doc.focus_to < doc.page_count) && ` The AI read pages ${doc.focus_from}–${doc.focus_to} of ${doc.page_count}.`}
    </p>
  );
}

export function DocumentSummary({ doc }: { doc: DocumentRow }) {
  return (
    <div className="space-y-6">
      <Provenance doc={doc} />
      {doc.summary ? <div className="space-y-3 text-base leading-relaxed">{doc.summary.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
        : <p className="text-sm text-muted-foreground">No summary yet.</p>}
      {doc.key_points.length > 0 && <section>
        <h2 className="mb-3 font-display text-xl">Key points, with the document's own words</h2>
        <ol className="space-y-3">{doc.key_points.map((p, i) => (
          <li key={i} className="rounded-lg border border-border bg-card p-4">
            <p className="font-medium">{p.text}</p>
            <blockquote className="mt-2 border-l-2 border-primary pl-3 text-sm text-muted-foreground">“{p.quote}” <span className="whitespace-nowrap font-mono text-xs">page {p.page}</span></blockquote>
          </li>))}</ol>
      </section>}
      {doc.youth_and_jobs && <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="font-display text-xl">Jobs and young people</h2>
        <p className="mt-2 text-sm">{doc.youth_and_jobs}</p>
      </section>}
      {doc.source_url
        ? <a href={doc.source_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-sm text-primary underline"><ExternalLink className="size-4" />Read the original document</a>
        : <p className="text-xs text-muted-foreground">Original file: {doc.file_name || "not linked"}.</p>}
    </div>
  );
}

// ---------- staff: add a document ----------

export function DocumentUploadForm() {
  const L = useLedger();
  const me = useMe();
  const router = useRouter();
  const votes = me?.role === "ministry_admin" ? L.votes.filter((v) => v.vote_id === me.vote_id) : L.votes;
  const [voteId, setVoteId] = useState(votes[0]?.vote_id ?? "");
  const [commitmentId, setCommitmentId] = useState("");
  const [kind, setKind] = useState<DocKind>("quarterly_report");
  const [title, setTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [file, setFile] = useState<{ name: string; pages: string[] } | null>(null);
  const [pasted, setPasted] = useState("");
  const [reading, setReading] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const commitments = L.commitments.filter((c) => c.vote_id === voteId);

  const pickFile = async (f: File | undefined) => {
    if (!f) return;
    setError(""); setFile(null); setReading("Opening…");
    try {
      if (import.meta.env.SSR) return; // browser-only; keeps pdf.js out of the server bundle
      const { pdfPages } = await import("@/lib/pdf-text");
      const pages = await pdfPages(f, (done, total) => setReading(`Reading page ${done} of ${total}…`));
      const chars = pages.reduce((s, p) => s + p.length, 0);
      if (chars < 200) throw new Error("Hardly any text was found. This looks like a scanned PDF: use a version with selectable text, or paste the text below.");
      if (chars > MAX_DOC_CHARS) throw new Error(`This PDF has ${(chars / 1e6).toFixed(1)} million characters; the limit is ${MAX_DOC_CHARS / 1e6} million. Split it into parts.`);
      if (pages.length > MAX_DOC_PAGES) throw new Error(`This PDF has ${pages.length} pages; the limit is ${MAX_DOC_PAGES}. Split it into parts.`);
      setFile({ name: f.name, pages });
      if (!title) setTitle(f.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").slice(0, 200));
      if (/budget|estimates|appropriation/i.test(f.name)) setKind("budget");
      else if (/audit/i.test(f.name)) setKind("audit");
    } catch (e) { setError(readError(e)); } finally { setReading(""); if (fileInput.current) fileInput.current.value = ""; }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    const pages = file?.pages ?? (pasted.trim() ? [pasted.trim()] : []);
    if (!pages.length) { setError("Choose a PDF or paste the document's text."); return; }
    setBusy(true);
    try {
      const res = await createDocument({ data: { vote_id: voteId, commitment_id: commitmentId || null, kind, title, source_url: sourceUrl, file_name: file?.name ?? "", pages } });
      await router.navigate({ to: "/admin/documents/$id", params: { id: res.id } });
    } catch (err) { setError(readError(err)); } finally { setBusy(false); }
  };

  const chars = file?.pages.reduce((s, p) => s + p.length, 0) ?? 0;
  return (
    <form onSubmit={submit} className="space-y-4 rounded-lg border border-border bg-card p-5">
      <h2 className="font-display text-xl">Add a document</h2>
      <p className="text-sm text-muted-foreground">Only add documents that are already public: the free AI service may keep what it is sent.</p>
      <fieldset disabled={busy || !!reading} className="min-w-0 space-y-3">
        <input ref={fileInput} type="file" accept="application/pdf,.pdf" className="hidden" aria-label="PDF document" onChange={(e) => pickFile(e.target.files?.[0])} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}><Upload />{reading || (file ? "Choose another PDF" : "Choose a PDF")}</Button>
          {file && <span className="inline-flex items-center gap-1 text-sm"><FileText className="size-4" />{file.name}: {file.pages.length} pages, {chars.toLocaleString("en-NA")} characters
            <button type="button" aria-label="Remove file" className="rounded p-0.5 hover:bg-muted" onClick={() => setFile(null)}><X className="size-3" /></button></span>}
        </div>
        {!file && <Field label="…or paste the text" hint="For web pages or documents that aren't PDFs."><textarea className={input} rows={4} value={pasted} onChange={(e) => setPasted(e.target.value)} /></Field>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Title"><input className={input} required minLength={3} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. MAFWLR Q2 2026/27 progress report" /></Field>
          <Field label="Type"><select className={input} value={kind} onChange={(e) => setKind(e.target.value as DocKind)}>{DOC_KINDS.map((k) => <option key={k} value={k}>{DOC_KIND_LABEL[k]}</option>)}</select></Field>
          <Field label="Ministry"><select className={input} value={voteId} disabled={me?.role === "ministry_admin"} onChange={(e) => { setVoteId(e.target.value); setCommitmentId(""); }}>{votes.map((v) => <option key={v.vote_id} value={v.vote_id}>{v.vote_id} · {v.ministry}</option>)}</select></Field>
          <Field label="Reports on commitment (optional)" hint="The AI will look for the latest figure for it."><select className={input} value={commitmentId} onChange={(e) => setCommitmentId(e.target.value)}>
            <option value="">None</option>{commitments.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>
        </div>
        <Field label="Link to the original (recommended)" hint="Where the public can read the full document."><input className={input} type="url" maxLength={500} value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://" /></Field>
      </fieldset>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button disabled={busy || !!reading}><Save />{busy ? "Saving…" : "Save document"}</Button>
    </form>
  );
}

// ---------- staff: review, edit and publish ----------

type Draft = { text: string; quote: string; page: number };

function PointStatus({ p }: { p: CheckedPoint | undefined }) {
  if (!p) return <span className="text-xs text-muted-foreground">Checked when you save.</span>;
  if (p.verified) return <span className="inline-flex items-center gap-1 text-xs text-ok"><CheckCircle2 className="size-3.5" />Quote found on page {p.found_page}</span>;
  return (
    <span className="inline-flex items-start gap-1 text-xs text-destructive"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
      {p.found_page === null ? "This quote is not in the document. Copy the exact words, or remove the point." : `These figures aren't in the quote: ${p.missing_figures.join(", ")}.`}
    </span>
  );
}

export function DocumentEditor({ doc, aiReady }: { doc: DocumentRow; aiReady: boolean }) {
  const L = useLedger();
  const router = useRouter();
  const [f, setF] = useState({ title: doc.title, source_url: doc.source_url ?? "", headline: doc.headline, summary: doc.summary, youth_and_jobs: doc.youth_and_jobs });
  const [points, setPoints] = useState<Draft[]>(doc.key_points.map(({ text, quote, page }) => ({ text, quote, page })));
  const [checked, setChecked] = useState<(CheckedPoint | undefined)[]>(doc.key_points);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<"" | "ai" | "save" | "publish" | "delete">("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const commitment = L.commitments.find((c) => c.id === doc.commitment_id);
  const [range, setRange] = useState({ from: String(doc.focus_from ?? 1), to: String(doc.focus_to ?? doc.page_count) });
  // Warn before closing the tab with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const reset = (d: DocumentRow) => {
    setF({ title: d.title, source_url: d.source_url ?? "", headline: d.headline, summary: d.summary, youth_and_jobs: d.youth_and_jobs });
    setPoints(d.key_points.map(({ text, quote, page }) => ({ text, quote, page })));
    setChecked(d.key_points); setDirty(false);
  };
  const edit = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setF({ ...f, [k]: e.target.value }); setDirty(true); };
  const editPoint = (i: number, patch: Partial<Draft>) => {
    setPoints((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));
    setChecked((cs) => cs.map((c, j) => (j === i ? undefined : c)));
    setDirty(true);
  };
  const run = async (kind: typeof busy, fn: () => Promise<void>) => {
    setBusy(kind); setError(""); setNotice("");
    try { await fn(); } catch (e) { setError(readError(e)); } finally { setBusy(""); }
  };
  const fresh = async () => {
    await router.invalidate();
    const m = router.state.matches.find((x) => x.routeId === "/admin/documents/$id");
    const next = (m?.loaderData as { doc: DocumentRow | null } | undefined)?.doc;
    if (next) reset(next);
  };

  const draftWithAI = () => run("ai", async () => {
    if ((f.summary || points.length) && !window.confirm("Replace the current summary and key points with a new AI draft?")) return;
    const from = Number(range.from) || 1, to = Number(range.to) || doc.page_count;
    if (to < from) throw new Error("The last page must come after the first page.");
    const r = await generateSummary({ data: { id: doc.id, from, to } });
    await fresh();
    setNotice(`AI draft ready: ${r.verified} of ${r.total} key points matched the document.${r.from > 1 || r.to < r.pageCount ? ` The AI read pages ${r.from}–${r.to} of ${r.pageCount}.` : ""}${r.to < to ? ` That's as much as it can read at once: draft again from page ${r.to + 1} for the rest.` : ""}${r.problems.length ? ` To fix: ${r.problems.join(" ")}` : ""} Read it against the original before publishing.`);
  });
  const save = () => run("save", async () => {
    if (doc.status === "published" && !window.confirm("Saving takes this document off the public site until you publish it again. Continue?")) return;
    const r = await saveDocument({ data: { id: doc.id, ...f, key_points: points } });
    await fresh();
    setNotice(r.problems.length ? `Saved as a draft. Before publishing: ${r.problems.join(" ")}` : "Saved as a draft. It's ready to publish.");
  });
  const publish = (on: boolean) => run("publish", async () => {
    await setPublished({ data: { id: doc.id, publish: on } });
    await fresh();
    setNotice(on ? "Published. It's now on the public Documents page." : "Unpublished. The public can no longer see it.");
  });
  const remove = () => run("delete", async () => {
    if (!window.confirm(`Delete "${doc.title}"? This cannot be undone.`)) return;
    await deleteDocument({ data: { id: doc.id } });
    await router.invalidate();
    await router.navigate({ to: "/admin/documents" });
  });

  const problems = publishProblems({ headline: f.headline, summary: f.summary, youth_and_jobs: f.youth_and_jobs, key_points: checked.map((c) => c ?? { verified: false } as CheckedPoint) });
  const unsaved = dirty ? ["Save your changes first."] : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={doc.status === "published" ? "ok" : "warn"}>{doc.status === "published" ? `Published ${fmtDate(doc.published_at)}` : "Draft: not public"}</Badge>
        <span className="text-xs text-muted-foreground">{DOC_KIND_LABEL[doc.kind]} · {doc.page_count} page{doc.page_count === 1 ? "" : "s"}{doc.file_name && ` · ${doc.file_name}`}{doc.ai_model && ` · AI draft by ${doc.ai_model}`}</span>
        {doc.status === "published" && <Link to="/documents/$id" params={{ id: doc.id }} className="ml-auto inline-flex items-center gap-1 text-sm text-primary underline"><ExternalLink className="size-4" />Public page</Link>}
      </div>
      <div className="sticky top-2 z-10 empty:hidden">
        {error && <p role="alert" className="rounded-md border border-destructive/50 bg-card p-3 text-sm text-destructive shadow">{error}</p>}
        {notice && <p role="status" className="rounded-md border border-ok/50 bg-card p-3 text-sm shadow">{notice}</p>}
      </div>

      <section className="rounded-lg border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="font-display text-xl">1. Draft the summary</h2>
            <p className="text-sm text-muted-foreground">{aiReady ? "Let the AI write a first draft, or write it yourself below." : "AI drafting isn't set up on this site: write the summary yourself below."}</p></div>
          {aiReady && <Button type="button" onClick={draftWithAI} disabled={!!busy}><Sparkles />{busy === "ai" ? "Reading the document… (can take 1–3 minutes)" : doc.ai_model || doc.summary ? "Redraft with AI" : "Draft with AI"}</Button>}
        </div>
        {aiReady && doc.page_count > 1 && <div className="mt-4 space-y-2">
          <p className="text-sm">
            {doc.focus_from !== null && !doc.ai_model
              ? <>Found <span className="font-medium">{ministryName(L, doc.vote_id)}</span> mainly on pages <span className="font-mono">{doc.focus_from}–{doc.focus_to}</span> of {doc.page_count}. Check the range before drafting.</>
              : <>Pages for the AI to read ({doc.page_count} in total):</>}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm">From page<input className={`${input} w-28`} type="number" min={1} max={doc.page_count} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></label>
            <label className="text-sm">to page<input className={`${input} w-28`} type="number" min={1} max={doc.page_count} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></label>
          </div>
          <p className="text-xs text-muted-foreground">The free AI reads about 100 pages of dense text at a time; it stops early if the range is longer. Quotes are still checked against all {doc.page_count} pages.</p>
        </div>}
      </section>

      <section className="space-y-3 rounded-lg border border-border bg-card p-5">
        <h2 className="font-display text-xl">2. Check it against the original</h2>
        <p className="text-sm text-muted-foreground">AI makes mistakes. Read every point next to the document. Each key point must quote the document word for word; figures in a point must appear in its quote.</p>
        <fieldset disabled={!!busy} className="min-w-0 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Title"><input className={input} maxLength={200} value={f.title} onChange={edit("title")} /></Field>
            <Field label="Link to the original"><input className={input} type="url" maxLength={500} value={f.source_url} onChange={edit("source_url")} placeholder="https://" /></Field>
          </div>
          <Field label="Headline" hint="One line: what does this document show?"><input className={input} maxLength={200} value={f.headline} onChange={edit("headline")} /></Field>
          <Field label="Summary" hint="Plain English. Leave a blank line between paragraphs."><textarea className={input} rows={7} maxLength={4000} value={f.summary} onChange={edit("summary")} /></Field>
          <fieldset className="min-w-0 space-y-3"><legend className="text-sm">Key points</legend>
            {points.map((p, i) => (
              <div key={i} className="space-y-2 rounded-md border border-border p-3">
                <div className="flex items-start gap-2">
                  <textarea aria-label={`Key point ${i + 1}`} className={input} rows={2} maxLength={600} value={p.text} onChange={(e) => editPoint(i, { text: e.target.value })} />
                  <button type="button" aria-label={`Remove key point ${i + 1}`} className="mt-1 rounded p-1.5 hover:bg-muted" onClick={() => { setPoints((ps) => ps.filter((_, j) => j !== i)); setChecked((cs) => cs.filter((_, j) => j !== i)); setDirty(true); }}><Trash2 className="size-4" /></button>
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_6rem]">
                  <Field label="Exact quote from the document"><textarea className={input} rows={2} maxLength={600} value={p.quote} onChange={(e) => editPoint(i, { quote: e.target.value })} /></Field>
                  <Field label="Page"><input className={input} type="number" min={1} max={doc.page_count} value={p.page} onChange={(e) => editPoint(i, { page: Math.max(1, Number(e.target.value) || 1) })} /></Field>
                </div>
                <PointStatus p={checked[i]} />
              </div>))}
            {points.length < MAX_KEY_POINTS && <Button type="button" variant="outline" size="sm" onClick={() => { setPoints((ps) => [...ps, { text: "", quote: "", page: 1 }]); setChecked((cs) => [...cs, undefined]); setDirty(true); }}><Plus />Add a key point</Button>}
          </fieldset>
          <Field label="Jobs and young people"><textarea className={input} rows={2} maxLength={2000} value={f.youth_and_jobs} onChange={edit("youth_and_jobs")} /></Field>
        </fieldset>
      </section>

      {doc.suggestion && commitment && <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="font-display text-xl">Figure for “{commitment.title}”</h2>
        <p className="mt-2 text-sm">The document puts <span className="font-medium">{commitment.indicator}</span> at <span className="font-mono font-semibold">{doc.suggestion.value.toLocaleString("en-NA")} {commitment.unit}</span>.</p>
        <blockquote className="mt-2 border-l-2 border-primary pl-3 text-sm text-muted-foreground">“{doc.suggestion.quote}” <span className="font-mono text-xs">page {doc.suggestion.page}</span></blockquote>
        <p className={`mt-2 text-xs ${doc.suggestion.verified ? "text-ok" : "text-destructive"}`}>{doc.suggestion.verified ? "Quote and figure found in the document." : "Couldn't match this to the document: check it yourself."}</p>
        <Link to="/admin/commitments/$id" params={{ id: commitment.id }} className="mt-3 inline-block text-sm text-primary underline">File the quarterly report with this figure →</Link>
      </section>}

      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="font-display text-xl">3. Publish</h2>
        {doc.status === "published"
          ? <><p className="mt-1 text-sm text-muted-foreground">This summary is public. Any edit you save takes it back to draft until you publish again.</p>
              <Button type="button" variant="outline" className="mt-3" onClick={() => publish(false)} disabled={!!busy}>Unpublish</Button></>
          : <>{[...unsaved, ...problems].length > 0
              ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">{[...unsaved, ...problems].map((p) => <li key={p}>{p}</li>)}</ul>
              : <p className="mt-1 text-sm text-muted-foreground">By publishing you confirm you've checked this summary against the original document.</p>}
            <Button type="button" className="mt-3" onClick={() => publish(true)} disabled={!!busy || [...unsaved, ...problems].length > 0}><CheckCircle2 />{busy === "publish" ? "Publishing…" : "I've checked it: publish"}</Button></>}
      </section>

      <section className="rounded-lg border border-destructive/40 p-4">
        <h2 className="font-medium text-destructive">Danger zone</h2>
        <Button type="button" variant="outline" className="mt-3" onClick={remove} disabled={!!busy}><Trash2 />Delete document</Button>
      </section>

      {/* Always-visible save bar: the form is long, so saving must never be hidden at the bottom. */}
      <div className="sticky bottom-0 z-20 -mx-1 flex flex-wrap items-center gap-3 rounded-t-lg border border-border bg-card/95 px-4 py-3 shadow-lg backdrop-blur">
        <span className={`text-sm ${dirty ? "font-medium text-warn-foreground" : "text-muted-foreground"}`}>
          {busy === "save" ? "Saving…" : dirty ? "You have unsaved changes" : doc.status === "published" ? "Saved and published" : "All changes saved as a draft"}
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button type="button" variant={dirty ? "default" : "outline"} onClick={save} disabled={!!busy}><Save />{busy === "save" ? "Saving…" : "Save draft"}</Button>
          {doc.status !== "published" && <Button type="button" variant="outline" onClick={() => publish(true)} disabled={!!busy || [...unsaved, ...problems].length > 0}
            title={[...unsaved, ...problems].join(" ") || "Publish to the public Documents page"}><CheckCircle2 />Publish</Button>}
        </div>
      </div>
    </div>
  );
}
