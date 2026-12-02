// Reads the Central Procurement Board of Namibia's public bid lists (no feed or API exists).
// Pure parsing only; fetching and saving live in src/server/tender-import.server.ts.

export const CPBN_ORIGIN = "https://www.cpbn.com.na";
export const CPBN_PAGES = {
  open: `${CPBN_ORIGIN}/index/external/2`,
  awarded: `${CPBN_ORIGIN}/index/external/8`,
} as const;

export type CpbnNotice = {
  /** CPBN's own URL for the notice (bid page, or the award PDF): identifies it across imports */
  source_key: string;
  reference: string | null;
  title: string;
  /** ISO timestamp */
  closes_at: string | null;
  /** YYYY-MM-DD, for notices that only carry a date */
  notice_date: string | null;
  documents: string[];
};

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

export function decodeHtml(s: string) {
  return s
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** "19th January, 2027 11:00" (Namibian time, UTC+2) → Date. Time is optional. */
export function parseCpbnDate(s: string): Date | null {
  const m = s.trim().match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s+(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  const month = MONTHS.indexOf(m[2]!.toLowerCase());
  if (month < 0) return null;
  const [d, y, h, min] = [Number(m[1]), Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0)];
  // Reject impossible dates like 31st June (Date.UTC would quietly roll them over).
  if (new Date(Date.UTC(y, month, d)).getUTCDate() !== d || h > 23 || min > 59) return null;
  return new Date(Date.UTC(y, month, d, h - 2, min));
}

const onCpbn = (u: string) => u.startsWith(`${CPBN_ORIGIN}/`);

/** Every notice on a CPBN list page (open bids, awards…). Unrecognisable cards are skipped. */
export function parseCpbnList(html: string): CpbnNotice[] {
  const out: CpbnNotice[] = [];
  const seen = new Set<string>();
  for (const card of html.split(/<div class="card"/).slice(1)) {
    const link = card.match(/<h4 class="card-title"[^>]*>\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    const pdf = card.match(/<a href="([^"]+\.pdf)"/i);
    const sourceKey = link && onCpbn(link[1]!) ? link[1]! : pdf && onCpbn(pdf[1]!) ? pdf[1]! : null;
    if (!sourceKey || seen.has(sourceKey)) continue;
    const reference = card.match(/<strong>Reference number:<\/strong>\s*([^|<]+)/)?.[1];
    const closing = card.match(/<strong>Closing Date and Time:<\/strong>\s*([^|<]+)/)?.[1];
    const dated = card.match(/<strong>Date:<\/strong>\s*([^|<]+)/)?.[1];
    const documents = [...card.matchAll(/class="download-link[^"]*"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => decodeHtml(m[1]!)).filter(Boolean).slice(0, 30);
    const ref = reference ? decodeHtml(reference) : null;
    let title = link ? decodeHtml(link[2]!) : (documents[0] ?? "").replace(/\.pdf$/i, "");
    if (ref && title.endsWith(`: ${ref}`)) title = title.slice(0, -ref.length - 2).replace(/[.\s]+$/, "");
    if (!title) continue;
    const closes = closing ? parseCpbnDate(decodeHtml(closing)) : null;
    const noticeDate = dated ? parseCpbnDate(decodeHtml(dated)) : null;
    seen.add(sourceKey);
    out.push({
      source_key: sourceKey, reference: ref, title: title.slice(0, 600),
      closes_at: closes?.toISOString() ?? null,
      notice_date: noticeDate ? new Date(noticeDate.getTime() + 2 * 3600_000).toISOString().slice(0, 10) : null,
      documents,
    });
  }
  return out;
}

/** True when a page looks like a CPBN list but nothing could be read: the site's layout has changed. */
export const looksBroken = (html: string, parsed: CpbnNotice[]) => parsed.length === 0 && /Reference number:|download-link/.test(html);

const METHODS: Record<string, string> = {
  ONB: "Open National Bidding", OIB: "Open International Bidding", RB: "Restricted Bidding", PQ: "Pre-qualification",
  RFQ: "Request for Quotations", DP: "Direct Procurement", NCB: "National Competitive Bidding", ICB: "International Competitive Bidding",
};

/** What a project can be pre-filled with from an award notice. The winner and amount are only in the notice's PDF. */
export function projectFromNotice(n: { reference: string | null; title: string }, regions: readonly string[]) {
  const tenderId = (n.reference ?? "").replace(/\s*([-/])\s*/g, "$1").replace(/\s+/g, " ").trim().slice(0, 60);
  const code = tenderId.split("/")[1]?.toUpperCase() ?? "";
  const title = n.title.length <= 200 ? n.title : `${n.title.slice(0, 199).replace(/\s+\S*$/, "")}…`;
  const lower = n.title.toLowerCase();
  const region = regions.find((r) => lower.includes(r.replace(/^\/\//, "").toLowerCase()));
  return { tender_id: tenderId, title, method: METHODS[code] ?? "", procuring_entity: "Central Procurement Board of Namibia", region };
}

// ---------- award notices (the winner and amount are only in the notice's PDF) ----------

export type CpbnDocument = { id: number; name: string };

/** Documents listed on a CPBN bid page. Each opens via /ajax/download/{id}. */
export function parseBidDocuments(html: string): CpbnDocument[] {
  const out: CpbnDocument[] = [];
  const re = /openModalRemoteContent\('https:\/\/www\.cpbn\.com\.na\/ajax\/download\/(\d+)'\)[\s\S]*?<h5 class="card-title">([\s\S]*?)<\/h5>/g;
  for (const m of html.matchAll(re)) out.push({ id: Number(m[1]), name: decodeHtml(m[2]!) });
  return out;
}

/** The document most likely to name the winner and amount: the final Notice of Award, else the Notice of Selection. */
export function pickAwardDocument(docs: CpbnDocument[]): CpbnDocument | null {
  const latest = (l: CpbnDocument[]) => l.sort((a, b) => b.id - a.id)[0] ?? null;
  const isSelection = (d: CpbnDocument) => /selection/i.test(d.name);
  return latest(docs.filter((d) => /notice of (procurement )?award|award of procurement contract/i.test(d.name) && !isSelection(d)))
    ?? latest(docs.filter((d) => isSelection(d) && /award/i.test(d.name)));
}

/** The real file behind a CPBN download pop-up. Only files on CPBN's own site are accepted. */
export function parseDownloadLink(html: string): string | null {
  const m = html.match(/href='(https:\/\/www\.cpbn\.com\.na\/uploads\/files\/[\w.-]+\.pdf)'/i);
  return m ? m[1]! : null;
}

/** "60,869,844.05" or "N$ 60 869 844.05" → 60869844.05 */
export function parseAmount(s: string): number | null {
  const t = s.replace(/[Nn]\$|NAD|\s/g, "").replace(/,(?=\d{3}(\D|$))/g, "");
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : null;
}

const SMALL: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30,
  forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SCALE: Record<string, number> = { thousand: 1e3, million: 1e6, billion: 1e9 };

function wordsToInt(words: string[]): number | null {
  let total = 0, group = 0, any = false;
  for (const w of words) {
    if (w === "and" || w === "a") continue;
    if (w in SMALL) { group += SMALL[w]!; any = true; }
    else if (w === "hundred") { group = (group || 1) * 100; any = true; }
    else if (w in SCALE) { total += (group || 1) * SCALE[w]!; group = 0; any = true; }
    else return null;
  }
  return any ? total + group : null;
}

/** An amount written in words, as on award notices: "Sixty million, Eight Hundred … Namibia dollars and five Cents". */
export function wordsToAmount(s: string): number | null {
  const clean = s.toLowerCase().replace(/[^a-z\s-]/g, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim();
  let [dollarsPart, centsPart] = clean.split(/\b(?:namibia(?:n)?\s+)?dollars?\b/);
  // Without the word "dollars": "… One Hundred and Seventeen and Thirty-Three Cents"
  const noDollars = centsPart === undefined && clean.match(/^(.*)\sand\s([a-z\s]+?)\scents?\b/);
  if (noDollars) [dollarsPart, centsPart] = [noDollars[1], noDollars[2]];
  const dollars = wordsToInt((dollarsPart ?? "").split(/\s+/).filter((w) => w && w !== "only" && w !== "n"));
  if (dollars === null) return null;
  const centWords = (centsPart ?? "").replace(/\bcents?\b|\bonly\b/g, " ").split(/\s+/).filter(Boolean);
  const cents = centWords.length ? wordsToInt(centWords) : 0;
  if (cents === null || cents > 99) return null;
  return dollars + cents / 100;
}

/** Same tender reference, ignoring spaces, dashes and slashes as printed. */
export const sameReference = (a: string | null, b: string | null) =>
  !!a && !!b && a.toUpperCase().replace(/[^A-Z0-9]/g, "") === b.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** One winner's share of an award: the app adds up the rows itself rather than trusting the AI with sums. */
export type AwardWinner = { name: string; amount_nad: number | null; lines: number };
export type AwardSummary = {
  found: boolean;
  /** Largest share first */
  winners: AwardWinner[];
  /** The printed total if there is one, else the sum of the rows */
  total_nad: number | null; total_text: string; amount_words: string; includes_vat: boolean;
  notice_date: string | null; reference_printed: string;
  /** null = couldn't be checked (e.g. no total or no amount in words printed) */
  checks: { rows_add_up: boolean | null; amount_matches_words: boolean | null; reference_matches: boolean | null };
};

const nameKey = (s: string) => s.toLowerCase().replace(/\(pty\)|\bpty\b|\bltd\b|\blimited\b|\bcc\b|[^a-z0-9]/g, "");
const toCents = (n: number) => Math.round(n * 100);

/** Turns what the AI copied from an award table into per-winner totals and cross-checks. */
export function summariseAward(r: {
  found: boolean; lines: { winner_name: string; amount_figures: string }[]; total_figures: string; amount_words: string;
  includes_vat: boolean; notice_date: string; reference: string;
}, expectedReference: string | null): AwardSummary {
  const byName = new Map<string, AwardWinner>();
  let rowsCents: number | null = 0;
  for (const l of (r.lines ?? []).slice(0, 500)) {
    const name = (l.winner_name ?? "").replace(/^bidder\s*(no\.?|number)?\s*\d+\s*[:.-]?\s*/i, "").replace(/\s+/g, " ").trim().slice(0, 200);
    if (!name) continue;
    const amount = parseAmount(l.amount_figures ?? "");
    rowsCents = amount === null || rowsCents === null ? null : rowsCents + toCents(amount);
    const w = byName.get(nameKey(name)) ?? { name, amount_nad: 0, lines: 0 };
    w.amount_nad = amount === null || w.amount_nad === null ? null : (toCents(w.amount_nad) + toCents(amount)) / 100;
    w.lines++;
    byName.set(nameKey(name), w);
  }
  const winners = [...byName.values()].sort((a, b) => (b.amount_nad ?? -1) - (a.amount_nad ?? -1));
  const printedTotal = r.total_figures ? parseAmount(r.total_figures) : null;
  const total = printedTotal ?? (rowsCents === null || !winners.length ? null : rowsCents / 100);
  const words = r.amount_words ? wordsToAmount(r.amount_words) : null;
  const onlyRow = winners.length === 1 && winners[0]!.lines === 1 ? (r.lines ?? []).find((l) => l.amount_figures)?.amount_figures ?? "" : "";
  return {
    found: !!r.found && winners.length > 0,
    winners, total_nad: total,
    total_text: (r.total_figures || onlyRow).trim().slice(0, 60),
    amount_words: (r.amount_words ?? "").trim().slice(0, 400),
    includes_vat: !!r.includes_vat,
    notice_date: /^\d{4}-\d{2}-\d{2}$/.test(r.notice_date ?? "") ? r.notice_date : null,
    reference_printed: (r.reference ?? "").trim().slice(0, 120),
    checks: {
      rows_add_up: printedTotal !== null && rowsCents !== null && winners.length > 0 ? toCents(printedTotal) === rowsCents : null,
      amount_matches_words: total !== null && words !== null ? toCents(total) === toCents(words) : null,
      reference_matches: r.reference ? sameReference(r.reference, expectedReference) : null,
    },
  };
}
