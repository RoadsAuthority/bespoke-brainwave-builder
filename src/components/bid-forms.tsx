import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Send } from "lucide-react";
import { READINESS, nad, type Opening, type Subcontract, type Tender } from "@/lib/data";
import { canManage } from "@/lib/auth-types";
import { STATUS_LABEL, isClosed, isDecided } from "@/lib/bids";
import { submitApplication, submitQuote } from "@/lib/bids.functions";
import { MY_BIDS_KEY, useMyBids } from "@/lib/my-bids";
import { useMe } from "@/lib/session";
import { readError } from "@/lib/errors";
import { Button } from "@/components/ui/button";

const input = "mt-1 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm";
const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="block min-w-0 text-sm">{label}{children}{hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}</label>
);


function SignInToBid({ what }: { what: string }) {
  const loc = useLocation();
  return <Link to="/login" search={{ redirect: loc.href }} className="inline-block rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground">Sign in to {what}</Link>;
}

function Sent({ status, verb }: { status: keyof typeof STATUS_LABEL; verb: string }) {
  return (
    <p className="rounded-md bg-muted px-3 py-2 text-sm">You {verb}: <span className="font-medium">{STATUS_LABEL[status]}</span>.{" "}
      <Link to="/my-bids" className="text-primary underline">My bids & applications</Link></p>
  );
}

// ---------- quote for a subcontract ----------

export function QuoteBox({ sub, tender }: { sub: Subcontract; tender: Tender }) {
  const me = useMe();
  const mine = useMyBids();
  const [open, setOpen] = useState(false);
  const existing = mine.data?.quotes.find((q) => q.subcontract_id === sub.id);
  if (isClosed(sub.closes, new Date())) return <p className="text-xs text-muted-foreground">Quotes closed on {sub.closes}.</p>;
  if (!me) return <SignInToBid what="send a quote" />;
  if (canManage(me, tender.vote_id)) return <p className="text-xs text-muted-foreground">Ministry staff can't bid on their own ministry's work.</p>;
  if (existing && (isDecided(existing.status) || !open)) return (
    <div className="space-y-2"><Sent status={existing.status} verb={`quoted ${nad(existing.price_nad)}`} />
      {!isDecided(existing.status) && <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>Change my quote</Button>}</div>);
  if (!open) return <Button type="button" size="sm" onClick={() => setOpen(true)}><Send />Send a quote</Button>;
  return <QuoteForm sub={sub} tender={tender} onDone={() => setOpen(false)} />;
}

function QuoteForm({ sub, tender, onDone }: { sub: Subcontract; tender: Tender; onDone: () => void }) {
  const me = useMe()!;
  const qc = useQueryClient();
  const router = useRouter();
  const prior = useMyBids().data?.quotes.find((q) => q.subcontract_id === sub.id);
  const [f, setF] = useState({
    business_name: prior?.business_name ?? "", registration_no: prior?.registration_no ?? "", youth_owned: prior?.youth_owned ?? sub.youth_reserved,
    phone: prior?.phone ?? "", price: prior ? String(prior.price_nad) : "", offer: prior?.offer ?? "", documents_held: prior?.documents_held ?? ([] as string[]),
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const toggleDoc = (id: string) => setF({ ...f, documents_held: f.documents_held.includes(id) ? f.documents_held.filter((d) => d !== id) : [...f.documents_held, id] });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      await submitQuote({ data: { tender_id: tender.tender_id, subcontract_id: sub.id, business_name: f.business_name, registration_no: f.registration_no,
        youth_owned: f.youth_owned, phone: f.phone, price_nad: Math.round(Number(f.price.replace(/[\s,]/g, ""))), offer: f.offer, documents_held: f.documents_held } });
      await qc.invalidateQueries({ queryKey: MY_BIDS_KEY });
      await router.invalidate();
      onDone();
    } catch (err) { setError(readError(err)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-md border border-border p-3">
      <p className="text-xs text-muted-foreground">Your quote goes to the ministry managing this project, signed in as {me.email}. Only they see your details and price. If you win, your business name is published.</p>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Business name"><input className={input} required minLength={2} maxLength={200} value={f.business_name} onChange={(e) => setF({ ...f, business_name: e.target.value })} /></Field>
          <Field label="BIPA registration number" hint="Leave blank if not registered yet"><input className={input} maxLength={60} value={f.registration_no} onChange={(e) => setF({ ...f, registration_no: e.target.value })} placeholder="CC/2024/01234" /></Field>
          <Field label="Your price (N$)" hint={`Listed value: ${nad(sub.value_nad)}`}><input className={input} required inputMode="numeric" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="e.g. 850000" /></Field>
          <Field label="Phone"><input className={input} required type="tel" maxLength={25} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="081 234 5678" /></Field>
        </div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={f.youth_owned} onChange={(e) => setF({ ...f, youth_owned: e.target.checked })} />
          My business is majority-owned by people aged 18–35{sub.youth_reserved && " (required for this subcontract)"}</label>
        <Field label="What you'll deliver, and by when"><textarea className={input} required minLength={10} maxLength={2000} rows={3} value={f.offer} onChange={(e) => setF({ ...f, offer: e.target.value })} placeholder="e.g. 3 meals a day for 80 workers for 12 months, starting January. We have run a canteen at…" /></Field>
        <fieldset><legend className="text-sm">Documents you have ready</legend>
          <div className="mt-1 grid gap-1">{READINESS.map((r) => (
            <label key={r.id} className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5" checked={f.documents_held.includes(r.id)} onChange={() => toggleDoc(r.id)} />{r.label}</label>))}</div>
        </fieldset>
      </fieldset>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} size="sm"><Send />{busy ? "Sending…" : prior ? "Update my quote" : "Send my quote"}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

// ---------- application for a job ----------

export function ApplyBox({ opening, tender }: { opening: Opening; tender: Tender }) {
  const me = useMe();
  const mine = useMyBids();
  const [open, setOpen] = useState(false);
  const existing = mine.data?.applications.find((a) => a.opening_id === opening.id);
  if (!me) return <SignInToBid what="apply" />;
  if (existing && (isDecided(existing.status) || !open)) return (
    <div className="space-y-2"><Sent status={existing.status} verb="applied" />
      {!isDecided(existing.status) && <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>Update my application</Button>}</div>);
  if (!open) return <Button type="button" size="sm" onClick={() => setOpen(true)}><Send />Apply</Button>;
  return <ApplicationForm opening={opening} tender={tender} onDone={() => setOpen(false)} />;
}

function ApplicationForm({ opening, tender, onDone }: { opening: Opening; tender: Tender; onDone: () => void }) {
  const me = useMe()!;
  const qc = useQueryClient();
  const router = useRouter();
  const prior = useMyBids().data?.applications.find((a) => a.opening_id === opening.id);
  const [f, setF] = useState({ full_name: prior?.full_name ?? me.name, phone: prior?.phone ?? "", town: prior?.town ?? "", youth: prior?.youth ?? true, experience: prior?.experience ?? "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      await submitApplication({ data: { tender_id: tender.tender_id, opening_id: opening.id, ...f } });
      await qc.invalidateQueries({ queryKey: MY_BIDS_KEY });
      await router.invalidate();
      onDone();
    } catch (err) { setError(readError(err)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-3 rounded-md border border-border p-3">
      <p className="text-xs text-muted-foreground">Your application goes to the ministry managing this project. Only they see your details.</p>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name"><input className={input} required minLength={2} maxLength={120} value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
          <Field label="Phone"><input className={input} required type="tel" maxLength={25} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="081 234 5678" /></Field>
          <Field label="Town or village you live in"><input className={input} maxLength={100} value={f.town} onChange={(e) => setF({ ...f, town: e.target.value })} /></Field>
        </div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={f.youth} onChange={(e) => setF({ ...f, youth: e.target.checked })} />I am aged 18–35</label>
        <Field label="Experience and certificates" hint={`They ask for: ${opening.requirement || "no specific requirements"}`}><textarea className={input} rows={3} maxLength={2000} value={f.experience} onChange={(e) => setF({ ...f, experience: e.target.value })} /></Field>
      </fieldset>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} size="sm"><Send />{busy ? "Sending…" : prior ? "Update my application" : "Send application"}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}
