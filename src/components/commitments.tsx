import { Link } from "@tanstack/react-router";
import { AlertTriangle, CalendarClock, User } from "lucide-react";
import { ministryName, type Commitment, type Ledger, type Rating } from "@/lib/data";
import { RATING_LABEL, quarterLabel, quarterTimeline, suggestRating, REPORT_GRACE_DAYS, parseQuarter } from "@/lib/commitments";
import { Badge, Bar, DemoTag } from "@/components/ui-bits";

const TONE = { green: "ok", amber: "warn", red: "danger" } as const;
const DOT = { green: "bg-ok", amber: "bg-warn", red: "bg-destructive" } as const;

/** Always shows the word, not just the colour. */
export function RatingBadge({ rating, prefix }: { rating: Rating | null; prefix?: string }) {
  if (!rating) return <Badge>{prefix ? `${prefix}: ` : ""}Not reported</Badge>;
  return <Badge tone={TONE[rating]}><span className={`mr-1 inline-block size-2 rounded-full ${DOT[rating]}`} aria-hidden="true" />{prefix ? `${prefix}: ` : ""}{RATING_LABEL[rating]}</Badge>;
}

const fmt = (n: number) => n.toLocaleString("en-NA", { maximumFractionDigits: 2 });

export function CommitmentProgress({ c, actual, progress }: { c: Commitment; actual: number; progress: number }) {
  return (<div className="text-xs">
    <div className="mb-1 flex justify-between gap-2"><span>{c.indicator}: <span className="font-mono">{fmt(actual)} / {fmt(c.target)} {c.unit}</span></span><span className="font-mono">{Math.round(progress * 100)}%</span></div>
    <Bar value={progress * 100} />
  </div>);
}

export function CommitmentCard({ L, c, now }: { L: Ledger; c: Commitment; now: Date }) {
  const s = suggestRating(L, c, now);
  const overdue = quarterTimeline(c, L.reports, now).filter((q) => q.state === "overdue").length;
  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <div>
        <p className="font-mono text-xs text-primary">{c.vote_id} · {ministryName(L, c.vote_id)}</p>
        <h3 className="font-display text-lg"><Link to="/commitments/$id" params={{ id: c.id }} className="hover:underline">{c.title}</Link><DemoTag show={c.is_demo} /></h3>
        {c.ndp_goal && <p className="text-xs text-muted-foreground">{c.ndp_goal}</p>}
      </div>
      <CommitmentProgress c={c} actual={s.actual} progress={s.progress} />
      <div className="flex flex-wrap gap-2"><RatingBadge rating={s.selfRating} prefix="Ministry says" /><RatingBadge rating={s.rating} prefix="Evidence says" /></div>
      {s.mismatch && <p className="flex items-start gap-1 text-xs text-destructive"><AlertTriangle className="mt-0.5 size-3 shrink-0" />The ministry's own rating is better than the evidence supports.</p>}
      {overdue > 0 && <p className="text-xs text-destructive">{overdue} quarterly {overdue === 1 ? "report" : "reports"} overdue</p>}
      <p className="mt-auto flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {c.responsible_official && <span className="flex items-center gap-1"><User className="size-3" />{c.responsible_official}</span>}
        <span className="flex items-center gap-1"><CalendarClock className="size-3" />Due {c.due_date}</span>
      </p>
    </article>
  );
}

export function QuarterTimeline({ L, c, now }: { L: Ledger; c: Commitment; now: Date }) {
  const rows = quarterTimeline(c, L.reports, now);
  if (!rows.length) return <p className="text-sm text-muted-foreground">Reporting starts {c.start_date > c.tracking_since ? c.start_date : c.tracking_since}.</p>;
  return (
    <ol className="space-y-3">{rows.map((q) => {
      const end = parseQuarter(q.quarter)!.end;
      const dueBy = new Date(end.getTime() + REPORT_GRACE_DAYS * 86_400_000).toISOString().slice(0, 10);
      return (
        <li key={q.quarter} className={`rounded-lg border bg-card p-4 ${q.state === "overdue" ? "border-destructive/50" : "border-border"}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">{quarterLabel(q.quarter)}</p>
            {q.state === "reported" ? <RatingBadge rating={q.report.rating} />
              : q.state === "overdue" ? <Badge tone="danger">Not reported · overdue</Badge>
              : q.state === "due" ? <Badge tone="warn">Report due by {dueBy}</Badge>
              : <Badge>In progress</Badge>}
          </div>
          {q.state === "reported" && <>
            <p className="mt-2 font-mono text-xs">{c.indicator}: {fmt(q.report.actual_value)} / {fmt(c.target)} {c.unit}</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm">{q.report.narrative}</p>
            {q.report.photo_ids.length > 0 && <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{q.report.photo_ids.map((id) => (
              <a key={id} href={`/api/photos/${id}`} target="_blank" rel="noreferrer"><img src={`/api/photos/${id}`} loading="lazy" alt={`Evidence for ${quarterLabel(q.quarter)}: ${c.title}`} className="aspect-square w-full rounded-md bg-muted object-cover" /></a>))}</div>}
            <p className="mt-2 text-xs text-muted-foreground">Filed {q.report.created_at.slice(0, 10)}{q.report.edited_at && <span className="text-warn-foreground"> · edited {q.report.edited_at.slice(0, 10)}</span>}</p>
          </>}
          {q.state === "overdue" && <p className="mt-2 text-xs text-destructive">The report was due by {dueBy}.</p>}
        </li>);
    })}</ol>
  );
}