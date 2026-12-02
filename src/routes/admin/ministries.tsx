import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { Plus, Save } from "lucide-react";
import { nad, type Vote } from "@/lib/data";
import { saveMinistry } from "@/lib/admin.functions";
import { useLedger, useMe } from "@/lib/session";
import { readError } from "@/lib/errors";
import { DemoTag, PageHead } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/ministries")({ component: Ministries });

const input = "mt-1 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm";

function Ministries() {
  const L = useLedger();
  const me = useMe()!;
  const superadmin = me.role === "superadmin";
  const votes = superadmin ? L.votes : L.votes.filter((v) => v.vote_id === me.vote_id);
  const [adding, setAdding] = useState(false);
  return (<>
    <PageHead kicker="Budget votes" title={superadmin ? "Ministries" : "My ministry"} sub="Allocation and spending per vote, the accountable official, and what the money delivered." />
    {superadmin && (adding ? <div className="mb-6"><MinistryForm onDone={() => setAdding(false)} /></div>
      : <Button type="button" className="mb-6" onClick={() => setAdding(true)}><Plus />Add ministry</Button>)}
    <div className="space-y-3">{votes.map((v) => <MinistryRow key={v.vote_id} vote={v} canRenumber={superadmin} />)}</div>
  </>);
}

function MinistryRow({ vote, canRenumber }: { vote: Vote; canRenumber: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p><span className="font-mono text-primary">{vote.vote_id}</span> {vote.ministry}<DemoTag show={vote.is_demo} /></p>
        <div className="flex items-center gap-3"><span className="font-mono text-xs text-muted-foreground">{nad(vote.spent_nad)} of {nad(vote.allocated_nad)}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(!open)}>{open ? "Close" : "Edit"}</Button></div>
      </div>
      {open && <div className="mt-4"><MinistryForm vote={vote} canRenumber={canRenumber} onDone={() => setOpen(false)} /></div>}
    </div>
  );
}

function MinistryForm({ vote, canRenumber = true, onDone }: { vote?: Vote; canRenumber?: boolean; onDone: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({
    vote_id: vote?.vote_id ?? "", name: vote?.ministry ?? "", accounting_officer: vote?.accounting_officer ?? "", sector: vote?.sector ?? "",
    fiscal_year: vote?.fiscal_year ?? "2026/27", allocated_nad: String(vote?.allocated_nad ?? ""), spent_nad: String(vote?.spent_nad ?? 0),
    achievements: (vote?.achievements ?? []).join("\n"),
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      await saveMinistry({ data: { ...f, original_vote_id: vote?.vote_id ?? null, allocated_nad: Math.round(Number(f.allocated_nad || 0)), spent_nad: Math.round(Number(f.spent_nad || 0)),
        achievements: f.achievements.split("\n").map((s) => s.trim()).filter(Boolean) } });
      await router.invalidate();
      onDone();
    } catch (err) { setError(readError(err)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-3 rounded-md border border-border p-4">
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Vote number<input className={input} required maxLength={20} disabled={!!vote && !canRenumber} value={f.vote_id} onChange={set("vote_id")} placeholder="e.g. V21" /></label>
        <label className="text-sm">Ministry name<input className={input} required maxLength={200} value={f.name} onChange={set("name")} placeholder="Agriculture, Fisheries, Water and Land Reform" /></label>
        <label className="text-sm">Accounting officer<input className={input} maxLength={200} value={f.accounting_officer} onChange={set("accounting_officer")} /></label>
        <label className="text-sm">Sector<input className={input} maxLength={100} value={f.sector} onChange={set("sector")} /></label>
        <label className="text-sm">Fiscal year<input className={input} required maxLength={20} value={f.fiscal_year} onChange={set("fiscal_year")} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">Allocated (N$)<input className={input} type="number" min={0} required value={f.allocated_nad} onChange={set("allocated_nad")} /></label>
          <label className="text-sm">Spent (N$)<input className={input} type="number" min={0} required value={f.spent_nad} onChange={set("spent_nad")} /></label>
        </div>
        <label className="text-sm sm:col-span-2">Achievements (one per line)<textarea className={input} rows={3} value={f.achievements} onChange={set("achievements")} /></label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2"><Button disabled={busy}><Save />{busy ? "Saving…" : vote ? "Save" : "Add ministry"}</Button><Button type="button" variant="ghost" onClick={onDone}>Cancel</Button></div>
    </form>
  );
}
