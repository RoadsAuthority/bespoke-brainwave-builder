import { redFlags, type Commitment, type Ledger, type QuarterlyReport, type Rating } from "./data";

// ---------- Fiscal quarters (Namibia: 1 April – 31 March) ----------
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Days after a quarter ends before a missing report counts as overdue. */
export const REPORT_GRACE_DAYS = 30;
const DAY = 86_400_000;

export const quarterKey = (fyStart: number, q: number) => `${fyStart}/${String((fyStart + 1) % 100).padStart(2, "0")}-Q${q}`;

export function quarterOf(d: Date) {
  const m = d.getUTCMonth(), y = d.getUTCFullYear();
  const fyStart = m >= 3 ? y : y - 1;
  return quarterKey(fyStart, Math.floor(((m + 9) % 12) / 3) + 1);
}

export function parseQuarter(key: string) {
  const m = /^(\d{4})\/\d{2}-Q([1-4])$/.exec(key);
  if (!m) return null;
  const fyStart = Number(m[1]), q = Number(m[2]);
  const start = new Date(Date.UTC(fyStart, 3 + (q - 1) * 3, 1));
  const end = new Date(Date.UTC(fyStart, 3 + q * 3, 0, 23, 59, 59)); // last day of the quarter
  return { fyStart, q, start, end };
}

export function quarterLabel(key: string) {
  const p = parseQuarter(key);
  if (!p) return key;
  const sm = p.start.getUTCMonth(), em = p.end.getUTCMonth();
  return `Q${p.q} ${key.slice(0, 7)} (${MONTHS[sm]}–${MONTHS[em]} ${p.end.getUTCFullYear()})`;
}

/** Quarter keys from the quarter containing `from` up to the one containing `to`, oldest first. */
export function quartersBetween(from: Date, to: Date) {
  const out: string[] = [];
  let key = quarterOf(from);
  const last = quarterOf(to);
  for (let i = 0; i < 80; i++) {
    out.push(key);
    if (key === last) break;
    const p = parseQuarter(key)!;
    key = p.q === 4 ? quarterKey(p.fyStart + 1, 1) : quarterKey(p.fyStart, p.q + 1);
  }
  return out;
}

const dateOf = (s: string) => new Date(`${s}T00:00:00Z`);

// ---------- Reporting status per quarter ----------
export type QuarterStatus =
  | { quarter: string; state: "reported"; report: QuarterlyReport }
  | { quarter: string; state: "overdue" | "due" | "in_progress" };

/** One row per quarter from when tracking began (or the start, if later) to now or the deadline. Newest first. */
export function quarterTimeline(c: Commitment, reports: QuarterlyReport[], now: Date): QuarterStatus[] {
  const begin = dateOf(c.start_date), tracked = dateOf(c.tracking_since), due = dateOf(c.due_date);
  const start = tracked > begin ? tracked : begin;
  if (now < start) return [];
  const mine = reports.filter((r) => r.commitment_id === c.id);
  return quartersBetween(start, now < due ? now : due).map((quarter): QuarterStatus => {
    const report = mine.find((r) => r.quarter === quarter);
    if (report) return { quarter, state: "reported", report };
    const end = parseQuarter(quarter)!.end;
    if (now <= end) return { quarter, state: "in_progress" };
    return { quarter, state: now.getTime() > end.getTime() + REPORT_GRACE_DAYS * DAY ? "overdue" : "due" };
  }).reverse();
}

export const latestReport = (c: Commitment, reports: QuarterlyReport[]) =>
  reports.filter((r) => r.commitment_id === c.id).sort((a, b) => b.quarter.localeCompare(a.quarter))[0];

// ---------- The app's own rating, from evidence ----------
const SEVERITY: Record<Rating, number> = { green: 0, amber: 1, red: 2 };
const worst = (a: Rating, b: Rating) => (SEVERITY[b] > SEVERITY[a] ? b : a);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Thresholds for the time-vs-progress gap: within 10 points is green, within 25 amber, beyond that red. */
export const GAP_RULE = { green: 0.1, amber: 0.25 };

export function suggestRating(L: Ledger, c: Commitment, now: Date) {
  const start = dateOf(c.start_date).getTime(), due = dateOf(c.due_date).getTime();
  const latest = latestReport(c, L.reports);
  const actual = latest?.actual_value ?? c.baseline;
  const elapsed = clamp01((now.getTime() - start) / Math.max(1, due - start));
  const progress = c.target === c.baseline ? (actual === c.target ? 1 : 0) : clamp01((actual - c.baseline) / (c.target - c.baseline));
  const gap = elapsed - progress;
  const reasons: string[] = [`${pct(progress)} of the target reached with ${pct(elapsed)} of the time used.`];
  let rating: Rating = gap <= GAP_RULE.green ? "green" : gap <= GAP_RULE.amber ? "amber" : "red";
  if (now.getTime() > due && progress < 1) { rating = "red"; reasons.push("The deadline has passed without reaching the target."); }

  for (const id of c.tender_ids) {
    const t = L.tenders.find((x) => x.tender_id === id);
    if (!t) continue;
    if (t.status === "Stalled") { rating = worst(rating, "amber"); reasons.push(`Linked project "${t.title}" is stalled.`); }
    for (const f of redFlags([t], L.jobs)) { rating = worst(rating, "amber"); reasons.push(`Red flag on "${t.title}": ${f.detail}.`); }
  }
  // Stalled work plus a large gap is off track, whatever the self-report says.
  if (rating === "amber" && gap > GAP_RULE.green && c.tender_ids.some((id) => L.tenders.find((t) => t.tender_id === id)?.status === "Stalled")) rating = "red";

  const selfRating = latest?.rating ?? null;
  const mismatch = selfRating !== null && SEVERITY[rating] > SEVERITY[selfRating];
  return { rating, reasons, elapsed, progress, actual, selfRating, mismatch };
}

export const RATING_LABEL: Record<Rating, string> = { green: "On track", amber: "At risk", red: "Off track" };

/** Summary used on overview and scorecards. */
export function commitmentSummary(L: Ledger, list: Commitment[], now: Date) {
  const rows = list.map((c) => ({ c, s: suggestRating(L, c, now), overdue: quarterTimeline(c, L.reports, now).filter((q) => q.state === "overdue").length }));
  return {
    rows,
    green: rows.filter((r) => r.s.rating === "green").length,
    amber: rows.filter((r) => r.s.rating === "amber").length,
    red: rows.filter((r) => r.s.rating === "red").length,
    mismatches: rows.filter((r) => r.s.mismatch).length,
    overdueReports: rows.reduce((n, r) => n + r.overdue, 0),
  };
}
