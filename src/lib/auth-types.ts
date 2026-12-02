export type Role = "superadmin" | "ministry_admin" | "citizen";
export type SessionUser = { id: string; email: string; name: string; role: Role; vote_id: string | null };

export const ROLE_LABEL: Record<Role, string> = { superadmin: "Superadmin", ministry_admin: "Ministry admin", citizen: "Citizen" };

/** Superadmins manage everything; ministry admins only their own vote's projects. */
export const canManage = (u: Pick<SessionUser, "role" | "vote_id"> | null | undefined, voteId: string) =>
  !!u && (u.role === "superadmin" || (u.role === "ministry_admin" && u.vote_id === voteId));

export const isStaff = (u: Pick<SessionUser, "role"> | null | undefined) => !!u && (u.role === "superadmin" || u.role === "ministry_admin");
