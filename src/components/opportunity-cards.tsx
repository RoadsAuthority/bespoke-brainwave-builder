import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Award, CalendarClock, ClipboardCheck, Users } from "lucide-react";
import { READINESS, contractorName, nad, tenderSlug, type Opening, type Subcontract, type Tender } from "@/lib/data";
import { useLedger } from "@/lib/session";
import { Badge } from "@/components/ui-bits";
import { ApplyBox, QuoteBox } from "@/components/bid-forms";
import { daysLeft, isClosed } from "@/lib/bids";

function ProjectLine({ tender }: { tender: Tender }) {
  return <Link to="/projects/$slug" params={{ slug: tenderSlug(tender) }} className="text-xs text-primary hover:underline">{tender.title} · {tender.region}</Link>;
}

export function OpeningCard({ opening: o, tender, showProject = true }: { opening: Opening; tender: Tender; showProject?: boolean }) {
  const L = useLedger();
  return (
    <article className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-medium">{o.role}</h3><span className="font-mono text-sm">{o.count} {o.count === 1 ? "post" : "posts"}</span></div>
      <div className="flex flex-wrap gap-2"><Badge>{o.skill}</Badge><Badge tone="ok">Job</Badge></div>
      {showProject && <ProjectLine tender={tender} />}
      <p className="text-sm text-muted-foreground"><span className="font-medium text-foreground">You need: </span>{o.requirement}</p>
      {(L.bidStats[o.id]?.applications ?? 0) > 0 && <p className="flex items-center gap-1 text-xs text-muted-foreground"><Users className="size-3" />{L.bidStats[o.id]!.applications} applied so far</p>}
      <div className="mt-auto pt-1"><ApplyBox opening={o} tender={tender} /></div>
      <p className="text-xs text-muted-foreground">Or apply in person at the {contractorName(L, tender.contractor_id)} site office in {tender.region}. Bring your ID and any certificates.</p>
    </article>
  );
}

export function SubcontractCard({ sub: s, tender, showProject = true }: { sub: Subcontract; tender: Tender; showProject?: boolean }) {
  const L = useLedger();
  const [done, setDone] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setDone((d) => { const n = new Set(d); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const ready = done.size === READINESS.length;
  const stat = L.bidStats[s.id];
  const now = new Date();
  const left = daysLeft(s.closes, now);
  return (
    <article className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-medium">{s.package}</h3><span className="font-mono text-sm">{nad(s.value_nad)}</span></div>
      <div className="flex flex-wrap gap-2"><Badge tone="warn">Subcontract</Badge>{s.youth_reserved && <Badge tone="ok">Reserved for youth-owned SMEs</Badge>}</div>
      {showProject && <ProjectLine tender={tender} />}
      <p className="flex items-center gap-1 text-xs text-muted-foreground"><CalendarClock className="size-3" />{isClosed(s.closes, now) ? `Closed ${s.closes}` : `Quotes close ${s.closes}${left <= 7 ? ` (${left} day${left === 1 ? "" : "s"} left)` : ""}`} · main contractor: {contractorName(L, tender.contractor_id)}</p>
      <details className="rounded-md border border-border p-3 text-sm">
        <summary className="flex cursor-pointer items-center gap-2 font-medium"><ClipboardCheck className="size-4" />Am I ready to bid? <span className="ml-auto font-mono text-xs">{done.size}/{READINESS.length}</span></summary>
        <ul className="mt-3 space-y-2">{READINESS.map((r) => (
          <li key={r.id}><label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={done.has(r.id)} onChange={() => toggle(r.id)} />{r.label}</label></li>))}</ul>
        <p className={`mt-3 text-xs ${ready ? "text-ok" : "text-muted-foreground"}`}>{ready ? "You have the usual documents. Send your quote below." : "Typical requirements. The ministry may ask for the full list before awarding."}</p>
      </details>
      {stat?.awarded_to
        ? <p className="flex items-center gap-1 text-sm"><Award className="size-4 text-ok" />Awarded to <span className="font-medium">{stat.awarded_to}</span></p>
        : stat && stat.quotes > 0 && <p className="flex items-center gap-1 text-xs text-muted-foreground"><Users className="size-3" />{stat.quotes} quote{stat.quotes === 1 ? "" : "s"} so far{stat.youth_quotes ? `, ${stat.youth_quotes} from youth-owned businesses` : ""}</p>}
      {!stat?.awarded_to && <QuoteBox sub={s} tender={tender} />}
    </article>
  );
}
