import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getMe } from "@/lib/auth.functions";
import { nad, tenderSlug } from "@/lib/data";
import { STATUS_LABEL, findOpening, findSubcontract, isDecided } from "@/lib/bids";
import { withdrawBid } from "@/lib/bids.functions";
import { useLedger } from "@/lib/session";
import { readError } from "@/lib/errors";
import { Badge, PageHead } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { MY_BIDS_KEY, useMyBids } from "@/lib/my-bids";

export const Route = createFileRoute("/my-bids")({
  beforeLoad: async ({ location }) => {
    if (!(await getMe())) throw redirect({ to: "/login", search: { redirect: location.href } });
  },
  head: () => ({ meta: [{ title: "My bids & applications · OpenGov Namibia" }, { name: "robots", content: "noindex" }] }),
  component: MyBids,
});

const tone = (s: string) => (s === "awarded" || s === "hired" ? "ok" : s === "not_selected" ? "danger" : s === "shortlisted" ? "warn" : "muted");

function MyBids() {
  const L = useLedger();
  const q = useMyBids();
  const qc = useQueryClient();
  const [error, setError] = useState("");
  const withdraw = async (kind: "quote" | "application", id: string) => {
    if (!window.confirm("Withdraw this? You can send a new one while it's still open.")) return;
    setError("");
    try { await withdrawBid({ data: { kind, id } }); await qc.invalidateQueries({ queryKey: MY_BIDS_KEY }); }
    catch (e) { setError(readError(e)); }
  };
  if (q.isLoading) return <p className="py-10 text-center text-muted-foreground">Loading…</p>;
  const { quotes = [], applications = [] } = q.data ?? {};
  return (<>
    <PageHead kicker="Your account" title="My bids & applications" sub="Quotes you've sent for subcontracts and jobs you've applied for on public projects. Ministry staff update the status as they decide." />
    {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
    {!quotes.length && !applications.length && <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Nothing yet. <Link to="/opportunities" className="text-primary underline">Find work near you</Link></p>}

    {quotes.length > 0 && <section className="mb-10"><h2 className="mb-3 font-display text-2xl">Quotes</h2><div className="space-y-3">{quotes.map((b) => {
      const f = findSubcontract(L, b.subcontract_id);
      return (
        <article key={b.id} className="rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="font-medium">{f?.sub.package ?? "Subcontract no longer listed"}</p>
              {f && <Link to="/projects/$slug" params={{ slug: tenderSlug(f.tender) }} className="text-xs text-primary hover:underline">{f.tender.title}</Link>}</div>
            <Badge tone={tone(b.status)}>{STATUS_LABEL[b.status]}</Badge>
          </div>
          <p className="mt-2 text-sm">{b.business_name} · <span className="font-mono">{nad(b.price_nad)}</span>{f?.sub.closes && ` · closes ${f.sub.closes}`}</p>
          <p className="mt-1 text-sm text-muted-foreground">{b.offer}</p>
          {!isDecided(b.status) && b.status !== "withdrawn" && <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => withdraw("quote", b.id)}>Withdraw</Button>}
        </article>);
    })}</div></section>}

    {applications.length > 0 && <section><h2 className="mb-3 font-display text-2xl">Job applications</h2><div className="space-y-3">{applications.map((a) => {
      const f = findOpening(L, a.opening_id);
      return (
        <article key={a.id} className="rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="font-medium">{f?.opening.role ?? "Job no longer listed"}</p>
              {f && <Link to="/projects/$slug" params={{ slug: tenderSlug(f.tender) }} className="text-xs text-primary hover:underline">{f.tender.title} · {f.tender.region}</Link>}</div>
            <Badge tone={tone(a.status)}>{STATUS_LABEL[a.status]}</Badge>
          </div>
          {!isDecided(a.status) && a.status !== "withdrawn" && <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => withdraw("application", a.id)}>Withdraw</Button>}
        </article>);
    })}</div></section>}
  </>);
}
