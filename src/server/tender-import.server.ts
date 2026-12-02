// Imports official tenders from the Central Procurement Board of Namibia's public website.
// Polite by design: two page requests per run, an identifying User-Agent, at most once every
// few minutes, and only titles/dates/references/document names are kept (documents stay on CPBN).
// Newly published awards are then queued for the AI to read (award-reader.server.ts): at most a few
// notices per run, three requests each.
import { db } from "./db.server";
import { CPBN_PAGES, looksBroken, parseCpbnList, type CpbnNotice } from "@/lib/cpbn";

const USER_AGENT = "OpenGovNamibia-TenderImport/1.0 (civic open-data project; reads public bid lists once a day)";
const MIN_MINUTES_BETWEEN_RUNS = 5;
const MAX_PAGE_BYTES = 5_000_000;

async function fetchPage(url: string) {
  const res = await fetch(url, { headers: { "user-agent": USER_AGENT, accept: "text/html" }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`CPBN returned HTTP ${res.status} for ${url}`);
  const html = await res.text();
  if (html.length > MAX_PAGE_BYTES) throw new Error(`CPBN page ${url} is unexpectedly large`);
  return html;
}

export type ImportResult = { found: number; added: number; updated: number; new_awards: number };

export async function importCpbn(triggeredBy: "button" | "schedule"): Promise<ImportResult> {
  const sql = db();
  const [recent] = await sql`select 1 from import_runs where source = 'cpbn' and ok and started_at > now() - make_interval(mins => ${MIN_MINUTES_BETWEEN_RUNS})`;
  if (recent) throw new Error(`Tenders were imported less than ${MIN_MINUTES_BETWEEN_RUNS} minutes ago. Try again shortly.`);
  try {
    const lists: { status: "open" | "awarded"; notices: CpbnNotice[] }[] = [];
    for (const [status, url] of [["open", CPBN_PAGES.open], ["awarded", CPBN_PAGES.awarded]] as const) {
      const html = await fetchPage(url);
      const notices = parseCpbnList(html);
      if (looksBroken(html, notices)) throw new Error(`Couldn't read ${url}: the CPBN page layout may have changed.`);
      lists.push({ status, notices });
    }
    const rows = lists.flatMap((l) => l.notices.map((n) => ({ ...n, status: l.status })));
    // Awards we didn't have before (new notices, or open bids that have now been awarded).
    const awardKeys = rows.filter((r) => r.status === "awarded").map((r) => r.source_key);
    const known = awardKeys.length ? await sql`select source_key from external_tenders where source = 'cpbn' and status = 'awarded' and source_key = any(${awardKeys})` : [];
    const knownSet = new Set(known.map((r) => r["source_key"] as string));
    // The very first import brings in years of old awards: don't queue those for the AI.
    const [{ count: existing } = { count: 0 }] = await sql`select count(*)::int as count from external_tenders where source = 'cpbn'`;
    const newAwards = existing ? awardKeys.filter((k) => !knownSet.has(k)) : [];
    // One HTTP round trip for all rows. An award never turns back into an open bid.
    const results = rows.length ? await sql.transaction(rows.map((n) => sql`
      insert into external_tenders (source, source_key, reference, title, closes_at, notice_date, status, documents)
      values ('cpbn', ${n.source_key}, ${n.reference}, ${n.title}, ${n.closes_at}, ${n.notice_date}, ${n.status}, ${n.documents})
      on conflict (source, source_key) do update set
        reference = coalesce(excluded.reference, external_tenders.reference), title = excluded.title,
        closes_at = coalesce(excluded.closes_at, external_tenders.closes_at), notice_date = coalesce(excluded.notice_date, external_tenders.notice_date),
        status = case when external_tenders.status = 'awarded' then 'awarded' else excluded.status end,
        documents = excluded.documents, last_seen_at = now()
      returning (xmax = 0) as inserted`)) : [];
    const added = results.filter((r) => r[0]?.["inserted"]).length;
    if (newAwards.length) await sql`update external_tenders set award_pending = true, award_attempts = 0 where source = 'cpbn' and source_key = any(${newAwards}) and award_extract is null`;
    const result = { found: rows.length, added, updated: rows.length - added, new_awards: newAwards.length };
    await sql`insert into import_runs (source, triggered_by, ok, found, added, updated) values ('cpbn', ${triggeredBy}, true, ${result.found}, ${result.added}, ${result.updated})`;
    // Read queued award notices after answering (also retries ones whose PDF wasn't up yet).
    void import("./award-reader.server").then((m) => m.readPendingAwards()).catch((e) => console.error("Background award reading failed", e));
    return result;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await sql`insert into import_runs (source, triggered_by, ok, error) values ('cpbn', ${triggeredBy}, false, ${message.slice(0, 500)})`;
    throw new Error(`Import failed: ${message}`);
  }
}
