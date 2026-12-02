import { createFileRoute, Link } from "@tanstack/react-router";
import { Pencil } from "lucide-react";
import { getDocument } from "@/lib/documents.functions";
import { DOC_KIND_LABEL } from "@/lib/documents";
import { ministryName } from "@/lib/data";
import { canManage } from "@/lib/auth-types";
import { useLedger, useMe } from "@/lib/session";
import { PageHead } from "@/components/ui-bits";
import { DocumentSummary } from "@/components/documents";

export const Route = createFileRoute("/documents/$id")({
  loader: ({ params }) => getDocument({ data: { id: params.id } }),
  head: ({ loaderData }) => {
    const d = loaderData?.doc;
    const title = `${d?.headline || d?.title || "Document"} · OpenGov Namibia`;
    const description = d?.summary.slice(0, 160) || "A government document, summarised in plain language.";
    return { meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "article" }] };
  },
  component: DocumentPage,
});

function DocumentPage() {
  const { doc } = Route.useLoaderData();
  const L = useLedger();
  const me = useMe();
  if (!doc) return (<div className="py-16 text-center"><h1 className="font-display text-3xl">Document not found</h1><Link to="/documents" className="mt-6 inline-block text-primary underline">All documents</Link></div>);
  const commitment = L.commitments.find((c) => c.id === doc.commitment_id);
  return (<div className="max-w-3xl">
    <PageHead kicker={`${DOC_KIND_LABEL[doc.kind]} · ${ministryName(L, doc.vote_id)}`} title={doc.headline || doc.title} sub={doc.headline ? doc.title : undefined} />
    <div className="mb-6 flex flex-wrap items-center gap-3 text-sm">
      {commitment && <Link to="/commitments/$id" params={{ id: commitment.id }} className="text-primary underline">Reports on: {commitment.title}</Link>}
      {canManage(me, doc.vote_id) && <Link to="/admin/documents/$id" params={{ id: doc.id }} className="ml-auto inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5"><Pencil className="size-4" />Edit</Link>}
    </div>
    <DocumentSummary doc={doc} />
  </div>);
}
