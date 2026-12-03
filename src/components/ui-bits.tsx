import { Link, useRouter } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { LogOut, Menu } from "lucide-react";
import { useLedger, useMe } from "@/lib/session";
import { isStaff } from "@/lib/auth-types";
import { signOut } from "@/lib/auth.functions";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const NAV = [
  { label: "Follow the money", links: [["/", "Overview"], ["/budget", "Budget votes"], ["/tenders", "Projects"], ["/contractors", "Contractors"], ["/red-flags", "Red flags"]] },
  { label: "Tenders and work", links: [["/open-tenders", "Open tenders"], ["/opportunities", "Find work"]] },
  { label: "Hold them to account", links: [["/commitments", "Commitments"], ["/documents", "Documents"], ["/reports", "Citizen reports"]] },
] as const;
const NAV_LINKS = NAV.reduce<(typeof NAV)[number]["links"][number][]>((all, g) => [...all, ...g.links], []);

const navClass = "whitespace-nowrap rounded-md px-2.5 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground";
const menuClass = "block rounded-md px-3 py-2.5 text-base text-foreground hover:bg-muted";
const activeNav = { className: "bg-secondary text-secondary-foreground" };

function DataNotice() {
  const L = useLedger();
  const demo = L.source === "sample" || L.tenders.some((t) => t.is_demo) || L.votes.some((v) => v.is_demo);
  if (!demo) return null;
  const text = L.source === "sample"
    ? "Not connected to the database: showing built-in sample data. Figures are illustrative, not official records."
    : "Records marked DEMO are illustrative sample data, not official records.";
  return <p role="note" className="border-b border-border bg-warn/15 px-4 py-2 text-center text-xs sm:px-6">{text}</p>;
}

function useSignOut() {
  const router = useRouter();
  return async () => { await signOut(); await router.invalidate(); router.navigate({ to: "/" }); };
}

/** Wide screens: account links beside the logo. */
function Account() {
  const me = useMe();
  const out = useSignOut();
  if (!me) return <Link to="/login" className={navClass} activeProps={activeNav}>Sign in</Link>;
  return (<>
    <Link to="/my-bids" className={navClass} activeProps={activeNav}>My bids</Link>
    {isStaff(me) && <Link to="/admin" className={navClass} activeProps={activeNav}>Admin</Link>}
    <span className="flex items-center gap-1 pl-2 text-xs text-muted-foreground"><span className="max-w-40 truncate">{me.name}</span>
      <button type="button" aria-label="Sign out" title="Sign out" className="rounded p-1 hover:bg-muted" onClick={out}><LogOut className="size-4" /></button>
    </span>
  </>);
}

/** Phones and tablets: a menu button that opens the links in a side panel. */
function MobileMenu() {
  const me = useMe();
  const out = useSignOut();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted lg:hidden">
        <Menu className="size-5" />Menu
      </SheetTrigger>
      <SheetContent side="right" className="flex w-[85vw] flex-col gap-0 overflow-y-auto p-0 sm:max-w-sm">
        <div className="border-b border-border px-5 py-4 pr-12">
          <SheetTitle className="font-display text-xl">OpenGov<span className="text-primary"> Namibia</span></SheetTitle>
          <SheetDescription className="sr-only">Site menu</SheetDescription>
        </div>
        <nav aria-label="Main" className="flex-1 space-y-5 px-3 py-4">
          {NAV.map((g) => (
            <div key={g.label}>
              <p className="px-3 pb-1 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">{g.label}</p>
              <ul>{g.links.map(([to, l]) => (
                <li key={to}><Link to={to} activeOptions={{ exact: to === "/" }} className={menuClass} activeProps={activeNav} onClick={close}>{l}</Link></li>))}</ul>
            </div>))}
        </nav>
        <div className="border-t border-border px-3 py-4">
          {!me ? <Link to="/login" className="block rounded-md bg-primary px-3 py-2.5 text-center text-base font-medium text-primary-foreground" onClick={close}>Sign in</Link> : (<>
            <p className="truncate px-3 pb-2 text-sm text-muted-foreground">Signed in as <span className="text-foreground">{me.name}</span></p>
            <Link to="/my-bids" className={menuClass} activeProps={activeNav} onClick={close}>My bids</Link>
            {isStaff(me) && <Link to="/admin" className={menuClass} activeProps={activeNav} onClick={close}>Admin</Link>}
            <button type="button" className={`${menuClass} flex w-full items-center gap-2 text-left`} onClick={async () => { close(); await out(); }}><LogOut className="size-4" />Sign out</button>
          </>)}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <div className="flag-stripe h-1.5" />
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur lg:static lg:bg-card">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex items-center justify-between gap-3 py-3 lg:py-4">
            <Link to="/" className="font-display text-xl font-semibold tracking-tight sm:text-2xl">OpenGov<span className="text-primary"> Namibia</span></Link>
            <div className="hidden items-center gap-1 text-sm lg:flex"><Account /></div>
            <MobileMenu />
          </div>
          <nav aria-label="Main" className="-mx-2.5 hidden pb-3 lg:block">
            <ul className="flex flex-wrap gap-0.5 text-sm">{NAV_LINKS.map(([to, l]) => (
              <li key={to}><Link to={to} activeOptions={{ exact: to === "/" }} className={`${navClass} inline-block`} activeProps={activeNav}>{l}</Link></li>))}</ul>
          </nav>
        </div>
      </header>
      <DataNotice />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <footer className="border-t border-border px-4 py-6 text-center text-xs text-muted-foreground">Open data: <a className="underline" href="/api/v1/projects">/api/v1/projects</a> · Sources: ministry updates, CPBN award notices and citizen reports</footer>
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
