import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type ExternalTender = {
  id: string; source: "cpbn"; source_key: string; reference: string | null; title: string;
  closes_at: string | null; notice_date: string | null; status: "open" | "awarded"; documents: string[];
  hidden: boolean; first_seen_at: string;
};
export type ImportRun = { id: number; triggered_by: string; started_at: string; ok: boolean; found: number; added: number; updated: number; error: string | null };

const toTender = (r: Record<string, unknown>): ExternalTender => ({
  id: r["id"] as string, source: "cpbn", source_key: r["source_key"] as string, reference: (r["reference"] as string | null) ?? null, title: r["title"] as string,
  closes_at: r["closes_at"] ? new Date(r["closes_at"] as string).toISOString() : null, notice_date: (r["notice_date_s"] as string | null) ?? null,
  status: r["status"] as "open" | "awarded", documents: (r["documents"] as string[]) ?? [], hidden: !!r["hidden"],
  first_seen_at: new Date(r["first_seen_at"] as string).toISOString(),
});

/** Public: tenders still open for bids, the latest award notices, and when the list was last refreshed. */
export const listOfficialTenders = createServerFn({ method: "GET" }).handler(async () => {
  const { hasDatabase, db } = await import("@/server/db.server");
  if (!hasDatabase()) return { open: [] as ExternalTender[], awards: [] as ExternalTender[], lastImport: null as string | null };
  const sql = db();
  const [open, awards, [last]] = await Promise.all([
    sql`select *, notice_date::text as notice_date_s from external_tenders where not hidden and status = 'open' and closes_at > now() order by closes_at limit 200`,
    sql`select *, notice_date::text as notice_date_s from external_tenders where not hidden and status = 'awarded'
        order by coalesce(notice_date, closes_at::date) desc nulls last, first_seen_at desc limit 30`,
    sql`select max(started_at) as at from import_runs where ok`,
  ]);
  return { open: open.map(toTender), awards: awards.map(toTender), lastImport: last?.["at"] ? new Date(last["at"]).toISOString() : null };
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
