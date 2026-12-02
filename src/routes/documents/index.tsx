import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { listDocuments } from "@/lib/documents.functions";
import { DOC_KINDS, DOC_KIND_LABEL } from "@/lib/documents";
import { useLedger } from "@/lib/session";
import { PageHead } from "@/components/ui-bits";
import { DocumentCard } from "@/components/documents";

const description = "Long government reports and budget documents, summarised in plain language. Every point quotes the original.";
export const Route = createFileRoute("/documents/")({
  loader: () => listDocuments({ data: { scope: "public" } }),
  head: () => ({ meta: [{ title: "Documents, made readable · OpenGov Namibia" }, { name: "description", content: description }, { property: "og:title", content: "Documents, made readable · OpenGov Namibia" }, { property: "og:description", content: description }, { property: "og:type", content: "website" }] }),
  component: Documents,
});

function Documents() {
  const docs = Route.useLoaderData();
  const L = useLedger();
  const [kind, setKind] = useState("");
  const [vote, setVote] = useState("");
  const shown = docs.filter((d) => (!kind || d.kind === kind) && (!vote || d.vote_id === vote));
  const select = "rounded-md border border-input bg-background px-3 py-2 text-sm";
  return (<>
    <PageHead kicker="Documents" title="Hundreds of pages, in a few minutes' reading." sub="Ministry reports and budget documents, summarised in plain English. Every key point quotes the original, so you can check it." />
    <div className="mb-6 flex flex-wrap gap-2">
      <select aria-label="Type of document" className={select} value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All types</option>{DOC_KINDS.map((k) => <option key={k} value={k}>{DOC_KIND_LABEL[k]}</option>)}</select>
      <select aria-label="Ministry" className={select} value={vote} onChange={(e) => setVote(e.target.value)}><option value="">All ministries</option>{L.votes.map((v) => <option key={v.vote_id} value={v.vote_id}>{v.ministry}</option>)}</select>
    </div>
    {!shown.length ? <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{docs.length ? "No documents match." : "No documents have been published yet."}</p> :
      <div className="grid gap-3 md:grid-cols-2">{shown.map((d) => <DocumentCard key={d.id} L={L} doc={d} />)}</div>}
  </>);
}
