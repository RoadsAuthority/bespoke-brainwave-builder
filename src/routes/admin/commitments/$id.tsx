import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { ExternalLink, Trash2 } from "lucide-react";
import { canManage } from "@/lib/auth-types";
import { deleteCommitment } from "@/lib/commitments.functions";
import { useLedger, useMe } from "@/lib/session";
import { readError } from "@/lib/errors";
import { PageHead } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { CommitmentForm, QuarterlyReportForm } from "@/components/commitment-forms";
import { QuarterTimeline } from "@/components/commitments";

export const Route = createFileRoute("/admin/commitments/$id")({ component: EditCommitment });

function EditCommitment() {
  const { id } = Route.useParams();
  const L = useLedger();
  const me = useMe();
  const router = useRouter();
  const [error, setError] = useState("");
  const c = L.commitments.find((x) => x.id === id);
  if (!c) return <p className="py-10 text-center text-muted-foreground">Commitment not found. <Link to="/admin/commitments" className="text-primary underline">Back</Link></p>;
  if (!canManage(me, c.vote_id)) return <p className="py-10 text-center text-muted-foreground">Only the responsible ministry can manage this commitment.</p>;
  const remove = async () => {
    if (!window.confirm(`Delete "${c.title}" and all its quarterly reports? This cannot be undone.`)) return;
    try { await deleteCommitment({ data: { id: c.id } }); await router.invalidate(); await router.navigate({ to: "/admin/commitments" }); }
    catch (e) { setError(readError(e)); }
  };
  return (<>
    <PageHead kicker="Commitment" title={c.title} />
    <Link to="/commitments/$id" params={{ id: c.id }} className="mb-6 inline-flex items-center gap-1 text-sm text-primary underline"><ExternalLink className="size-4" />View public page</Link>
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <div className="min-w-0 space-y-6">
        <QuarterlyReportForm key={c.id} commitment={c} />
        <section><h2 className="mb-3 font-display text-xl">Filed reports</h2><QuarterTimeline L={L} c={c} now={new Date()} /></section>
      </div>
      <div className="min-w-0 space-y-6">
        <CommitmentForm key={c.id} commitment={c} />
        <section className="rounded-lg border border-destructive/40 p-4">
          <h2 className="font-medium text-destructive">Danger zone</h2>
          {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
          <Button type="button" variant="outline" className="mt-3" onClick={remove}><Trash2 />Delete commitment</Button>
        </section>
      </div>
    </div>
  </>);
}
