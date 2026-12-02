import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { OBS, OFFICIAL_UPDATES } from "./data";
import { canManage, isStaff } from "./auth-types";
import { checkPhotoData, updateInput } from "./report-validation";

export type ProgressUpdate = {
  id: string; tender_id: string; kind: "official" | "citizen"; observation_status: string; progress_pct: number | null;
  comment: string; gps: string | null; hidden: boolean; created_at: string; photo_ids: string[];
  /** Only filled for staff in moderation views; the public never sees who reported. */
  author: string | null;
};

const MAX_UPDATES_PER_DAY = 20;

const listInput = z.object({ tender_id: z.string().max(60).optional(), moderation: z.boolean().optional() });

export const listUpdates = createServerFn({ method: "GET" })
  .validator((d: unknown) => listInput.parse(d ?? {}))
  .handler(async ({ data }): Promise<ProgressUpdate[]> => {
    const { db, hasDatabase } = await import("@/server/db.server");
    if (!hasDatabase()) return [];
    const { currentUser } = await import("@/server/auth.server");
    const user = data.moderation ? await currentUser() : null;
    if (data.moderation && !isStaff(user)) throw new Error("You don't have permission to do that.");
    const tid = data.tender_id ?? null;
    // Moderation: superadmin sees everything, ministry admins see their own ministry's projects (hidden included).
    const scope = !user ? "public" : user.role === "superadmin" ? "all" : "ministry";
    const vote = user?.vote_id ?? null;
    const rows = await db()`
      select u.id, u.tender_id, u.kind, u.observation_status, u.progress_pct, u.comment, u.gps, u.hidden, u.created_at,
        case when ${scope} = 'public' then null else a.name || ' <' || a.email || '>' end as author,
        coalesce(array_agg(p.id order by p.created_at) filter (where p.id is not null), '{}') as photo_ids
      from progress_updates u
      join projects pr on pr.tender_id = u.tender_id
      left join users a on a.id = u.user_id
      left join photos p on p.update_id = u.id
      where (${tid}::text is null or u.tender_id = ${tid})
        and (case ${scope} when 'public' then not u.hidden when 'all' then true else pr.vote_id = ${vote} end)
      group by u.id, a.name, a.email
      order by u.created_at desc
      limit 100`;
    return rows.map((r) => ({ ...(r as ProgressUpdate), created_at: new Date(r["created_at"]).toISOString() }));
  });

export const submitUpdate = createServerFn({ method: "POST" })
  .validator((d: unknown) => updateInput.parse(d))
  .handler(async ({ data }) => {
    const { db } = await import("@/server/db.server");
    const { requireUser } = await import("@/server/auth.server");
    const user = await requireUser();
    const sql = db();
    const [project] = await sql`select vote_id from projects where tender_id = ${data.tender_id}`;
    if (!project) throw new Error("That project no longer exists.");
    const official = canManage(user, project["vote_id"]);
    if (!(official ? OFFICIAL_UPDATES : OBS).includes(data.observation_status)) throw new Error("Choose what you saw.");
    for (const p of data.photos) { const issue = checkPhotoData(p.mime, p.data); if (issue) throw new Error(issue); }
    const [recent] = await sql`select count(*)::int as n from progress_updates where user_id = ${user.id} and created_at > now() - interval '1 day'`;
    if (!official && (recent?.["n"] ?? 0) >= MAX_UPDATES_PER_DAY) throw new Error("You've reached today's report limit. Try again tomorrow.");

    const id = crypto.randomUUID();
    const progress = official ? data.progress_pct : null;
    await sql.transaction([
      sql`insert into progress_updates (id, tender_id, user_id, kind, observation_status, progress_pct, comment, gps)
          values (${id}, ${data.tender_id}, ${user.id}, ${official ? "official" : "citizen"}, ${data.observation_status}, ${progress}, ${data.comment}, ${data.gps || null})`,
      ...data.photos.map((p) => sql`insert into photos (update_id, mime, data) values (${id}, ${p.mime}, decode(${p.data}, 'base64'))`),
      ...(official && progress !== null ? [sql`update projects set physical_progress_pct = ${progress}, updated_at = now() where tender_id = ${data.tender_id}`] : []),
      ...(official && data.observation_status === "Completed" ? [sql`update projects set status = 'Completed', updated_at = now() where tender_id = ${data.tender_id}`] : []),
    ]);
    return { id, kind: official ? "official" : "citizen" };
  });

export const setUpdateHidden = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: z.string().uuid(), hidden: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const { db } = await import("@/server/db.server");
    const { requireUser } = await import("@/server/auth.server");
    const user = await requireUser("superadmin", "ministry_admin");
    const [row] = await db()`select pr.vote_id from progress_updates u join projects pr on pr.tender_id = u.tender_id where u.id = ${data.id}`;
    if (!row || !canManage(user, row["vote_id"])) throw new Error("You don't have permission to do that.");
    await db()`update progress_updates set hidden = ${data.hidden} where id = ${data.id}`;
    return { ok: true };
  });
