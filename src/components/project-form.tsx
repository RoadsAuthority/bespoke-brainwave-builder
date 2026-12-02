import { useRouter } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { REGIONS, SKILLS, STATUSES, jobsFor, tenderSlug, type Opening, type Subcontract, type Tender } from "@/lib/data";
import { saveProject, type ProjectInput } from "@/lib/admin.functions";
import { useLedger, useMe } from "@/lib/session";
import { readError } from "@/lib/errors";
import { Button } from "@/components/ui/button";

const input = "mt-1 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm";
const NEW = "__new__";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block min-w-0 text-sm">{label}{children}{hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}</label>;
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return <fieldset className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-5"><legend className="px-1 font-display text-lg">{title}</legend>{children}</fieldset>;
}

type Form = Omit<ProjectInput, "budgeted_nad" | "awarded_nad" | "paid_to_date_nad" | "physical_progress_pct" | "local_jobs_promised" | "workers_counted" | "local_counted" | "youth_counted"> &
  Record<"budgeted_nad" | "awarded_nad" | "paid_to_date_nad" | "physical_progress_pct" | "local_jobs_promised" | "workers_counted" | "local_counted" | "youth_counted", string>;

/** Starting values for a new project, e.g. from a CPBN award notice. */
export type ProjectPrefill = { tender_id: string; title: string; method: string; procuring_entity: string; region?: string | undefined; source_url: string;
  /** The winner as named on the award notice: matched to a known company, or offered as a new one */
  contractor_name?: string | undefined; awarded_nad?: number | undefined };

export function ProjectForm({ project, prefill }: { project?: Tender; prefill?: ProjectPrefill }) {
  const L = useLedger();
  const me = useMe();
  const router = useRouter();
  const jobs = project ? jobsFor(L, project.tender_id) : undefined;
  const myVotes = me?.role === "ministry_admin" ? L.votes.filter((v) => v.vote_id === me.vote_id) : L.votes;
  const start = project ?? prefill;
  const known = prefill?.contractor_name ? L.contractors.find((c) => c.company_name.trim().toLowerCase() === prefill.contractor_name!.trim().toLowerCase()) : undefined;
  const [f, setF] = useState<Form>(() => ({
    original_tender_id: project?.tender_id ?? null,
    tender_id: start?.tender_id ?? "", vote_id: project?.vote_id ?? myVotes[0]?.vote_id ?? "", title: start?.title ?? "",
    region: (start?.region as Form["region"] | undefined) ?? "Khomas", procuring_entity: start?.procuring_entity ?? "", method: start?.method || "Open National Bidding",
    starts_on: project?.starts_on ?? "", due_on: project?.due_on ?? "", source_url: start?.source_url ?? "",
    contractor_id: project?.contractor_id ?? known?.contractor_id ?? (prefill?.contractor_name ? NEW : ""), new_contractor: known ? "" : prefill?.contractor_name ?? "",
    budgeted_nad: String(project?.budgeted_nad ?? ""), awarded_nad: String(project?.awarded_nad ?? prefill?.awarded_nad ?? ""), paid_to_date_nad: String(project?.paid_to_date_nad ?? 0),
    physical_progress_pct: String(project?.physical_progress_pct ?? 0), status: project?.status ?? "Active",
    local_jobs_promised: String(jobs?.local_jobs_promised ?? 0), workers_counted: String(jobs?.workers_counted ?? 0),
    local_counted: String(jobs?.local_counted ?? 0), youth_counted: String(jobs?.youth_counted ?? 0), counted_on: jobs?.counted_on ?? "",
    openings: jobs?.openings ?? [], subcontracts: jobs?.subcontracts ?? [],
  }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const num = (k: keyof Form, label: string, hint?: string) => (
    <Field label={label} {...(hint ? { hint } : {})}><input className={input} type="number" min={0} step={1} required value={f[k] as string} onChange={(e) => set(k, e.target.value as never)} /></Field>);
  const setOpening = (i: number, patch: Partial<Opening>) => set("openings", f.openings.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  const setSub = (i: number, patch: Partial<Subcontract>) => set("subcontracts", f.subcontracts.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      const n = (s: string) => Math.round(Number(s || 0));
      const contractorIsNew = f.contractor_id === NEW;
      const res = await saveProject({ data: { ...f,
        contractor_id: contractorIsNew ? "" : f.contractor_id, new_contractor: contractorIsNew ? f.new_contractor : "",
        budgeted_nad: n(f.budgeted_nad), awarded_nad: n(f.awarded_nad), paid_to_date_nad: n(f.paid_to_date_nad), physical_progress_pct: n(f.physical_progress_pct),
        local_jobs_promised: n(f.local_jobs_promised), workers_counted: n(f.workers_counted), local_counted: n(f.local_counted), youth_counted: n(f.youth_counted) } });
      await router.invalidate();
      await router.navigate({ to: "/admin/projects/$slug", params: { slug: tenderSlug(res) }, search: { saved: true } });
    } catch (err) { setError(readError(err)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <fieldset disabled={busy} className="min-w-0 space-y-6">
        <Section title="Project">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tender / project number" hint="As on the award notice, e.g. W/ONB/MAFWLR-09/2025"><input className={input} required maxLength={60} value={f.tender_id} onChange={(e) => set("tender_id", e.target.value)} /></Field>
            <Field label="Ministry (budget vote)"><select className={input} value={f.vote_id} disabled={me?.role === "ministry_admin"} onChange={(e) => set("vote_id", e.target.value)}>{myVotes.map((v) => <option key={v.vote_id} value={v.vote_id}>{v.vote_id} · {v.ministry}</option>)}</select></Field>
          </div>
          <Field label="Title"><input className={input} required maxLength={200} value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Drilling & equipping of 36 boreholes" /></Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Region"><select className={input} value={f.region} onChange={(e) => set("region", e.target.value as Form["region"])}>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
            <Field label="Procurement method"><input className={input} maxLength={120} value={f.method} onChange={(e) => set("method", e.target.value)} /></Field>
            <Field label="Procuring entity"><input className={input} maxLength={120} value={f.procuring_entity} onChange={(e) => set("procuring_entity", e.target.value)} placeholder="e.g. Central Procurement Board of Namibia" /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Contractor"><select className={input} value={f.contractor_id} onChange={(e) => set("contractor_id", e.target.value)}>
              <option value="">Not yet appointed</option>{L.contractors.map((c) => <option key={c.contractor_id} value={c.contractor_id}>{c.company_name}</option>)}<option value={NEW}>+ New company…</option></select></Field>
            {f.contractor_id === NEW && <Field label="New company name" hint="Exactly as on the Notice of Award"><input className={input} required maxLength={200} value={f.new_contractor} onChange={(e) => set("new_contractor", e.target.value)} /></Field>}
          </div>
        </Section>

        <Section title="Contract period">
          <p className="text-xs text-muted-foreground">From the signed contract or award letter. With these dates the public can see whether the contractor is on time, and late work is flagged automatically.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Work starts (site handover)"><input className={input} type="date" value={f.starts_on} onChange={(e) => set("starts_on", e.target.value)} /></Field>
            <Field label="Promised completion date"><input className={input} type="date" min={f.starts_on || undefined} value={f.due_on} onChange={(e) => set("due_on", e.target.value)} /></Field>
          </div>
          <Field label="Official award notice link" hint="The CPBN (or ministry) page where the award was published"><input className={input} type="url" maxLength={500} value={f.source_url} onChange={(e) => set("source_url", e.target.value)} placeholder="https://www.cpbn.com.na/index/bid/…" /></Field>
        </Section>

        <Section title="Money and progress">
          <div className="grid gap-3 sm:grid-cols-3">{num("budgeted_nad", "Estimated cost (N$)")}{num("awarded_nad", "Contract value awarded (N$)", "0 if not yet awarded")}{num("paid_to_date_nad", "Paid to date (N$)")}</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Work completed (%)"><input className={input} type="number" min={0} max={100} required value={f.physical_progress_pct} onChange={(e) => set("physical_progress_pct", e.target.value)} /></Field>
            <Field label="Status"><select className={input} value={f.status} onChange={(e) => set("status", e.target.value as Form["status"])}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
          </div>
        </Section>

        <Section title="Local jobs">
          <div className="grid gap-3 sm:grid-cols-3">{num("local_jobs_promised", "Local jobs promised in the bid")}{num("workers_counted", "Workers on site (latest count)")}<Field label="Counted on"><input className={input} type="date" value={f.counted_on} onChange={(e) => set("counted_on", e.target.value)} /></Field></div>
          <div className="grid gap-3 sm:grid-cols-2">{num("local_counted", "…of whom local")}{num("youth_counted", "…of whom youth (18–35)")}</div>
        </Section>

        <Section title="Job openings">
          {f.openings.map((o, i) => (
            <div key={i} className="grid items-end gap-2 rounded-md border border-border p-3 sm:grid-cols-[2fr_1.3fr_0.7fr_auto]">
              <Field label="Role"><input className={input} required maxLength={100} value={o.role} onChange={(e) => setOpening(i, { role: e.target.value })} /></Field>
              <Field label="Skill"><select className={input} value={o.skill} onChange={(e) => setOpening(i, { skill: e.target.value as Opening["skill"] })}>{SKILLS.map((s) => <option key={s}>{s}</option>)}</select></Field>
              <Field label="Posts"><input className={input} type="number" min={1} required value={o.count} onChange={(e) => setOpening(i, { count: Math.max(1, Number(e.target.value)) })} /></Field>
              <Button type="button" variant="ghost" size="icon" aria-label="Remove opening" onClick={() => set("openings", f.openings.filter((_, j) => j !== i))}><Trash2 /></Button>
              <div className="sm:col-span-4"><Field label="What applicants need"><input className={input} maxLength={300} value={o.requirement} onChange={(e) => setOpening(i, { requirement: e.target.value })} /></Field></div>
            </div>))}
          <Button type="button" variant="outline" size="sm" onClick={() => set("openings", [...f.openings, { id: crypto.randomUUID(), role: "", skill: "General labour", count: 1, requirement: "" }])}><Plus />Add job opening</Button>
        </Section>

        <Section title="Subcontracts for small businesses">
          {f.subcontracts.map((s, i) => (
            <div key={i} className="grid items-end gap-2 rounded-md border border-border p-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
              <Field label="Work package"><input className={input} required maxLength={150} value={s.package} onChange={(e) => setSub(i, { package: e.target.value })} /></Field>
              <Field label="Value (N$)"><input className={input} type="number" min={0} required value={s.value_nad} onChange={(e) => setSub(i, { value_nad: Math.max(0, Math.round(Number(e.target.value))) })} /></Field>
              <Field label="Bids close"><input className={input} type="date" required value={s.closes} onChange={(e) => setSub(i, { closes: e.target.value })} /></Field>
              <Button type="button" variant="ghost" size="icon" aria-label="Remove subcontract" onClick={() => set("subcontracts", f.subcontracts.filter((_, j) => j !== i))}><Trash2 /></Button>
              <label className="flex items-center gap-2 text-sm sm:col-span-4"><input type="checkbox" checked={s.youth_reserved} onChange={(e) => setSub(i, { youth_reserved: e.target.checked })} />Reserved for youth-owned SMEs</label>
            </div>))}
          <Button type="button" variant="outline" size="sm" onClick={() => set("subcontracts", [...f.subcontracts, { id: crypto.randomUUID(), package: "", value_nad: 0, closes: "", youth_reserved: true }])}><Plus />Add subcontract</Button>
        </Section>
      </fieldset>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button disabled={busy} size="lg"><Save />{busy ? "Saving…" : project ? "Save changes" : "Create project"}</Button>
    </form>
  );
}
