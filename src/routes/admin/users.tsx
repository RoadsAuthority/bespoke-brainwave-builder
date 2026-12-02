import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { UserPlus } from "lucide-react";
import { createStaffUser, listUsers, setUserRole, type AdminUser } from "@/lib/admin.functions";
import { ROLE_LABEL, type Role } from "@/lib/auth-types";
import { useLedger, useMe } from "@/lib/session";
import { readError } from "@/lib/errors";
import { PageHead } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/users")({ component: Users });

const input = "mt-1 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm";
const ROLES: Role[] = ["superadmin", "ministry_admin", "citizen"];

function Users() {
  const me = useMe();
  const q = useQuery({ queryKey: ["admin-users"], queryFn: () => listUsers(), enabled: me?.role === "superadmin" });
  if (me?.role !== "superadmin") return <p className="py-10 text-center text-muted-foreground">Only superadmins can manage users.</p>;
  return (<>
    <PageHead kicker="Superadmin" title="Users & roles" sub="Create accounts for ministry staff, or promote an existing account. Ministry admins can only manage their own ministry's projects." />
    <CreateStaff />
    <h2 className="mt-10 mb-3 font-display text-2xl">All accounts</h2>
    {q.isPending ? <div className="h-24 animate-pulse rounded-lg bg-muted" /> : q.isError ? <p role="alert" className="text-sm text-destructive">{readError(q.error)}</p> :
      <div className="space-y-2">{q.data.map((u) => <UserRow key={u.id} user={u} self={u.id === me.id} />)}</div>}
  </>);
}

function MinistrySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const L = useLedger();
  return <select className={input} value={value} onChange={(e) => onChange(e.target.value)}><option value="">Choose ministry…</option>{L.votes.map((v) => <option key={v.vote_id} value={v.vote_id}>{v.vote_id} · {v.ministry}</option>)}</select>;
}

function CreateStaff() {
  const queryClient = useQueryClient();
  const [f, setF] = useState({ email: "", name: "", role: "ministry_admin" as Role, vote_id: "", password: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null); setBusy(true);
    try {
      await createStaffUser({ data: { ...f, vote_id: f.vote_id || null } });
      setMsg({ ok: true, text: `Account created for ${f.email}. Share the temporary password with them privately.` });
      setF({ email: "", name: "", role: "ministry_admin", vote_id: "", password: "" });
      await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    } catch (err) { setMsg({ ok: false, text: readError(err) }); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-border bg-card p-5">
      <h2 className="font-display text-xl">Create a staff account</h2>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Name<input className={input} required maxLength={100} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="text-sm">Email<input className={input} type="email" required maxLength={200} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label className="text-sm">Role<select className={input} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></label>
        {f.role === "ministry_admin" && <label className="text-sm">Ministry<MinistrySelect value={f.vote_id} onChange={(v) => setF({ ...f, vote_id: v })} /></label>}
        <label className="text-sm">Temporary password<input className={input} type="text" required minLength={10} maxLength={200} autoComplete="off" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /><span className="mt-1 block text-xs text-muted-foreground">At least 10 characters.</span></label>
      </fieldset>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-ok" : "text-destructive"}`}>{msg.text}</p>}
      <Button disabled={busy}><UserPlus />{busy ? "Creating…" : "Create account"}</Button>
    </form>
  );
}

function UserRow({ user, self }: { user: AdminUser; self: boolean }) {
  const queryClient = useQueryClient();
  const [role, setRole] = useState<Role>(user.role);
  const [vote, setVote] = useState(user.vote_id ?? "");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const dirty = role !== user.role || (role === "ministry_admin" && vote !== (user.vote_id ?? ""));
  const save = async () => {
    setMsg(""); setBusy(true);
    try { await setUserRole({ data: { id: user.id, role, vote_id: vote || null } }); await queryClient.invalidateQueries({ queryKey: ["admin-users"] }); }
    catch (err) { setMsg(readError(err)); } finally { setBusy(false); }
  };
  return (
    <div className="grid items-end gap-3 rounded-lg border border-border bg-card p-3 sm:grid-cols-[2fr_1fr_1.5fr_auto]">
      <div className="min-w-0"><p className="truncate font-medium">{user.name}{self && " (you)"}</p><p className="truncate text-xs text-muted-foreground">{user.email} · joined {user.created_at.slice(0, 10)}</p></div>
      <label className="text-xs">Role<select className={input} value={role} disabled={self || busy} onChange={(e) => setRole(e.target.value as Role)}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></label>
      <div className="text-xs">{role === "ministry_admin" ? <label>Ministry<MinistrySelect value={vote} onChange={setVote} /></label> : <span className="text-muted-foreground">{role === "superadmin" ? "All ministries" : "Can post reports"}</span>}</div>
      <Button type="button" size="sm" disabled={!dirty || busy} onClick={save}>Save</Button>
      {msg && <p role="alert" className="text-xs text-destructive sm:col-span-4">{msg}</p>}
    </div>
  );
}
