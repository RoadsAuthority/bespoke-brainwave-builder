import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
export function Shell({ children }: { children: ReactNode }) {
  const links = [["/", "Overview"], ["/budget", "Budget votes"], ["/tenders", "Tenders"], ["/contractors", "Contractors"], ["/red-flags", "Red flags"], ["/reports", "Citizen reports"]] as const;
  return (
    <div className="min-h-screen">
      <div className="flag-stripe h-1.5" />
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <Link to="/" className="font-display text-2xl font-semibold tracking-tight">OpenGov<span className="text-primary"> Namibia</span></Link>
          <nav className="flex flex-wrap gap-1 text-sm">
            {links.map(([to, l]) => (
              <Link key={to} to={to} activeOptions={{ exact: to === "/" }} className="rounded-md px-3 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" activeProps={{ className: "bg-secondary text-secondary-foreground" }}>{l}</Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
      <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground">Sample data for demonstration · Sources: Ministry of Finance estimates, CPBN award notices</footer>
    </div>
  );
}
export function PageHead({ kicker, title, sub }: { kicker: string; title: string; sub?: string }) {
  return (<div className="mb-8"><p className="font-mono text-xs uppercase tracking-widest text-primary">{kicker}</p><h1 className="mt-2 font-display text-4xl font-semibold">{title}</h1>{sub && <p className="mt-2 max-w-2xl text-muted-foreground">{sub}</p>}</div>);
}
export function Bar({ value, tone = "primary" }: { value: number; tone?: "primary" | "warn" | "danger" }) {
  const c = tone === "danger" ? "bg-destructive" : tone === "warn" ? "bg-warn" : "bg-primary";
  return <div className="h-2 w-full overflow-hidden rounded-full bg-muted"><div className={`h-full ${c}`} style={{ width: `${Math.min(100, value)}%` }} /></div>;
}
export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return <div className="rounded-lg border border-border bg-card p-5"><p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-1 font-mono text-2xl font-semibold">{value}</p>{note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}</div>;
}
export function Badge({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "danger" | "ok" | "warn" }) {
  const m = { muted: "bg-muted text-muted-foreground", danger: "bg-destructive/15 text-destructive", ok: "bg-ok/15 text-ok", warn: "bg-warn/20 text-warn-foreground" }[tone];
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${m}`}>{children}</span>;
}
