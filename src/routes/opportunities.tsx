import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { jobsTotals, SKILLS, type Skill } from "@/lib/data";
import { useLedger } from "@/lib/session";
import { PageHead, Stat } from "@/components/ui-bits";
import { OpeningCard, SubcontractCard } from "@/components/opportunity-cards";

export const Route = createFileRoute("/opportunities")({
  head: () => ({ meta: [{ title: "Work on public projects · OpenGov Namibia" }, { name: "description", content: "Jobs and subcontracts created by public projects, by region and skill, with a readiness checklist for youth-owned businesses." }, { property: "og:title", content: "Work on public projects · OpenGov Namibia" }, { property: "og:description", content: "Jobs and subcontracts created by public projects, by region and skill, with a readiness checklist for youth-owned businesses." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Opportunities,
});

const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={`rounded-full border px-3 py-1 text-sm ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>{children}</button>
);

function Opportunities() {
  const { tenders, jobs: tenderJobs } = useLedger();
  const [kind, setKind] = useState<"jobs" | "subcontracts">("jobs");
  const [region, setRegion] = useState("All");
  const [skill, setSkill] = useState<Skill | "All">("All");
  const [youthOnly, setYouthOnly] = useState(false);
  const totals = jobsTotals(tenders, tenderJobs);
  const regions = ["All", ...new Set(tenders.map((t) => t.region))];
  const rows = tenderJobs.flatMap((j) => {
    const t = tenders.find((x) => x.tender_id === j.tender_id);
    return t && (region === "All" || t.region === region) ? [{ t, j }] : [];
  });
  const jobs = rows.flatMap(({ t, j }) => j.openings.filter((o) => skill === "All" || o.skill === skill).map((o) => ({ t, o })));
  const subs = rows.flatMap(({ t, j }) => j.subcontracts.filter((s) => !youthOnly || s.youth_reserved).map((s) => ({ t, s })));
  return (<>
    <PageHead kicker="Public money → local work" title="Work on public projects" sub="Every public project creates jobs and smaller contracts. Find the ones near you." />
    <div className="mb-8 grid gap-4 sm:grid-cols-3">
      <Stat label="Open positions" value={String(totals.openPositions)} note="on active public projects" />
      <Stat label="Subcontracts" value={String(totals.subcontracts)} note="open to small businesses" />
      <Stat label="Youth on sites now" value={String(totals.youth)} note={`of ${totals.workers} workers counted`} />
    </div>
    <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Type"><Chip on={kind === "jobs"} onClick={() => setKind("jobs")}>Jobs</Chip><Chip on={kind === "subcontracts"} onClick={() => setKind("subcontracts")}>Subcontracts for SMEs</Chip></div>
    <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Region">{regions.map((r) => <Chip key={r} on={r === region} onClick={() => setRegion(r)}>{r}</Chip>)}</div>
    {kind === "jobs"
      ? <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Skill">{(["All", ...SKILLS] as const).map((s) => <Chip key={s} on={s === skill} onClick={() => setSkill(s)}>{s}</Chip>)}</div>
      : <label className="mb-6 flex items-center gap-2 text-sm"><input type="checkbox" checked={youthOnly} onChange={(e) => setYouthOnly(e.target.checked)} />Only packages reserved for youth-owned SMEs</label>}
    <div className="grid gap-4 md:grid-cols-2">
      {kind === "jobs"
        ? jobs.map(({ t, o }) => <OpeningCard key={t.tender_id + o.role} opening={o} tender={t} />)
        : subs.map(({ t, s }) => <SubcontractCard key={t.tender_id + s.package} sub={s} tender={t} />)}
    </div>
    {(kind === "jobs" ? jobs : subs).length === 0 && <p className="border-t border-border py-6 text-sm text-muted-foreground">Nothing matches these filters yet.</p>}
  </>);
}
