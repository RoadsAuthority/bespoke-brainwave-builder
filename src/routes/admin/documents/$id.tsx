import { createFileRoute, Link } from "@tanstack/react-router";
import { getDocument } from "@/lib/documents.functions";
import { PageHead } from "@/components/ui-bits";
import { DocumentEditor, DocumentSummary } from "@/components/documents";

export const Route = createFileRoute("/admin/documents/$id")({
  loader: ({ params }) => getDocument({ data: { id: params.id } }),
  component: EditDocument,
});

function EditDocument() {
  const { doc, aiReady } = Route.useLoaderData();
  if (!doc) return <p className="py-10 text-center text-muted-foreground">Document not found, or it belongs to another ministry. <Link to="/admin/documents" className="text-primary underline">Back</Link></p>;
  return (<>
    <PageHead kicker="Document" title={doc.title} />
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <div className="min-w-0"><DocumentEditor key={`${doc.id}-${doc.updated_at}`} doc={doc} aiReady={aiReady} /></div>
      <div className="min-w-0 lg:sticky lg:top-4">
        <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-muted-foreground">Public preview (last saved)</h2>
        <div className="rounded-lg border border-dashed border-border p-5">
          {doc.headline && <h3 className="mb-4 font-display text-2xl">{doc.headline}</h3>}
          <DocumentSummary doc={doc} />
        </div>
      </div>
    </div>
  </>);
}
