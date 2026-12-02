import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { READINESS, nad, tenderSlug } from "@/lib/data";
import { STATUS_LABEL, findOpening, findSubcontract } from "@/lib/bids";
import { listBidsForStaff, setApplicationStatus, setQuoteStatus, type StaffApplication, type StaffQuote } from "@/lib/bids.functions";
import { useLedger } from "@/lib/session";
import { readError } from "@/lib/errors";
import { Badge, PageHead, Stat } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/bids")({ component: AdminBids });

const KEY = ["staff-bids"] as const;
const tone = (s: string) => (s === "awarded" || s === "hired" ? "ok" : s === "not_selected" || s === "withdrawn" ? "danger" : s === "shortlisted" ? "warn" : "muted");
const docLabel = (id: string) => READINESS.find((r) => r.id === id)?.label.split(" (")[0] ?? id;

function group<T>(list: T[], key: (x: T) => string) {
  const m = new Map<string, T[]>();
  for (const x of list) m.set(key(x), [...(m.get(key(x)) ?? []), x]);
  return [...m];
}

function AdminBids() {
  const L = useLedger();
  const qc = useQueryClient();
  const router = useRouter();
  const q = useQuery({ queryKey: KEY, queryFn: () => listBidsForStaff() });
  const [tab, setTab] = useState<"quotes" | "jobs">("quotes");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const decide = async (fn: () => Promise<unknown>, id: string) => {
    setError(""); setBusy(id);
    try { await fn(); await qc.invalidateQueries({ queryKey: KEY }); await router.invalidate(); }
    catch (e) { setError(readError(e)); } finally { setBusy(""); }
  };
  const quoteStatus = (b: StaffQuote, status: "shortlisted" | "awarded" | "not_selected" | "submitted") => {
    if (status === "awarded" && !window.confirm(`Award this subcontract to ${b.business_name}? Other quotes still in the running will be marked "not selected", and the winner's business name will be published.`)) return;
    void decide(() => setQuoteStatus({ data: { id: b.id, status } }), b.id);
  };
  const appStatus = (a: StaffApplication, status: "shortlisted" | "hired" | "not_selected" | "submitted") => void decide(() => setApplicationStatus({ data: { id: a.id, status } }), a.id);

  if (q.isLoading) return <p className="py-10 text-center text-muted-foreground">Loading…</p>;
  if (q.error) return <p role="alert" className="py-10 text-center text-destructive">{readError(q.error)}</p>;
  const { quotes = [], applications = [] } = q.data ?? {};
  const live = (s: string) => s === "submitted" || s === "shortlisted";

  return (<>
    <PageHead kicker="Bids" title="Quotes and job applications" sub="From citizens and small businesses for work on your projects. Their contact details are private: use them only to respond about this work." />
    <div className="mb-6 grid gap-4 sm:grid-cols-4">
      <Stat label="Quotes waiting" value={String(quotes.filter((b) => live(b.status)).length)} />
      <Stat label="From youth-owned firms" value={String(quotes.filter((b) => b.youth_owned && b.status !== "withdrawn").length)} />
      <Stat label="Applications waiting" value={String(applications.filter((a) => live(a.status)).length)} />
      <Stat label="Hired so far" value={String(applications.filter((a) => a.status === "hired").length)} />
    </div>
    <div className="mb-4 flex gap-2">
      <Button type="button" variant={tab === "quotes" ? "default" : "outline"} size="sm" onClick={() => setTab("quotes")}>Subcontract quotes ({quotes.length})</Button>
      <Button type="button" variant={tab === "jobs" ? "default" : "outline"} size="sm" onClick={() => setTab("jobs")}>Job applications ({applications.length})</Button>
    </div>
    {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}

    {tab === "quotes" && (!quotes.length ? <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No quotes yet.</p> :
      <div className="space-y-8">{group(quotes, (b) => b.subcontract_id).map(([subId, list]) => {
        const f = findSubcontract(L, subId);
        const sorted = [...list].sort((a, b) => a.price_nad - b.price_nad);
        return (
          <section key={subId}>
            <h2 className="font-display text-xl">{f?.sub.package ?? "Subcontract no longer listed"}</h2>
            {f && <p className="mb-3 text-xs text-muted-foreground"><Link to="/projects/$slug" params={{ slug: tenderSlug(f.tender) }} className="text-primary underline">{f.tender.title}</Link> · listed at {nad(f.sub.value_nad)} · closes {f.sub.closes}{f.sub.youth_reserved && " · reserved for youth-owned SMEs"}</p>}
            <div className="space-y-3">{sorted.map((b) => (
              <article key={b.id} className="rounded-lg border border-border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><p className="font-medium">{b.business_name}{b.youth_owned && <Badge tone="ok">Youth-owned</Badge>}</p>
                    <p className="text-xs text-muted-foreground">{b.registration_no || "No registration number given"} · {b.phone} · {b.bidder_email}</p></div>
                  <div className="text-right"><p className="font-mono font-semibold">{nad(b.price_nad)}</p><Badge tone={tone(b.status)}>{STATUS_LABEL[b.status] === "Awarded to you" ? "Awarded" : STATUS_LABEL[b.status]}</Badge></div>
                </div>
                <p className="mt-2 whitespace-pre-line text-sm">{b.offer}</p>
                <p className="mt-2 text-xs text-muted-foreground">Documents ready: {b.documents_held.length ? b.documents_held.map(docLabel).join(", ") : "none ticked"}</p>
                {b.status !== "withdrawn" && <div className="mt-3 flex flex-wrap gap-2">
                  {b.status !== "shortlisted" && <Button type="button" size="sm" variant="outline" disabled={busy === b.id} onClick={() => quoteStatus(b, "shortlisted")}>Shortlist</Button>}
                  {b.status !== "awarded" && <Button type="button" size="sm" disabled={busy === b.id} onClick={() => quoteStatus(b, "awarded")}>Award</Button>}
                  {b.status !== "not_selected" && <Button type="button" size="sm" variant="outline" disabled={busy === b.id} onClick={() => quoteStatus(b, "not_selected")}>Not selected</Button>}
                  {b.status !== "submitted" && <Button type="button" size="sm" variant="ghost" disabled={busy === b.id} onClick={() => quoteStatus(b, "submitted")}>Undo</Button>}
                </div>}
              </article>))}</div>
          </section>);
      })}</div>)}

    {tab === "jobs" && (!applications.length ? <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No applications yet.</p> :
      <div className="space-y-8">{group(applications, (a) => a.opening_id).map(([openingId, list]) => {
        const f = findOpening(L, openingId);
        return (
          <section key={openingId}>
            <h2 className="font-display text-xl">{f?.opening.role ?? "Job no longer listed"}</h2>
            {f && <p className="mb-3 text-xs text-muted-foreground"><Link to="/projects/$slug" params={{ slug: tenderSlug(f.tender) }} className="text-primary underline">{f.tender.title}</Link> · {f.opening.count} posts · needs: {f.opening.requirement || "nothing specific"}</p>}
            <div className="overflow-x-auto rounded-lg border border-border bg-card"><table className="w-full text-sm">
              <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Applicant</th><th className="p-3">Experience</th><th className="p-3">Status</th><th className="p-3"><span className="sr-only">Decide</span></th></tr></thead>
              <tbody>{list.map((a) => (
                <tr key={a.id} className="border-t border-border align-top">
                  <td className="p-3"><p className="font-medium">{a.full_name}{a.youth && <Badge tone="ok">18–35</Badge>}</p><p className="text-xs text-muted-foreground">{a.town || "Town not given"} · {a.phone} · {a.applicant_email}</p></td>
                  <td className="max-w-xs p-3 text-xs">{a.experience || "—"}</td>
                  <td className="p-3"><Badge tone={tone(a.status)}>{STATUS_LABEL[a.status]}</Badge></td>
                  <td className="p-3">{a.status !== "withdrawn" && <div className="flex flex-wrap gap-1">
                    {a.status !== "shortlisted" && <Button type="button" size="sm" variant="outline" disabled={busy === a.id} onClick={() => appStatus(a, "shortlisted")}>Shortlist</Button>}
                    {a.status !== "hired" && <Button type="button" size="sm" disabled={busy === a.id} onClick={() => appStatus(a, "hired")}>Hired</Button>}
                    {a.status !== "not_selected" && <Button type="button" size="sm" variant="outline" disabled={busy === a.id} onClick={() => appStatus(a, "not_selected")}>Not selected</Button>}
                  </div>}</td>
                </tr>))}</tbody>
            </table></div>
          </section>);
      })}</div>)}
  </>);
}
