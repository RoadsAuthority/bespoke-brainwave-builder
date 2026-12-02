import { createFileRoute } from "@tanstack/react-router";
import { PageHead } from "@/components/ui-bits";
import { DocumentUploadForm } from "@/components/documents";

export const Route = createFileRoute("/admin/documents/new")({ component: NewDocument });

function NewDocument() {
  return (<>
    <PageHead kicker="Documents" title="Add a document" sub="The PDF's text is read on your device; only the text is uploaded. Scanned PDFs (pictures of pages) have no text to read." />
    <div className="max-w-3xl"><DocumentUploadForm /></div>
  </>);
}
