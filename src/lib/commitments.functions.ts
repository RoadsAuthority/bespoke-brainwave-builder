import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { RATINGS } from "./data";
import { canManage } from "./auth-types";
import { parseQuarter, quarterOf } from "./commitments";
import { checkPhotoData, photoInput, MAX_PHOTOS } from "./report-validation";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2027-03-31.");
const num = z.number().finite("Enter a number.");
const text = (max: number) => z.string().trim().max(max);

export const commitmentInput = z.object({
  /** null when creating */
  id: z.string().uuid().nullable(),
  vote_id: z.string().min(1, "Choose a ministry."),
  ndp_goal: text(200),
  title: text(200).min(3, "Enter what was promised."),
  indicator: text(200).min(1, "Say what is counted, e.g. Boreholes equipped."),
  unit: text(40),
  baseline: num, target: num,
  start_date: date, due_date: date,
  responsible_official: text(200),
  tender_ids: z.array(z.string().max(60)).max(20),
})
  .refine((c) => c.due_date > c.start_date, { message: "The deadline must be after the start date.", path: ["due_date"] })
  .refine((c) => c.target !== c.baseline, { message: "The target must differ from the starting value.", path: ["target"] });
export type CommitmentInput = z.infer<typeof commitmentInput>;

export const saveCommitment = createServerFn({ method: "POST" })
  .validator((d: unknown) => commitmentInput.parse(d))
  .handler(async ({ data: c }) => {
    const { db } = await import("@/server/db.server");
    const { requireUser } = await import("@/server/auth.server");
    const user = await requireUser("superadmin", "ministry_admin");
    const sql = db();
    const voteId = user.role === "ministry_admin" ? user.vote_id! : c.vote_id;
    if (c.id) {
      const [existing] = await sql`select vote_id from commitments where id = ${c.id}`;
      if (!existing) throw new Error("That commitment no longer exists.");
      if (!canManage(user, existing["vote_id"])) throw new Error("You can only edit your ministry's commitments.");
    }
    const [ministry] = await sql`select 1 from ministries where vote_id = ${voteId}`;
    if (!ministry) throw new Error("Choose a ministry.");
    const ids = [...new Set(c.tender_ids)];
    if (ids.length) {
      const found = await sql`select tender_id from projects where tender_id = any(${ids}) and vote_id = ${voteId}`;
      if (found.length !== ids.length) throw new Error("Linked projects must belong to the same ministry.");
    }
    if (c.id) {
      await sql`update commitments set vote_id = ${voteId}, ndp_goal = ${c.ndp_goal}, title = ${c.title}, indicator = ${c.indicator}, unit = ${c.unit},
        baseline = ${c.baseline}, target = ${c.target}, start_date = ${c.start_date}, due_date = ${c.due_date},
        responsible_official = ${c.responsible_official}, tender_ids = ${ids} where id = ${c.id}`;
      return { id: c.id };
    }
    const [row] = await sql`insert into commitments (vote_id, ndp_goal, title, indicator, unit, baseline, target, start_date, due_date, responsible_official, tender_ids, created_by)
      values (${voteId}, ${c.ndp_goal}, ${c.title}, ${c.indicator}, ${c.unit}, ${c.baseline}, ${c.target}, ${c.start_date}, ${c.due_date},
        ${c.responsible_official}, ${ids}, ${user.id}) returning id`;
    return { id: row!["id"] as string };
  });

export const deleteCommitment = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { db } = await import("@/server/db.server");
    const { requireUser } = await import("@/server/auth.server");
    const user = await requireUser("superadmin", "ministry_admin");
    const [existing] = await db()`select vote_id from commitments where id = ${data.id}`;
    if (!existing || !canManage(user, existing["vote_id"])) throw new Error("You can only delete your ministry's commitments.");
    await db()`delete from commitments where id = ${data.id}`;
    return { ok: true };
  });

export const quarterlyInput = z.object({
  commitment_id: z.string().uuid(),
  quarter: z.string().refine((q) => parseQuarter(q) !== null, "Choose a quarter."),
  rating: z.enum(RATINGS),
  actual_value: num,
  narrative: text(2000).min(1, "Explain the rating in a sentence or two."),
  photos: z.array(photoInput).max(MAX_PHOTOS, `Add at most ${MAX_PHOTOS} photos.`),
});

export const submitQuarterlyReport = createServerFn({ method: "POST" })
  .validator((d: unknown) => quarterlyInput.parse(d))
  .handler(async ({ data: r }) => {
    const { db } = await import("@/server/db.server");
    const { requireUser } = await import("@/server/auth.server");
    const user = await requireUser("superadmin", "ministry_admin");
    const sql = db();
    const [c] = await sql`select vote_id, start_date::text as start_s, due_date::text as due_s from commitments where id = ${r.commitment_id}`;
    if (!c) throw new Error("That commitment no longer exists.");
    if (!canManage(user, c["vote_id"])) throw new Error("Only the responsible ministry can report on this commitment.");
    const first = quarterOf(new Date(`${c["start_s"]}T00:00:00Z`)), last = quarterOf(new Date(`${c["due_s"]}T00:00:00Z`));
    if (r.quarter < first || r.quarter > last) throw new Error("That quarter is outside this commitment's timeline.");
    if (parseQuarter(r.quarter)!.start > new Date()) throw new Error("You can't report on a quarter that hasn't started.");
    for (const p of r.photos) { const issue = checkPhotoData(p.mime, p.data); if (issue) throw new Error(issue); }

    const [existing] = await sql`select id from quarterly_reports where commitment_id = ${r.commitment_id} and quarter = ${r.quarter}`;
    const id: string = existing?.["id"] ?? crypto.randomUUID();
    await sql.transaction([
      existing
        ? sql`update quarterly_reports set rating = ${r.rating}, actual_value = ${r.actual_value}, narrative = ${r.narrative}, user_id = ${user.id}, edited_at = now() where id = ${id}`
        : sql`insert into quarterly_reports (id, commitment_id, quarter, rating, actual_value, narrative, user_id)
              values (${id}, ${r.commitment_id}, ${r.quarter}, ${r.rating}, ${r.actual_value}, ${r.narrative}, ${user.id})`,
      ...r.photos.map((p) => sql`insert into photos (report_id, mime, data) values (${id}, ${p.mime}, decode(${p.data}, 'base64'))`),
    ]);
    return { id, edited: !!existing };
  });
