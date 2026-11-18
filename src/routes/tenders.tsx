import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { tenders, voteById, contractorById, nad } from "@/lib/data";
import { PageHead, Bar, Badge } from "@/components/ui-bits";
export const Route = createFileRoute("/tenders")({ head: () => ({ meta: [{ title: "Tender explorer · OpenGov Namibia" }, { name: "description", content: "Public procurement contracts linked to budget votes, with budget vs award, payments and physical progress." }, { property: "og:title", content: "Tender explorer · OpenGov Namibia" }, { property: "og:description", content: "Public procurement contracts linked to budget votes, with budget vs award, payments and physical progress." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: Tenders });
function Tenders() {
  const regions = ["All", ...new Set(tenders.map((t) => t.region))];
  const [region, setRegion] = useState("All");
  const list = tenders.filter((t) => region === "All" || t.region === region);
  return (<>
    <PageHead kicker="Module 3" title="Tender & procurement explorer" />
    <div className="mb-6 flex flex-wrap gap-2">{regions.map((r) => <button key={r} onClick={() => setRegion(r)} className={`rounded-full border px-3 py-1 text-sm ${r === region ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>{r}</button>)}</div>
    <div className="space-y-4">{list.map((t) => { const paid = (t.paid_to_date_nad / t.awarded_nad) * 100; return (
      <article key={t.tender_id} className="rounded-lg border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-mono text-xs text-primary">{t.tender_id}</p><h3 className="font-display text-lg">{t.title}</h3><p className="text-sm text-muted-foreground">{t.region} · {t.method} · {t.procuring_entity}</p><p className="text-sm text-muted-foreground">{voteById(t.vote_id).ministry} · {contractorById(t.contractor_id).company_name}</p></div><Badge tone={t.status === "Stalled" ? "danger" : t.status === "Completed" ? "ok" : "muted"}>{t.status}</Badge></div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {[["Estimated", nad(t.budgeted_nad)], ["Awarded", nad(t.awarded_nad)], ["Paid to date", nad(t.paid_to_date_nad)], ["Still payable", nad(t.awarded_nad - t.paid_to_date_nad)]].map(([k, x]) => <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="font-mono">{x}</dd></div>)}
        </dl>
        <div className="mt-4 grid gap-2 text-xs sm:grid-cols-2"><div>Paid {paid.toFixed(0)}%<Bar value={paid} tone="warn" /></div><div>Built {t.physical_progress_pct}%<Bar value={t.physical_progress_pct} /></div></div>
      </article>); })}</div>
  </>);
}
