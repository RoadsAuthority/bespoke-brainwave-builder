import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { READINESS, type Opening, type Subcontract } from "./data";
import { canManage } from "./auth-types";
import { PHONE_RE, isClosed, isDecided, type ApplicationStatus, type QuoteStatus } from "./bids";

const text = (max: number) => z.string().trim().max(max);
const phone = z.string().trim().regex(PHONE_RE, "Enter a phone number we can call, e.g. 081 234 5678.");
const MAX_PER_DAY = 20;

export const quoteInput = z.object({
  tender_id: z.string().min(1).max(60),
  subcontract_id: z.string().min(1).max(60),
  business_name: text(200).min(2, "Enter your business name."),
  registration_no: text(60),
  youth_owned: z.boolean(),
  phone,
  price_nad: z.number().int("Use a whole N$ amount.").min(1, "Enter your price.").max(10_000_000_000),
  offer: text(2000).min(10, "Say what you'll deliver, and by when (at least a sentence)."),
  documents_held: z.array(z.enum(READINESS.map((r) => r.id) as [string, ...string[]])).max(READINESS.length),
});
export type QuoteInput = z.infer<typeof quoteInput>;

export const applicationInput = z.object({
  tender_id: z.string().min(1).max(60),
  opening_id: z.string().min(1).max(60),
  full_name: text(120).min(2, "Enter your name."),
  phone,
  town: text(100),
  youth: z.boolean(),
  experience: text(2000),
});
export type ApplicationInput = z.infer<typeof applicationInput>;

async function project(tenderId: string) {
  const { db } = await import("@/server/db.server");
  const [p] = await db()`select vote_id, title, openings, subcontracts from projects where tender_id = ${tenderId}`;
  if (!p) throw new Error("That project no longer exists.");
  return p as { vote_id: string; title: string; openings: Opening[]; subcontracts: Subcontract[] };
}

async function checkDailyLimit(userId: string) {
  const { db } = await import("@/server/db.server");
  const [r] = await db()`select (select count(*) from subcontract_quotes where user_id = ${userId} and updated_at > now() - interval '1 day')
    + (select count(*) from job_applications where user_id = ${userId} and updated_at > now() - interval '1 day') as n`;
  if (Number(r?.["n"] ?? 0) >= MAX_PER_DAY) throw new Error("You've sent a lot of bids today. Try again tomorrow.");
}

// ---------- citizens ----------

export const submitQuote = createServerFn({ method: "POST" })
  .validator((d: unknown) => quoteInput.parse(d))
  .handler(async ({ data: q }) => {
    const { db } = await import("@/server/db.server");
    const { requireUser } = await import("@/server/auth.server");
    const user = await requireUser();
    const p = await project(q.tender_id);
    if (canManage(user, p.vote_id)) throw new Error("Staff of the responsible ministry can't bid on its work.");
    const sub = p.subcontracts.find((s) => s.id === q.subcontract_id);
    if (!sub) throw new Error("This subcontract is no longer listed.");
    if (isClosed(sub.closes, new Date())) throw new Error("Quotes for this subcontract have closed.");
    if (sub.youth_reserved && !q.youth_owned) throw new Error("This subcontract is reserved for youth-owned businesses.");
    await checkDailyLimit(user.id);
    const sql = db();
    const [existing] = await sql`select id, status from subcontract_quotes where subcontract_id = ${q.subcontract_id} and user_id = ${user.id}`;
    if (existing && isDecided(existing["status"])) throw new Error("A decision has already been made on your quote, so it can't be changed.");
    const docs = [...new Set(q.documents_held)];
    if (existing) {
      await sql`update subcontract_quotes set business_name = ${q.business_name}, registration_no = ${q.registration_no}, youth_owned = ${q.youth_owned},
        phone = ${q.phone}, price_nad = ${q.price_nad}, offer = ${q.offer}, documents_held = ${docs}, status = 'submitted', updated_at = now()
        where id = ${existing["id"]}`;
      return { id: existing["id"] as string, updated: true };
    }
    const [row] = await sql`insert into subcontract_quotes (tender_id, subcontract_id, user_id, business_name, registration_no, youth_owned, phone, price_nad, offer, documents_held)
      values (${q.tender_id}, ${q.subcontract_id}, ${user.id}, ${q.business_name}, ${q.registration_no}, ${q.youth_owned}, ${q.phone}, ${q.price_nad}, ${q.offer}, ${docs}) returning id`;
    return { id: row!["id"] as string, updated: false };
  });

export const submitApplication = createServerFn({ method: "POST" })
  .validator((d: unknown) => applicationInput.parse(d))
  .handler(async ({ data: a }) => {
    const { db } = await import("@/server/db.server");
    const { requireUser } = await import("@/server/auth.server");
    const user = await requireUser();
    const p = await project(a.tender_id);
    if (!p.openings.some((o) => o.id === a.opening_id)) throw new Error("This job is no longer listed.");
    await checkDailyLimit(user.id);
    const sql = db();
    const [existing] = await sql`select id, status from job_applications where opening_id = ${a.opening_id} and user_id = ${user.id}`;
    if (existing && isDecided(existing["status"])) throw new Error("A decision has already been made on your application, so it can't be changed.");
    if (existing) {
      await sql`update job_applications set full_name = ${a.full_name}, phone = ${a.phone}, town = ${a.town}, youth = ${a.youth},
        experience = ${a.experience}, status = 'submitted', updated_at = now() where id = ${existing["id"]}`;
      return { id: existing["id"] as string, updated: true };
    }
    const [row] = await sql`insert into job_applications (tender_id, opening_id, user_id, full_name, phone, town, youth, experience)
      values (${a.tender_id}, ${a.opening_id}, ${user.id}, ${a.full_name}, ${a.phone}, ${a.town}, ${a.youth}, ${a.experience}) returning id`;
    return { id: row!["id"] as string, updated: false };
  });

export const withdrawBid = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ kind: z.enum(["quote", "application"]), id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { db } = await import("@/server/db.server");
    const { requireUser } = await import("@/server/auth.server");
    const user = await requireUser();
    const sql = db();
    const rows = data.kind === "quote"
      ? await sql`update subcontract_quotes set status = 'withdrawn', updated_at = now() where id = ${data.id} and user_id = ${user.id} and status in ('submitted', 'shortlisted') returning id`
      : await sql`update job_applications set status = 'withdrawn', updated_at = now() where id = ${data.id} and user_id = ${user.id} and status in ('submitted', 'shortlisted') returning id`;
    if (!rows.length) throw new Error("This can no longer be withdrawn.");
    return { ok: true };
  });

export type MyQuote = { id: string; tender_id: string; subcontract_id: string; business_name: string; registration_no: string; youth_owned: boolean;
  phone: string; price_nad: number; offer: string; documents_held: string[]; status: QuoteStatus; updated_at: string };
export type MyApplication = { id: string; tender_id: string; opening_id: string; full_name: string; phone: string; town: string; youth: boolean;
  experience: string; status: ApplicationStatus; updated_at: string };

/** The signed-in person's own quotes and applications (empty when signed out). */
export const listMyBids = createServerFn({ method: "GET" }).handler(async (): Promise<{ quotes: MyQuote[]; applications: MyApplication[] }> => {
  const { db } = await import("@/server/db.server");
  const { currentUser } = await import("@/server/auth.server");
  const user = await currentUser();
  if (!user) return { quotes: [], applications: [] };
  const sql = db();
  const [q, a] = await Promise.all([
    sql`select * from subcontract_quotes where user_id = ${user.id} order by updated_at desc`,
    sql`select * from job_applications where user_id = ${user.id} order by updated_at desc`,
  ]);
  return {
    quotes: q.map((r) => ({ id: r["id"], tender_id: r["tender_id"], subcontract_id: r["subcontract_id"], business_name: r["business_name"], registration_no: r["registration_no"],
      youth_owned: r["youth_owned"], phone: r["phone"], price_nad: Number(r["price_nad"]), offer: r["offer"], documents_held: r["documents_held"] ?? [],
      status: r["status"], updated_at: new Date(r["updated_at"]).toISOString() })),
    applications: a.map((r) => ({ id: r["id"], tender_id: r["tender_id"], opening_id: r["opening_id"], full_name: r["full_name"], phone: r["phone"], town: r["town"],
      youth: r["youth"], experience: r["experience"], status: r["status"], updated_at: new Date(r["updated_at"]).toISOString() })),
  };
});

// ---------- staff ----------

export type StaffQuote = MyQuote & { bidder_email: string };
export type StaffApplication = MyApplication & { applicant_email: string };

/** Quotes and applications on projects the signed-in staff member manages. Contains personal details. */
export const listBidsForStaff = createServerFn({ method: "GET" }).handler(async (): Promise<{ quotes: StaffQuote[]; applications: StaffApplication[] }> => {
  const { db } = await import("@/server/db.server");
  const { requireUser } = await import("@/server/auth.server");
  const user = await requireUser("superadmin", "ministry_admin");
  const vote = user.role === "superadmin" ? null : user.vote_id;
  const sql = db();
  const [q, a] = await Promise.all([
    sql`select b.*, u.email from subcontract_quotes b join projects p on p.tender_id = b.tender_id join users u on u.id = b.user_id
        where (${vote}::text is null or p.vote_id = ${vote}::text) order by b.created_at desc limit 2000`,
    sql`select b.*, u.email from job_applications b join projects p on p.tender_id = b.tender_id join users u on u.id = b.user_id
        where (${vote}::text is null or p.vote_id = ${vote}::text) order by b.created_at desc limit 2000`,
  ]);
  return {
    quotes: q.map((r) => ({ id: r["id"], tender_id: r["tender_id"], subcontract_id: r["subcontract_id"], business_name: r["business_name"], registration_no: r["registration_no"],
      youth_owned: r["youth_owned"], phone: r["phone"], price_nad: Number(r["price_nad"]), offer: r["offer"], documents_held: r["documents_held"] ?? [],
      status: r["status"], updated_at: new Date(r["updated_at"]).toISOString(), bidder_email: r["email"] })),
    applications: a.map((r) => ({ id: r["id"], tender_id: r["tender_id"], opening_id: r["opening_id"], full_name: r["full_name"], phone: r["phone"], town: r["town"],
      youth: r["youth"], experience: r["experience"], status: r["status"], updated_at: new Date(r["updated_at"]).toISOString(), applicant_email: r["email"] })),
  };
});

async function requireBidManager(table: "subcontract_quotes" | "job_applications", id: string) {
  const { db } = await import("@/server/db.server");
  const { requireUser } = await import("@/server/auth.server");
  const user = await requireUser("superadmin", "ministry_admin");
  const sql = db();
  const [r] = table === "subcontract_quotes"
    ? await sql`select b.status, b.subcontract_id as entry, p.vote_id from subcontract_quotes b join projects p on p.tender_id = b.tender_id where b.id = ${id}`
    : await sql`select b.status, b.opening_id as entry, p.vote_id from job_applications b join projects p on p.tender_id = b.tender_id where b.id = ${id}`;
  if (!r) throw new Error("That bid no longer exists.");
  if (!canManage(user, r["vote_id"])) throw new Error("Only the responsible ministry can decide on this.");
  if (r["status"] === "withdrawn") throw new Error("The bidder withdrew this.");
  return { sql, entry: r["entry"] as string };
}

export const setQuoteStatus = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: z.string().uuid(), status: z.enum(["submitted", "shortlisted", "awarded", "not_selected"]) }).parse(d))
  .handler(async ({ data }) => {
    const { sql, entry } = await requireBidManager("subcontract_quotes", data.id);
    if (data.status === "awarded") {
      // One winner per subcontract: everyone else still in the running is told they weren't selected.
      await sql.transaction([
        sql`update subcontract_quotes set status = 'not_selected', updated_at = now() where subcontract_id = ${entry} and id <> ${data.id} and status in ('submitted', 'shortlisted', 'awarded')`,
        sql`update subcontract_quotes set status = 'awarded', updated_at = now() where id = ${data.id}`,
      ]);
    } else {
      await sql`update subcontract_quotes set status = ${data.status}, updated_at = now() where id = ${data.id}`;
    }
    return { ok: true };
  });

export const setApplicationStatus = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: z.string().uuid(), status: z.enum(["submitted", "shortlisted", "hired", "not_selected"]) }).parse(d))
  .handler(async ({ data }) => {
    const { sql } = await requireBidManager("job_applications", data.id);
    await sql`update job_applications set status = ${data.status}, updated_at = now() where id = ${data.id}`;
    return { ok: true };
  });
