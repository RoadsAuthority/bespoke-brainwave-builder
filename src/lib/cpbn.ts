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
