import { createFileRoute, Link } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { commitmentSummary } from "@/lib/commitments";
import { useLedger, useMe } from "@/lib/session";
import { DemoTag, PageHead, Stat } from "@/components/ui-bits";
import { RatingBadge } from "@/components/commitments";

export const Route = createFileRoute("/admin/commitments/")({ component: AdminCommitments });

function AdminCommitments() {
  const L = useLedger();
  const me = useMe()!;
  const now = new Date();
  const mine = me.role === "superadmin" ? L.commitments : L.commitments.filter((c) => c.vote_id === me.vote_id);
  const sum = commitmentSummary(L, mine, now);
  return (<>
    <PageHead kicker="Commitments" title="Promises and quarterly reports" sub="File a green/amber/red report each quarter, within 30 days of the quarter ending. Late reports show publicly as overdue." />
    <div className="mb-6 grid gap-4 sm:grid-cols-3">
      <Stat label="Commitments" value={String(mine.length)} />
      <Stat label="Overdue reports" value={String(sum.overdueReports)} />
      <Stat label="Rating doesn't match evidence" value={String(sum.mismatches)} />
    </div>
    <Link to="/admin/commitments/new" className="mb-6 inline-flex items-center gap-1 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"><Plus className="size-4" />New commitment</Link>
    {!mine.length ? <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No commitments yet.</p> :
    <div className="overflow-x-auto rounded-lg border border-border bg-card"><table className="w-full text-sm">
      <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Commitment</th><th className="p-3">Ministry says</th><th className="p-3">Evidence says</th><th className="p-3">Overdue</th><th className="p-3"><span className="sr-only">Edit</span></th></tr></thead>
      <tbody>{sum.rows.map(({ c, s, overdue }) => (
        <tr key={c.id} className="border-t border-border align-top">
          <td className="p-3"><p className="font-medium">{c.title}<DemoTag show={c.is_demo} /></p><p className="text-xs text-muted-foreground">{c.vote_id} · due {c.due_date}</p></td>
          <td className="p-3"><RatingBadge rating={s.selfRating} /></td>
          <td className="p-3"><RatingBadge rating={s.rating} />{s.mismatch && <p className="mt-1 text-xs text-destructive">Doesn't match</p>}</td>
          <td className={`p-3 font-mono ${overdue ? "text-destructive" : ""}`}>{overdue}</td>
          <td className="p-3"><Link to="/admin/commitments/$id" params={{ id: c.id }} aria-label={`Edit ${c.title}`} className="inline-flex rounded p-1.5 hover:bg-muted"><Pencil className="size-4" /></Link></td>
        </tr>))}</tbody>
    </table></div>}
  </>);
}
