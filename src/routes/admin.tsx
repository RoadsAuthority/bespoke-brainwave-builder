import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router";
import { getMe } from "@/lib/auth.functions";
import { isStaff, ROLE_LABEL } from "@/lib/auth-types";
import { ministryName } from "@/lib/data";
import { useLedger, useMe } from "@/lib/session";

export const Route = createFileRoute("/admin")({
  // Pages are also protected server-side: every admin server function re-checks the role.
  beforeLoad: async ({ location }) => {
    const me = await getMe();
    if (!me) throw redirect({ to: "/login", search: { redirect: location.href } });
  },
  head: () => ({ meta: [{ title: "Admin · OpenGov Namibia" }, { name: "robots", content: "noindex" }] }),
  component: AdminLayout,
});

function AdminLayout() {
  const me = useMe();
  const L = useLedger();
  if (!isStaff(me)) return (
    <div className="py-16 text-center"><h1 className="font-display text-3xl">Staff only</h1>
      <p className="mt-2 text-muted-foreground">This area is for ministry staff. Ask your superadmin to give your account access.</p></div>);
  const links = [["/admin", "Dashboard"], ["/admin/projects/new", "New project"], ["/admin/commitments", "Commitments"], ["/admin/documents", "Documents"], ["/admin/awards", "Awards"], ["/admin/bids", "Bids"], ["/admin/moderation", "Updates & reports"], ["/admin/ministries", me!.role === "superadmin" ? "Ministries" : "My ministry"],
    ...(me!.role === "superadmin" ? [["/admin/imports", "Tender imports"], ["/admin/users", "Users"]] as const : [])] as const;
  return (<>
    <div className="mb-8 flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-center lg:justify-between">
      <p className="text-sm text-muted-foreground"><span className="font-medium text-foreground">{ROLE_LABEL[me!.role]}</span>{me!.vote_id && ` · ${ministryName(L, me!.vote_id)}`}</p>
      <nav aria-label="Admin" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 text-sm [scrollbar-width:thin] sm:mx-0 sm:px-0 lg:flex-wrap">{links.map(([to, label]) => (
        <Link key={to} to={to} activeOptions={{ exact: true }} className="shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" activeProps={{ className: "bg-secondary text-secondary-foreground" }}>{label}</Link>))}</nav>
    </div>
    <Outlet />
  </>);
}
