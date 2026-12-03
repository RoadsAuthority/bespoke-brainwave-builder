import { useState } from "react";
import { CircleAlert, CircleCheck, CircleHelp, ClipboardCheck, FileText } from "lucide-react";
import { READINESS } from "@/lib/data";
import type { AwardReading, ExternalTender, PublishedAward } from "@/lib/tenders.functions";

export const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en-NA", { timeZone: "Africa/Windhoek", day: "numeric", month: "short", year: "numeric" });
export const fmtWhen = (iso: string) => new Date(iso).toLocaleString("en-NA", { timeZone: "Africa/Windhoek", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** A calendar reminder file, so bidders don't miss the deadline. Made in the browser; nothing is sent. */
export function downloadReminder(t: ExternalTender) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
  const close = new Date(t.closes_at!);
  const page = `${window.location.origin}/open-tenders/${t.id}`;
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//OpenGov Namibia//Tenders//EN", "BEGIN:VEVENT",
    `UID:${t.id}@opengov-namibia`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(close)}`, `DTEND:${stamp(new Date(close.getTime() + 30 * 60_000))}`,
    `SUMMARY:${esc(`Tender closes: ${t.reference ?? t.title.slice(0, 60)}`)}`, `DESCRIPTION:${esc(`${t.title}\nBid through the official channel. Details: ${page}`)}`,
    `URL:${page}`, "BEGIN:VALARM", "TRIGGER:-P3D", "ACTION:DISPLAY", "DESCRIPTION:Tender closes in 3 days", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = `tender-${(t.reference ?? t.id).replace(/[^\w-]+/g, "-")}.ics`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** "Landmark Projects …" or "AfriPharm … and 5 others" */
export const winnersLine = (a: PublishedAward) => a.winners.length === 1 ? a.winners[0]!.name : `${a.winners[0]!.name} and ${a.winners.length - 1} other${a.winners.length > 2 ? "s" : ""}`;

/** Exact official amount, e.g. N$60,869,844.05 */
export const exactNad = (n: number) => `N$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Public: who won and for how much, as confirmed by staff. */
export function AwardWinners({ award }: { award: PublishedAward }) {
  const vat = award.includes_vat ? " (incl. VAT)" : "";
  return (
    <div className="rounded-lg border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">{award.winners.length > 1 ? "Winners" : "Winner"}</th><th className="p-3 text-right">Awarded{vat}</th></tr></thead>
        <tbody>{award.winners.map((w) => (
          <tr key={w.name} className="border-t border-border"><td className="p-3 font-medium">{w.name}</td><td className="p-3 text-right font-mono">{w.amount_nad === null ? "Not stated" : exactNad(w.amount_nad)}</td></tr>))}</tbody>
        {award.winners.length > 1 && award.total_nad !== null && <tfoot><tr className="border-t border-border bg-muted/50"><td className="p-3">Total</td><td className="p-3 text-right font-mono font-semibold">{exactNad(award.total_nad)}</td></tr></tfoot>}
      </table>
      <p className="flex items-start gap-1 border-t border-border p-3 text-xs text-muted-foreground"><FileText className="mt-0.5 size-3 shrink-0" />
        <span>From the official award notice{award.notice_date && ` dated ${fmtDay(`${award.notice_date}T12:00:00Z`)}`}{award.document_name && ` ("${award.document_name}")`}, checked by staff{award.ai_assisted && " after an AI read it"}.
          {award.pdf_url && <> <a href={award.pdf_url} target="_blank" rel="noopener noreferrer" className="text-primary underline">View the original</a></>}</span></p>
    </div>
  );
}

function Check({ ok, yes, no, unknown }: { ok: boolean | null; yes: string; no: string; unknown: string }) {
  const [Icon, cls, text] = ok === true ? [CircleCheck, "text-ok", yes] : ok === false ? [CircleAlert, "text-destructive", no] : [CircleHelp, "text-muted-foreground", unknown];
  return <li className={`flex items-start gap-1.5 ${cls}`}><Icon className="mt-0.5 size-4 shrink-0" />{text}</li>;
}

/** Staff: the app's own checks on what the AI read. */
export function AwardChecks({ reading }: { reading: AwardReading }) {
  const c = reading.checks;
  return (
    <ul className="space-y-1 text-xs">
      {c.rows_add_up !== null && <Check ok={c.rows_add_up} yes="Each line of the award table adds up to the printed total." no="The lines don't add up to the printed total: some amounts may be misread. Check the document." unknown="" />}
      <Check ok={c.amount_matches_words} yes="The amount in figures matches the amount written in words." no="The amount in figures does NOT match the amount in words. Check the document." unknown="No amount in words to cross-check. Check the figures against the document." />
      <Check ok={c.reference_matches} yes={`Reference ${reading.reference_printed} matches this notice.`} no={`The document says ${reading.reference_printed || "a different reference"}. Make sure it's the right notice.`} unknown="The reference number couldn't be checked." />
    </ul>
  );
}

/** How to bid on an official tender, and a readiness checklist (kept in the browser only). */
export function BidGuide() {
  const [done, setDone] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setDone((d) => { const n = new Set(d); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <aside className="space-y-4 lg:sticky lg:top-4">
      <section className="rounded-lg border border-border bg-card p-4 text-sm">
        <h2 className="font-display text-lg">How to bid properly</h2>
        <ol className="mt-2 list-decimal space-y-2 pl-5">
          <li>Read the <span className="font-medium">bidding document</span>: it says what to submit, where, and how.</li>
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
  );
}
