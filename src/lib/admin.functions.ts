import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { REGIONS, SKILLS, STATUSES } from "./data";
import { canManage, type Role } from "./auth-types";

const money = z.number().int("Use whole N$ amounts.").min(0).max(10_000_000_000_000);
const count = z.number().int().min(0).max(1_000_000);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-31.");
const text = (max: number) => z.string().trim().max(max);

const entryId = z.string().regex(/^[\w-]{1,60}$/).optional();
export const openingInput = z.object({ id: entryId, role: text(100).min(1, "Every job needs a role."), skill: z.enum(SKILLS), count: z.number().int().min(1).max(10_000), requirement: text(300) });
export const subcontractInput = z.object({ id: entryId, package: text(150).min(1, "Every subcontract needs a name."), value_nad: money, closes: date, youth_reserved: z.boolean() });

export const projectInput = z.object({
  /** null when creating a new project */
  original_tender_id: z.string().max(60).nullable(),
  tender_id: text(60).min(2, "Enter the tender number."),
  vote_id: z.string().min(1, "Choose a ministry."),
  title: text(200).min(3, "Enter a project title."),
  region: z.enum(REGIONS),
  procuring_entity: text(120),
  method: text(120),
  contractor_id: z.string().max(40),
  new_contractor: text(200),
  budgeted_nad: money, awarded_nad: money, paid_to_date_nad: money,
  physical_progress_pct: z.number().int().min(0).max(100),
  status: z.enum(STATUSES),
  local_jobs_promised: count, workers_counted: count, local_counted: count, youth_counted: count,
  counted_on: z.union([date, z.literal("")]),
  starts_on: z.union([date, z.literal("")]),
  due_on: z.union([date, z.literal("")]),
  /** The official award notice (e.g. its CPBN page) this project tracks */
  source_url: z.union([z.string().trim().max(500).regex(/^https:\/\/\S+$/, "The notice link must start with https://"), z.literal("")]),
  openings: z.array(openingInput).max(30),
  subcontracts: z.array(subcontractInput).max(30),
}).refine((p) => p.local_counted <= p.workers_counted && p.youth_counted <= p.workers_counted, { message: "Local and youth workers can't exceed total workers counted.", path: ["workers_counted"] })
  .refine((p) => !p.starts_on || !p.due_on || p.due_on >= p.starts_on, { message: "The contract end date can't be before its start date.", path: ["due_on"] });
export type ProjectInput = z.infer<typeof projectInput>;

const pgCode = (e: unknown) => (e as { code?: string }).code;

export const saveProject = createServerFn({ method: "POST" })
  .validator((d: unknown) => projectInput.parse(d))
  .handler(async ({ data: p }) => {
    const { db } = await import("@/server/db.server");
    const { requireUser } = await import("@/server/auth.server");
    const user = await requireUser("superadmin", "ministry_admin");
    const sql = db();
    // Ministry admins can only file projects under their own ministry.
    const voteId = user.role === "ministry_admin" ? user.vote_id! : p.vote_id;
    if (p.original_tender_id) {
      const [existing] = await sql`select vote_id from projects where tender_id = ${p.original_tender_id}`;
      if (!existing) throw new Error("That project no longer exists.");
      if (!canManage(user, existing["vote_id"])) throw new Error("You can only edit your ministry's projects.");
    }
    const [ministry] = await sql`select 1 from ministries where vote_id = ${voteId}`;
    if (!ministry) throw new Error("Choose a ministry.");

    let contractorId: string | null = p.contractor_id || null;
    if (p.new_contractor) {
      const [found] = await sql`select contractor_id from contractors where lower(company_name) = lower(${p.new_contractor})`;
      contractorId = found?.["contractor_id"] ?? `C-${crypto.randomUUID().slice(0, 8)}`;
      if (!found) await sql`insert into contractors (contractor_id, company_name) values (${contractorId}, ${p.new_contractor})`;
    } else if (contractorId) {
      const [found] = await sql`select 1 from contractors where contractor_id = ${contractorId}`;
      if (!found) throw new Error("Choose a contractor from the list or type a new company name.");
    }

    // Keep each entry's id (quotes and applications point at it); give new or duplicated entries a fresh one.
    const withIds = <T extends { id?: string | undefined }>(list: T[]) => {
      const seen = new Set<string>();
      return list.map((e) => { const id = e.id && !seen.has(e.id) ? e.id : crypto.randomUUID(); seen.add(id); return { ...e, id }; });
    };
    const openings = JSON.stringify(withIds(p.openings)), subcontracts = JSON.stringify(withIds(p.subcontracts)), countedOn = p.counted_on || null;
    const startsOn = p.starts_on || null, dueOn = p.due_on || null, sourceUrl = p.source_url || null;
    try {
      if (p.original_tender_id) {
        await sql`update projects set tender_id = ${p.tender_id}, vote_id = ${voteId}, contractor_id = ${contractorId}, title = ${p.title}, region = ${p.region},
          procuring_entity = ${p.procuring_entity}, method = ${p.method}, budgeted_nad = ${p.budgeted_nad}, awarded_nad = ${p.awarded_nad},
          paid_to_date_nad = ${p.paid_to_date_nad}, physical_progress_pct = ${p.physical_progress_pct}, status = ${p.status},
          local_jobs_promised = ${p.local_jobs_promised}, workers_counted = ${p.workers_counted}, local_counted = ${p.local_counted},
          youth_counted = ${p.youth_counted}, counted_on = ${countedOn}, openings = ${openings}, subcontracts = ${subcontracts},
          starts_on = ${startsOn}, due_on = ${dueOn}, source_url = ${sourceUrl}, updated_at = now()
          where tender_id = ${p.original_tender_id}`;
      } else {
        await sql`insert into projects (tender_id, vote_id, contractor_id, title, region, procuring_entity, method, budgeted_nad, awarded_nad, paid_to_date_nad,
            physical_progress_pct, status, local_jobs_promised, workers_counted, local_counted, youth_counted, counted_on, openings, subcontracts,
            starts_on, due_on, source_url, created_by)
          values (${p.tender_id}, ${voteId}, ${contractorId}, ${p.title}, ${p.region}, ${p.procuring_entity}, ${p.method}, ${p.budgeted_nad}, ${p.awarded_nad},
            ${p.paid_to_date_nad}, ${p.physical_progress_pct}, ${p.status}, ${p.local_jobs_promised}, ${p.workers_counted}, ${p.local_counted},
            ${p.youth_counted}, ${countedOn}, ${openings}, ${subcontracts}, ${startsOn}, ${dueOn}, ${sourceUrl}, ${user.id})`;
      }
    } catch (e) {
      if (pgCode(e) === "23505") throw new Error((e as { constraint?: string }).constraint === "projects_source_url_idx"
        ? "Another project already tracks this award notice." : "A project with this tender number already exists.");
      throw e;
    }
    return { tender_id: p.tender_id };
  });

export const deleteProject = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ tender_id: z.string().max(60) }).parse(d))
  .handler(async ({ data }) => {
    const { db } = await import("@/server/db.server");
    const { requireUser } = await import("@/server/auth.server");
    const user = await requireUser("superadmin", "ministry_admin");
    const [existing] = await db()`select vote_id from projects where tender_id = ${data.tender_id}`;
    if (!existing || !canManage(user, existing["vote_id"])) throw new Error("You can only delete your ministry's projects.");
    await db()`delete from projects where tender_id = ${data.tender_id}`;
    return { ok: true };
  });

export const ministryInput = z.object({
  original_vote_id: z.string().max(20).nullable(),
  vote_id: z.string().trim().regex(/^[A-Za-z0-9-]{1,20}$/, "Vote numbers use letters, digits and dashes, e.g. V21."),
  name: text(200).min(2, "Enter the ministry name."),
  accounting_officer: text(200), sector: text(100), fiscal_year: text(20).min(4),
  allocated_nad: money, spent_nad: money,
  achievements: z.array(text(200).min(1)).max(20),
});
export type MinistryInput = z.infer<typeof ministryInput>;

export const saveMinistry = createServerFn({ method: "POST" })
  .validator((d: unknown) => ministryInput.parse(d))
  .handler(async ({ data: m }) => {
    const { db } = await import("@/server/db.server");
    const { requireUser } = await import("@/server/auth.server");
    const user = await requireUser("superadmin", "ministry_admin");
    const sql = db();
    try {
      if (m.original_vote_id) {
        if (!canManage(user, m.original_vote_id)) throw new Error("You can only edit your own ministry.");
        const voteId = user.role === "superadmin" ? m.vote_id : m.original_vote_id; // only superadmins renumber votes
        await sql`update ministries set vote_id = ${voteId}, name = ${m.name}, accounting_officer = ${m.accounting_officer}, sector = ${m.sector},
          fiscal_year = ${m.fiscal_year}, allocated_nad = ${m.allocated_nad}, spent_nad = ${m.spent_nad}, achievements = ${m.achievements}
          where vote_id = ${m.original_vote_id}`;
      } else {
        if (user.role !== "superadmin") throw new Error("Only superadmins can add ministries.");
        await sql`insert into ministries (vote_id, name, accounting_officer, sector, fiscal_year, allocated_nad, spent_nad, achievements)
          values (${m.vote_id}, ${m.name}, ${m.accounting_officer}, ${m.sector}, ${m.fiscal_year}, ${m.allocated_nad}, ${m.spent_nad}, ${m.achievements})`;
      }
    } catch (e) {
      if (pgCode(e) === "23505") throw new Error("That vote number is already used by another ministry.");
      throw e;
    }
    return { ok: true };
  });

export type AdminUser = { id: string; email: string; name: string; role: Role; vote_id: string | null; created_at: string };

export const listUsers = createServerFn({ method: "GET" }).handler(async (): Promise<AdminUser[]> => {
  const { db } = await import("@/server/db.server");
  const { requireUser } = await import("@/server/auth.server");
  await requireUser("superadmin");
  const rows = await db()`select id, email, name, role, vote_id, created_at from users order by (role = 'citizen'), created_at desc limit 500`;
  return rows.map((r) => ({ ...(r as AdminUser), created_at: new Date(r["created_at"]).toISOString() }));
});

const roleInput = z.enum(["superadmin", "ministry_admin", "citizen"]);
const withMinistry = <T extends { role: Role; vote_id: string | null }>(s: z.ZodType<T>) =>
  s.refine((u) => u.role !== "ministry_admin" || !!u.vote_id, { message: "Choose the ministry this admin works for.", path: ["vote_id"] });

export const createStaffUser = createServerFn({ method: "POST" })
  .validator((d: unknown) => withMinistry(z.object({
    email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(200),
    name: text(100).min(1, "Enter a name."),
    role: roleInput, vote_id: z.string().max(20).nullable(),
    password: z.string().min(10, "Temporary password needs at least 10 characters.").max(200),
  })).parse(d))
  .handler(async ({ data }) => {
    const { db } = await import("@/server/db.server");
    const { requireUser } = await import("@/server/auth.server");
    const { hashPassword } = await import("@/server/password");
    await requireUser("superadmin");
    try {
      await db()`insert into users (email, name, password_hash, role, vote_id)
        values (${data.email}, ${data.name}, ${await hashPassword(data.password)}, ${data.role}, ${data.role === "ministry_admin" ? data.vote_id : null})`;
    } catch (e) {
      if (pgCode(e) === "23505") throw new Error("An account with this email already exists. Change its role instead.");
      throw e;
    }
    return { ok: true };
  });

export const setUserRole = createServerFn({ method: "POST" })
  .validator((d: unknown) => withMinistry(z.object({ id: z.string().uuid(), role: roleInput, vote_id: z.string().max(20).nullable() })).parse(d))
  .handler(async ({ data }) => {
    const { db } = await import("@/server/db.server");
    const { requireUser } = await import("@/server/auth.server");
    const me = await requireUser("superadmin");
    if (data.id === me.id && data.role !== "superadmin") throw new Error("You can't remove your own superadmin role.");
    await db()`update users set role = ${data.role}, vote_id = ${data.role === "ministry_admin" ? data.vote_id : null} where id = ${data.id}`;
    return { ok: true };
  });
