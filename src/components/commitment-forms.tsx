import { useRouter } from "@tanstack/react-router";
import { useRef, useState, type ReactNode } from "react";
import { Camera, Save, Send, X } from "lucide-react";
import { RATINGS, type Commitment, type Rating } from "@/lib/data";
import { RATING_LABEL, parseQuarter, quarterLabel, quartersBetween } from "@/lib/commitments";
import { saveCommitment, submitQuarterlyReport } from "@/lib/commitments.functions";
import { MAX_PHOTOS, validatePhoto } from "@/lib/report-validation";
import { compressImage } from "@/lib/compress-image";
import { useLedger, useMe } from "@/lib/session";
import { readError } from "@/lib/errors";
import { Button } from "@/components/ui/button";

const input = "mt-1 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm";
const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="block min-w-0 text-sm">{label}{children}{hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}</label>
);

export function CommitmentForm({ commitment }: { commitment?: Commitment }) {
  const L = useLedger();
  const me = useMe();
  const router = useRouter();
  const votes = me?.role === "ministry_admin" ? L.votes.filter((v) => v.vote_id === me.vote_id) : L.votes;
  const [f, setF] = useState({
    vote_id: commitment?.vote_id ?? votes[0]?.vote_id ?? "", ndp_goal: commitment?.ndp_goal ?? "", title: commitment?.title ?? "",
    indicator: commitment?.indicator ?? "", unit: commitment?.unit ?? "", baseline: String(commitment?.baseline ?? 0), target: String(commitment?.target ?? ""),
    start_date: commitment?.start_date ?? "", due_date: commitment?.due_date ?? "", responsible_official: commitment?.responsible_official ?? "",
    tender_ids: commitment?.tender_ids ?? [],
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const projects = L.tenders.filter((t) => t.vote_id === f.vote_id);
  const toggleProject = (id: string) => setF({ ...f, tender_ids: f.tender_ids.includes(id) ? f.tender_ids.filter((x) => x !== id) : [...f.tender_ids, id] });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      const res = await saveCommitment({ data: { ...f, id: commitment?.id ?? null, baseline: Number(f.baseline), target: Number(f.target),
        tender_ids: f.tender_ids.filter((id) => projects.some((t) => t.tender_id === id)) } });
      await router.invalidate();
      if (!commitment) await router.navigate({ to: "/admin/commitments/$id", params: { id: res.id } });
    } catch (err) { setError(readError(err)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-lg border border-border bg-card p-5">
      <h2 className="font-display text-xl">{commitment ? "Commitment details" : "New commitment"}</h2>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Ministry"><select className={input} value={f.vote_id} disabled={me?.role === "ministry_admin"} onChange={set("vote_id")}>{votes.map((v) => <option key={v.vote_id} value={v.vote_id}>{v.vote_id} · {v.ministry}</option>)}</select></Field>
          <Field label="NDP6 goal or strategy" hint="Copy the wording from the plan"><input className={input} maxLength={200} value={f.ndp_goal} onChange={set("ndp_goal")} /></Field>
        </div>
        <Field label="What was promised"><input className={input} required maxLength={200} value={f.title} onChange={set("title")} placeholder="e.g. Equip 36 rural boreholes in Kunene" /></Field>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2"><Field label="What is counted"><input className={input} required maxLength={200} value={f.indicator} onChange={set("indicator")} placeholder="Boreholes equipped" /></Field></div>
          <Field label="Unit"><input className={input} maxLength={40} value={f.unit} onChange={set("unit")} placeholder="boreholes, km, %" /></Field>
          <Field label="Responsible official" hint="Job title, not a personal name"><input className={input} maxLength={200} value={f.responsible_official} onChange={set("responsible_official")} placeholder="Executive Director" /></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Starting value"><input className={input} type="number" step="any" required value={f.baseline} onChange={set("baseline")} /></Field>
          <Field label="Target" hint="Lower than start for reductions"><input className={input} type="number" step="any" required value={f.target} onChange={set("target")} /></Field>
          <Field label="Start date"><input className={input} type="date" required value={f.start_date} onChange={set("start_date")} /></Field>
          <Field label="Deadline"><input className={input} type="date" required value={f.due_date} onChange={set("due_date")} /></Field>
        </div>
        <fieldset className="min-w-0"><legend className="text-sm">Projects that deliver this</legend>
          {!projects.length ? <p className="mt-1 text-xs text-muted-foreground">This ministry has no projects yet.</p> :
            <div className="mt-1 grid gap-1 sm:grid-cols-2">{projects.map((t) => (
              <label key={t.tender_id} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={f.tender_ids.includes(t.tender_id)} onChange={() => toggleProject(t.tender_id)} />{t.title}</label>))}</div>}
        </fieldset>
      </fieldset>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button disabled={busy}><Save />{busy ? "Saving…" : commitment ? "Save changes" : "Create commitment"}</Button>
    </form>
  );
}

type Photo = { name: string; mime: "image/jpeg"; data: string };
const RATING_HELP: Record<Rating, string> = { green: "On schedule to meet the target", amber: "Behind schedule or facing problems that can still be fixed", red: "Will miss the target without major action" };

export function QuarterlyReportForm({ commitment: c }: { commitment: Commitment }) {
  const L = useLedger();
  const router = useRouter();
  const now = new Date();
  const due = new Date(`${c.due_date}T00:00:00Z`), start = new Date(`${c.start_date}T00:00:00Z`);
  const quarters = now < start ? [] : quartersBetween(start, now < due ? now : due).reverse().filter((q) => parseQuarter(q)!.start <= now);
  const existing = (q: string) => L.reports.find((r) => r.commitment_id === c.id && r.quarter === q);
  const [quarter, setQuarter] = useState(quarters.find((q) => !existing(q)) ?? quarters[0] ?? "");
  const prior = existing(quarter);
  const [rating, setRating] = useState<Rating>(prior?.rating ?? "green");
  const [actual, setActual] = useState(String(prior?.actual_value ?? ""));
  const [narrative, setNarrative] = useState(prior?.narrative ?? "");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  if (!quarters.length) return <p className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">Quarterly reports open once the commitment starts on {c.start_date}.</p>;

  const pickQuarter = (q: string) => {
    setQuarter(q); setSuccess(""); setError("");
    const r = existing(q);
    setRating(r?.rating ?? "green"); setActual(String(r?.actual_value ?? "")); setNarrative(r?.narrative ?? "");
  };
  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    setError(""); setProcessing(true);
    try {
      for (const file of Array.from(files).slice(0, MAX_PHOTOS - photos.length)) {
        const issue = validatePhoto(file);
        if (issue) { setError(issue); continue; }
        const p = await compressImage(file);
        setPhotos((x) => [...x, { name: file.name, ...p }]);
      }
    } catch (e) { setError(readError(e)); } finally { setProcessing(false); if (fileInput.current) fileInput.current.value = ""; }
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setSuccess(""); setBusy(true);
    try {
      const res = await submitQuarterlyReport({ data: { commitment_id: c.id, quarter, rating, actual_value: Number(actual), narrative, photos: photos.map(({ mime, data }) => ({ mime, data })) } });
      setSuccess(res.edited ? "Report updated. The change is shown publicly as edited." : "Quarterly report filed.");
      setPhotos([]);
      await router.invalidate();
    } catch (err) { setError(readError(err)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-lg border border-border bg-card p-5">
      <h2 className="font-display text-xl">Quarterly progress report</h2>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <Field label="Quarter"><select className={input} value={quarter} onChange={(e) => pickQuarter(e.target.value)}>{quarters.map((q) => <option key={q} value={q}>{quarterLabel(q)}{existing(q) ? " · filed" : ""}</option>)}</select></Field>
        {prior && <p className="text-xs text-warn-foreground">A report for this quarter exists. Saving changes will mark it as edited on the public page.</p>}
        <fieldset><legend className="text-sm">Rating</legend>
          <div className="mt-1 grid gap-2 sm:grid-cols-3">{RATINGS.map((r) => (
            <label key={r} className={`flex cursor-pointer items-start gap-2 rounded-md border p-2 text-sm ${rating === r ? "border-primary" : "border-border"}`}>
              <input type="radio" name="rating" className="mt-1" checked={rating === r} onChange={() => setRating(r)} />
              <span><span className="font-medium">{RATING_LABEL[r]}</span><span className="block text-xs text-muted-foreground">{RATING_HELP[r]}</span></span>
            </label>))}</div>
        </fieldset>
        <Field label={`${c.indicator} so far (${c.unit || "value"})`} hint={`Target ${c.target} · started at ${c.baseline}`}><input className={input} type="number" step="any" required value={actual} onChange={(e) => setActual(e.target.value)} /></Field>
        <Field label="What happened this quarter"><textarea className={input} rows={4} required maxLength={2000} value={narrative} onChange={(e) => setNarrative(e.target.value)} /></Field>
        <input ref={fileInput} type="file" multiple className="hidden" accept="image/jpeg,image/png,image/webp" aria-label="Evidence photos" onChange={(e) => addFiles(e.target.files)} />
        <div className="flex flex-wrap items-center gap-2"><Button type="button" variant="outline" disabled={processing || photos.length >= MAX_PHOTOS} onClick={() => fileInput.current?.click()}><Camera />{processing ? "Preparing…" : "Add evidence photos"}</Button>
          <span className="text-xs text-muted-foreground">Up to {MAX_PHOTOS}; added to any already filed.</span></div>
        {photos.length > 0 && <div className="grid grid-cols-4 gap-2">{photos.map((p, i) => (
          <div key={i} className="relative"><img src={`data:${p.mime};base64,${p.data}`} alt={p.name} className="aspect-square w-full rounded-md object-cover" />
            <button type="button" aria-label={`Remove ${p.name}`} className="absolute right-1 top-1 rounded-full bg-card p-0.5" onClick={() => setPhotos((x) => x.filter((_, j) => j !== i))}><X className="size-3" /></button></div>))}</div>}
      </fieldset>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {success && <p role="status" className="text-sm text-ok">{success}</p>}
      <Button disabled={busy || processing}><Send />{busy ? "Filing…" : prior ? "Update report" : "File report"}</Button>
    </form>
  );
}
