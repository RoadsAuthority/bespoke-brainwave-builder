import { Link, useRouter } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { LogOut } from "lucide-react";
import { useLedger, useMe } from "@/lib/session";
import { isStaff } from "@/lib/auth-types";
import { signOut } from "@/lib/auth.functions";

const navClass = "rounded-md px-3 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground";
const activeNav = { className: "bg-secondary text-secondary-foreground" };

function DataNotice() {
  const L = useLedger();
  const demo = L.source === "sample" || L.tenders.some((t) => t.is_demo) || L.votes.some((v) => v.is_demo);
  if (!demo) return null;
  const text = L.source === "sample"
    ? "Not connected to the database: showing built-in sample data. Figures are illustrative, not official records."
    : "Records marked DEMO are illustrative sample data, not official records.";
  return <p role="note" className="border-b border-border bg-warn/15 px-6 py-2 text-center text-xs">{text}</p>;
}

function Account() {
  const me = useMe();
  const router = useRouter();
  if (!me) return <Link to="/login" className={navClass} activeProps={activeNav}>Sign in</Link>;
  return (<>
    <Link to="/my-bids" className={navClass} activeProps={activeNav}>My bids</Link>
    {isStaff(me) && <Link to="/admin" className={navClass} activeProps={activeNav}>Admin</Link>}
    <span className="flex items-center gap-1 pl-2 text-xs text-muted-foreground">{me.name}
      <button type="button" aria-label="Sign out" title="Sign out" className="rounded p-1 hover:bg-muted" onClick={async () => { await signOut(); await router.invalidate(); router.navigate({ to: "/" }); }}><LogOut className="size-4" /></button>
    </span>
  </>);
}

export function Shell({ children }: { children: ReactNode }) {
  const links = [["/", "Overview"], ["/commitments", "Commitments"], ["/documents", "Documents"], ["/opportunities", "Find work"], ["/open-tenders", "Open tenders"], ["/budget", "Budget votes"], ["/tenders", "Projects"], ["/contractors", "Contractors"], ["/red-flags", "Red flags"], ["/reports", "Citizen reports"]] as const;
  return (
    <div className="min-h-screen">
      <div className="flag-stripe h-1.5" />
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <Link to="/" className="font-display text-2xl font-semibold tracking-tight">OpenGov<span className="text-primary"> Namibia</span></Link>
          <nav className="flex flex-wrap items-center gap-1 text-sm">
            {links.map(([to, l]) => (
              <Link key={to} to={to} activeOptions={{ exact: to === "/" }} className={navClass} activeProps={activeNav}>{l}</Link>
            ))}
            <Account />
          </nav>
        </div>
      </header>
      <DataNotice />
      <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
      <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground">Open data: <a className="underline" href="/api/v1/projects">/api/v1/projects</a> · Sources: ministry updates, CPBN award notices and citizen reports</footer>
    </div>
  );
}
export function DemoTag({ show }: { show?: boolean | undefined }) {
  return show ? <span className="ml-2 rounded bg-warn/25 px-1.5 py-0.5 align-middle font-mono text-[10px] font-semibold text-warn-foreground">DEMO</span> : null;
}
export function PageHead({ kicker, title, sub }: { kicker: string; title: string; sub?: string | undefined }) {
  return (<div className="mb-8"><p className="font-mono text-xs uppercase tracking-widest text-primary">{kicker}</p><h1 className="mt-2 font-display text-4xl font-semibold">{title}</h1>{sub && <p className="mt-2 max-w-2xl text-muted-foreground">{sub}</p>}</div>);
}
export function Bar({ value, tone = "primary" }: { value: number; tone?: "primary" | "warn" | "danger" }) {
  const c = tone === "danger" ? "bg-destructive" : tone === "warn" ? "bg-warn" : "bg-primary";
  return <div className="h-2 w-full overflow-hidden rounded-full bg-muted"><div className={`h-full ${c}`} style={{ width: `${Math.min(100, value)}%` }} /></div>;
}
export function Stat({ label, value, note }: { label: string; value: string; note?: string | undefined }) {
  return <div className="rounded-lg border border-border bg-card p-5"><p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-1 font-mono text-2xl font-semibold">{value}</p>{note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}</div>;
}
export function Badge({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "danger" | "ok" | "warn" }) {
  const m = { muted: "bg-muted text-muted-foreground", danger: "bg-destructive/15 text-destructive", ok: "bg-ok/15 text-ok", warn: "bg-warn/20 text-warn-foreground" }[tone];
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${m}`}>{children}</span>;
}
