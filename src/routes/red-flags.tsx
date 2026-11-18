import { createFileRoute } from "@tanstack/react-router";
import { redFlags, contractorById } from "@/lib/data";
import { PageHead, Badge } from "@/components/ui-bits";
export const Route = createFileRoute("/red-flags")({ head: () => ({ meta: [{ title: "Audit red flags · OpenGov Namibia" }, { name: "description", content: "Automatic alerts for tenders paid ahead of physical progress or awarded above budget." }, { property: "og:title", content: "Audit red flags · OpenGov Namibia" }, { property: "og:description", content: "Automatic alerts for tenders paid ahead of physical progress or awarded above budget." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: Flags });
function Flags() {
  const flags = redFlags();
  return (<>
    <PageHead kicker="Module 5" title="Automated audit red flags" sub="Payment ahead of progress by more than 20 points, or awards above the budgeted estimate." />
    <div className="space-y-3">{flags.map((f, i) => (
      <div key={i} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-l-4 border-destructive bg-card p-4">
        <div><Badge tone={f.kind === "mismatch" ? "danger" : "warn"}>{f.kind === "mismatch" ? "Payment ahead of progress" : "Budget overrun"}</Badge><p className="mt-2 font-medium">{f.tender.title}</p><p className="text-xs text-muted-foreground">{f.tender.tender_id} · {contractorById(f.tender.contractor_id).company_name}</p></div>
        <p className="font-mono text-sm">{f.detail}</p>
      </div>))}</div>
  </>);
}
