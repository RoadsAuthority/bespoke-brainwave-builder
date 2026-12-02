import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { commitmentSummary, suggestRating } from "@/lib/commitments";
import { RATINGS, type Rating } from "@/lib/data";
import { useLedger } from "@/lib/session";
import { PageHead, Stat } from "@/components/ui-bits";
import { CommitmentCard } from "@/components/commitments";

const title = "Government commitments · OpenGov Namibia";
const description = "What each ministry promised, who is responsible, the deadline, and quarterly green/amber/red progress, checked against evidence from the ground.";

export const Route = createFileRoute("/commitments/")({
  head: () => ({ meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Commitments,
});

const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={`rounded-full border px-3 py-1 text-sm ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>{children}</button>
);
const LABEL: Record<Rating | "all" | "mismatch", string> = { all: "All", green: "On track", amber: "At risk", red: "Off track", mismatch: "Rating doesn't match evidence" };

function Commitments() {
  const L = useLedger();
  const now = new Date();
  const [vote, setVote] = useState("All");
  const [filter, setFilter] = useState<Rating | "all" | "mismatch">("all");
  const sum = commitmentSummary(L, L.commitments, now);
  const votes = ["All", ...new Set(L.commitments.map((c) => c.vote_id))];
  const list = L.commitments.filter((c) => {
    if (vote !== "All" && c.vote_id !== vote) return false;
    if (filter === "all") return true;
    const s = suggestRating(L, c, now);
    return filter === "mismatch" ? s.mismatch : s.rating === filter;
  });
  return (<>
    <PageHead kicker="Promises → progress" title="Government commitments" sub="What each ministry promised, who answers for it, and by when. Ministries rate themselves every quarter; we check that rating against payments, project progress and reports from residents." />
    <div className="mb-8 grid gap-4 sm:grid-cols-4">
      <Stat label="On track" value={String(sum.green)} note="by the evidence" />
      <Stat label="At risk / off track" value={`${sum.amber} / ${sum.red}`} />
      <Stat label="Rating doesn't match evidence" value={String(sum.mismatches)} note="ministry's rating is too optimistic" />
      <Stat label="Overdue quarterly reports" value={String(sum.overdueReports)} note="more than 30 days after quarter end" />
    </div>
    <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Rating">{(["all", ...RATINGS, "mismatch"] as const).map((r) => <Chip key={r} on={filter === r} onClick={() => setFilter(r)}>{LABEL[r]}</Chip>)}</div>
    <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Ministry">{votes.map((v) => <Chip key={v} on={vote === v} onClick={() => setVote(v)}>{v === "All" ? "All ministries" : v}</Chip>)}</div>
    <div className="grid gap-4 md:grid-cols-2">{list.map((c) => <CommitmentCard key={c.id} L={L} c={c} now={now} />)}</div>
    {!list.length && <p className="border-t border-border py-6 text-sm text-muted-foreground">No commitments match these filters.</p>}
    <p className="mt-8 text-xs text-muted-foreground">How "Evidence says" works: we compare the share of the target reached with the share of time used (within 10 points is on track, within 25 at risk), then lower the rating if linked projects are stalled or carry red flags, and mark it off track if the deadline passes short of the target.</p>
  </>);
}
