import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { AwardSummary } from "./cpbn";

export type ExternalTender = {
  id: string; source: "cpbn"; source_key: string; reference: string | null; title: string;
  closes_at: string | null; notice_date: string | null; status: "open" | "awarded"; documents: string[];
  hidden: boolean; first_seen_at: string;
  /** tender_id of the project that tracks this award, if staff have set one up */
  tracked_by: string | null;
  /** Winners confirmed by staff against the official notice; null until then */
  award: PublishedAward | null;
};

/** An award's winners as confirmed by staff. Public. */
export type PublishedAward = {
  winners: { name: string; amount_nad: number | null }[];
  total_nad: number | null; includes_vat: boolean; notice_date: string | null;
  /** The official award document it was checked against */
  document_name: string | null; pdf_url: string | null;
  /** True when the AI read the document first and staff checked it */
  ai_assisted: boolean; published_at: string;
};
export type ImportRun = { id: number; triggered_by: string; started_at: string; ok: boolean; found: number; added: number; updated: number; error: string | null };

const toTender = (r: Record<string, unknown>): ExternalTender => ({
  id: r["id"] as string, source: "cpbn", source_key: r["source_key"] as string, reference: (r["reference"] as string | null) ?? null, title: r["title"] as string,
  closes_at: r["closes_at"] ? new Date(r["closes_at"] as string).toISOString() : null, notice_date: (r["notice_date_s"] as string | null) ?? null,
  status: r["status"] as "open" | "awarded", documents: (r["documents"] as string[]) ?? [], hidden: !!r["hidden"],
  first_seen_at: new Date(r["first_seen_at"] as string).toISOString(),
  tracked_by: (r["tracked_by"] as string | null) ?? null,
  award: (r["award_published"] as PublishedAward | null) ?? null,
});

/** Public: tenders still open for bids, the latest award notices, and when the list was last refreshed. */
export const listOfficialTenders = createServerFn({ method: "GET" }).handler(async () => {
  const { hasDatabase, db } = await import("@/server/db.server");
  if (!hasDatabase()) return { open: [] as ExternalTender[], awards: [] as ExternalTender[], lastImport: null as string | null };
  const sql = db();
  const [open, awards, [last]] = await Promise.all([
    sql`select *, notice_date::text as notice_date_s from external_tenders where not hidden and status = 'open' and closes_at > now() order by closes_at limit 200`,
    // Tracked and confirmed awards first: those are the ones people can follow.
    sql`select e.id, e.source, e.source_key, e.reference, e.title, e.closes_at, e.status, e.documents, e.hidden, e.first_seen_at, e.award_published,
          e.notice_date::text as notice_date_s, p.tender_id as tracked_by
        from external_tenders e left join projects p on p.source_url = e.source_key
        where not e.hidden and e.status = 'awarded'
        order by (p.tender_id is not null) desc, (e.award_published is not null) desc, coalesce(e.notice_date, e.closes_at::date) desc nulls last, e.first_seen_at desc limit 1000`,
    sql`select max(started_at) as at from import_runs where ok`,
  ]);
  return { open: open.map(toTender), awards: awards.map(toTender), lastImport: last?.["at"] ? new Date(last["at"]).toISOString() : null };
});

/** Public: one official tender or award, with its confirmed winners and the project that tracks it. */
export const getOfficialTender = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { hasDatabase, db } = await import("@/server/db.server");
    if (!hasDatabase()) return null;
    const [r] = await db()`select e.*, e.notice_date::text as notice_date_s, p.tender_id as tracked_by
      from external_tenders e left join projects p on p.source_url = e.source_key where e.id = ${data.id} and not e.hidden`;
    return r ? toTender(r) : null;
  });

// ---------- staff: turn an award notice into a tracked project ----------

/** Award notices, newest first, with the project that tracks each (if any). Any staff member. */
export const listAwardNotices = createServerFn({ method: "GET" }).handler(async () => {
  const { requireUser } = await import("@/server/auth.server");
  const { db } = await import("@/server/db.server");
  await requireUser("superadmin", "ministry_admin");
  const rows = await db()`select e.*, e.notice_date::text as notice_date_s, p.tender_id as tracked_by
    from external_tenders e left join projects p on p.source_url = e.source_key
    where not e.hidden and e.status = 'awarded'
    order by e.first_seen_at desc, coalesce(e.notice_date, e.closes_at::date) desc nulls last limit 500`;
  // Staff see what the AI has already read (or why it couldn't), to pick notices that are ready.
  return rows.map((r) => {
    const a = r["award_extract"] as AwardReading | null;
    const winners = a?.found && Array.isArray(a.winners) ? a.winners : [];
    return { ...toTender(r), ai_winners: winners.map((w) => w.name).slice(0, 3), ai_winner_count: winners.length, ai_read: !!a?.found,
      ai_pending: !!r["award_pending"], ai_error: winners.length ? null : ((r["award_error"] as string | null) ?? null) };
  });
});

export const getAwardNotice = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/auth.server");
    const { db } = await import("@/server/db.server");
    await requireUser("superadmin", "ministry_admin");
    const [r] = await db()`select e.*, e.notice_date::text as notice_date_s, p.tender_id as tracked_by
      from external_tenders e left join projects p on p.source_url = e.source_key where e.id = ${data.id}`;
    return r ? { ...toTender(r), reading: (r["award_extract"] as AwardReading | null) ?? null } : null;
  });

/** What the AI read from an award notice PDF, with the app's own cross-checks. Staff-only until saved to a project. */
export type AwardReading = AwardSummary & { document_name: string; pdf_url: string; model: string; read_at: string };

export const readAward = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: z.string().uuid(), force: z.boolean().default(false) }).parse(d))
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/auth.server");
    const user = await requireUser("superadmin", "ministry_admin");
    const { readAwardNotice } = await import("@/server/award-reader.server");
    return readAwardNotice(data.id, user.id, data.force);
  });

const winnerInput = z.object({ name: z.string().trim().min(2, "Every winner needs a name.").max(200), amount_nad: z.number().min(0).max(1e13).nullable() });

/** Staff confirm the winners (usually as read by the AI, corrected where needed) and make them public. */
export const publishAward = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({
    id: z.string().uuid(),
    winners: z.array(winnerInput).min(1, "Add at least one winner.").max(100),
    total_nad: z.number().min(0).max(1e13).nullable(),
    includes_vat: z.boolean(),
    notice_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  }).parse(d))
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/auth.server");
    const { db } = await import("@/server/db.server");
    const user = await requireUser("superadmin", "ministry_admin");
    const sql = db();
    const [n] = await sql`select status, award_extract from external_tenders where id = ${data.id}`;
    if (!n) throw new Error("That award notice wasn't found.");
    if (n["status"] !== "awarded") throw new Error("This tender hasn't been awarded yet.");
    const a = n["award_extract"] as AwardReading | null;
    const award: PublishedAward = {
      winners: data.winners, total_nad: data.total_nad, includes_vat: data.includes_vat, notice_date: data.notice_date,
      document_name: a?.document_name ?? null, pdf_url: a?.pdf_url ?? null, ai_assisted: !!a?.found, published_at: new Date().toISOString(),
    };
    await sql`update external_tenders set award_published = ${JSON.stringify(award)}, award_published_by = ${user.id} where id = ${data.id}`;
    return award;
  });

export const unpublishAward = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/auth.server");
    const { db } = await import("@/server/db.server");
    await requireUser("superadmin", "ministry_admin");
    await db()`update external_tenders set award_published = null, award_published_by = null where id = ${data.id}`;
    return { ok: true };
  });

// ---------- superadmin ----------

export const importTendersNow = createServerFn({ method: "POST" }).handler(async () => {
  const { requireUser } = await import("@/server/auth.server");
  await requireUser("superadmin");
  const { importCpbn } = await import("@/server/tender-import.server");
  return importCpbn("button");
});

export const listImports = createServerFn({ method: "GET" }).handler(async () => {
  const { requireUser } = await import("@/server/auth.server");
  const { db } = await import("@/server/db.server");
  await requireUser("superadmin");
  const sql = db();
  const [runs, tenders] = await Promise.all([
    sql`select * from import_runs order by started_at desc limit 20`,
    sql`select *, notice_date::text as notice_date_s from external_tenders order by last_seen_at desc, coalesce(closes_at, notice_date::timestamptz) desc nulls last limit 400`,
  ]);
  return {
    runs: runs.map((r): ImportRun => ({ id: Number(r["id"]), triggered_by: r["triggered_by"], started_at: new Date(r["started_at"]).toISOString(), ok: r["ok"],
      found: r["found"], added: r["added"], updated: r["updated"], error: r["error"] })),
    tenders: tenders.map(toTender),
  };
});

export const setTenderHidden = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: z.string().uuid(), hidden: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const { requireUser } = await import("@/server/auth.server");
    const { db } = await import("@/server/db.server");
    await requireUser("superadmin");
    await db()`update external_tenders set hidden = ${data.hidden} where id = ${data.id}`;
    return { ok: true };
  });
