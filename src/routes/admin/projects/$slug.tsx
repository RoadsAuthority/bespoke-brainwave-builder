import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { ExternalLink, Trash2 } from "lucide-react";
import { tenderBySlug } from "@/lib/data";
import { canManage } from "@/lib/auth-types";
import { deleteProject } from "@/lib/admin.functions";
import { useLedger, useMe } from "@/lib/session";
import { readError } from "@/lib/errors";
import { PageHead } from "@/components/ui-bits";
import { ProjectForm } from "@/components/project-form";
import { UpdateForm, UpdatesTimeline } from "@/components/updates";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/projects/$slug")({
  validateSearch: (s: Record<string, unknown>): { saved?: boolean } => (s["saved"] === true || s["saved"] === "true" ? { saved: true } : {}),
  component: EditProject,
});

function EditProject() {
  const { slug } = Route.useParams();
  const { saved } = Route.useSearch();
  const L = useLedger();
  const me = useMe();
  const router = useRouter();
  const [error, setError] = useState("");
  const t = tenderBySlug(L, slug);
  if (!t) return <p className="py-10 text-center text-muted-foreground">Project not found. <Link to="/admin" className="text-primary underline">Back to dashboard</Link></p>;
  if (!canManage(me, t.vote_id)) return <p className="py-10 text-center text-muted-foreground">You can only manage your own ministry's projects.</p>;
  const remove = async () => {
    if (!window.confirm(`Delete "${t.title}" and all its updates and photos? This cannot be undone.`)) return;
    try { await deleteProject({ data: { tender_id: t.tender_id } }); await router.invalidate(); await router.navigate({ to: "/admin" }); }
    catch (e) { setError(readError(e)); }
  };
  return (<>
    <PageHead kicker={t.tender_id} title={t.title} />
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <Link to="/projects/$slug" params={{ slug }} className="inline-flex items-center gap-1 text-sm text-primary underline"><ExternalLink className="size-4" />View public page</Link>
      {saved && <p role="status" className="text-sm text-ok">Saved.</p>}
    </div>
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <ProjectForm key={t.tender_id} project={t} />
      <div className="min-w-0 space-y-6">
        <UpdateForm key={t.tender_id} tenders={[t]} defaultTenderId={t.tender_id} lockProject />
        <section><h2 className="mb-3 font-display text-xl">Timeline (including hidden)</h2><UpdatesTimeline tenderId={t.tender_id} moderation /></section>
        <section className="rounded-lg border border-destructive/40 p-4">
          <h2 className="font-medium text-destructive">Danger zone</h2>
          {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
          <Button type="button" variant="outline" className="mt-3" onClick={remove}><Trash2 />Delete project</Button>
        </section>
      </div>
    </div>
  </>);
}
