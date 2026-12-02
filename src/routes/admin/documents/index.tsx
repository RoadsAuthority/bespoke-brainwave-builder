import { createFileRoute, Link } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { listDocuments } from "@/lib/documents.functions";
import { DOC_KIND_LABEL, publishProblems } from "@/lib/documents";
import { ministryName } from "@/lib/data";
import { useLedger } from "@/lib/session";
import { Badge, PageHead } from "@/components/ui-bits";

export const Route = createFileRoute("/admin/documents/")({
  loader: () => listDocuments({ data: { scope: "admin" } }),
  component: AdminDocuments,
});

function AdminDocuments() {
  const docs = Route.useLoaderData();
  const L = useLedger();
  return (<>
    <PageHead kicker="Documents" title="Long documents, in plain language" sub="Upload a public report or budget document. The AI drafts a summary that quotes the document; you check it and publish." />
    <Link to="/admin/documents/new" className="mb-6 inline-flex items-center gap-1 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"><Plus className="size-4" />Add a document</Link>
    {!docs.length ? <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No documents yet.</p> :
    <div className="overflow-x-auto rounded-lg border border-border bg-card"><table className="w-full text-sm">
      <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Document</th><th className="p-3">Status</th><th className="p-3"><span className="sr-only">Edit</span></th></tr></thead>
      <tbody>{docs.map((d) => {
        const todo = d.status === "draft" ? publishProblems(d).length : 0;
        return (
        <tr key={d.id} className="border-t border-border align-top">
          <td className="p-3"><p className="font-medium">{d.title}</p><p className="text-xs text-muted-foreground">{DOC_KIND_LABEL[d.kind]} · {d.vote_id} {ministryName(L, d.vote_id)} · {d.page_count} pages</p></td>
          <td className="p-3">{d.status === "published" ? <Badge tone="ok">Published</Badge> : <Badge tone="warn">Draft</Badge>}
            {todo > 0 && <p className="mt-1 text-xs text-muted-foreground">{d.summary ? `${todo} thing${todo > 1 ? "s" : ""} to fix` : "No summary yet"}</p>}</td>
          <td className="p-3"><Link to="/admin/documents/$id" params={{ id: d.id }} aria-label={`Open ${d.title}`} className="inline-flex rounded p-1.5 hover:bg-muted"><Pencil className="size-4" /></Link></td>
        </tr>); })}</tbody>
    </table></div>}
  </>);
}
