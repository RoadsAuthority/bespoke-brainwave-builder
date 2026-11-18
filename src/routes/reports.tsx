import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { tenders, seedReports, OBS, type Report } from "@/lib/data";
import { PageHead, Badge } from "@/components/ui-bits";
export const Route = createFileRoute("/reports")({ head: () => ({ meta: [{ title: "Citizen reports · OpenGov Namibia" }, { name: "description", content: "Residents report what they see at public project sites, published to an open feed." }, { property: "og:title", content: "Citizen reports · OpenGov Namibia" }, { property: "og:description", content: "Residents report what they see at public project sites, published to an open feed." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: Reports });
function Reports() {
  const [reports, setReports] = useState<Report[]>(seedReports);
  const [f, setF] = useState({ tender_id: tenders[0]!.tender_id, observation_status: OBS[0]!, comment: "", gps: "" });
  const locate = () => navigator.geolocation?.getCurrentPosition((p) => setF((x) => ({ ...x, gps: `${p.coords.latitude.toFixed(4)}, ${p.coords.longitude.toFixed(4)}` })));
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (!f.comment.trim()) return; setReports([{ ...f, report_id: crypto.randomUUID(), timestamp: new Date().toISOString() }, ...reports]); setF({ ...f, comment: "" }); };
  const input = "w-full rounded-md border border-input bg-card px-3 py-2 text-sm";
  return (<>
    <PageHead kicker="Module 6" title="Citizen ground-truthing" sub="Live near a project? Tell everyone what's really happening." />
    <div className="grid gap-8 md:grid-cols-[1fr_1.3fr]">
      <form onSubmit={submit} className="space-y-3 rounded-lg border border-border bg-card p-5">
        <label className="block text-sm">Project<select className={input} value={f.tender_id} onChange={(e) => setF({ ...f, tender_id: e.target.value })}>{tenders.map((t) => <option key={t.tender_id} value={t.tender_id}>{t.title}</option>)}</select></label>
        <label className="block text-sm">What did you see?<select className={input} value={f.observation_status} onChange={(e) => setF({ ...f, observation_status: e.target.value })}>{OBS.map((o) => <option key={o}>{o}</option>)}</select></label>
        <label className="block text-sm">Comment<textarea required rows={4} className={input} value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} /></label>
        <div className="flex gap-2"><input className={input} placeholder="GPS (optional)" value={f.gps} onChange={(e) => setF({ ...f, gps: e.target.value })} /><button type="button" onClick={locate} className="rounded-md border border-border px-3 text-sm">Locate</button></div>
        <button className="w-full rounded-md bg-primary py-2 text-sm font-medium text-primary-foreground">Publish report</button>
      </form>
      <div className="space-y-3">{reports.map((r) => (
        <div key={r.report_id} className="rounded-lg border border-border bg-card p-4">
          <div className="flex justify-between"><Badge tone={r.observation_status === "Completed" ? "ok" : r.observation_status === "Active construction" ? "muted" : "danger"}>{r.observation_status}</Badge><span className="font-mono text-xs text-muted-foreground">{new Date(r.timestamp).toLocaleString()}</span></div>
          <p className="mt-2 text-sm font-medium">{tenders.find((t) => t.tender_id === r.tender_id)?.title}</p>
          <p className="mt-1 text-sm">{r.comment}</p>{r.gps && <p className="mt-1 font-mono text-xs text-muted-foreground">📍 {r.gps}</p>}
        </div>))}</div>
    </div>
  </>);
}
