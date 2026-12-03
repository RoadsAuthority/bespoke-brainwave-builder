import { createFileRoute, Link } from "@tanstack/react-router";
import { redFlags, contractorName, tenderSlug } from "@/lib/data";
import { useLedger } from "@/lib/session";

const LABEL = { mismatch: "Payment ahead of progress", overrun: "Budget overrun", hiring: "Local hiring shortfall", late: "Past completion date", behind: "Behind schedule" } as const;
import { PageHead, Badge } from "@/components/ui-bits";
export const Route = createFileRoute("/red-flags")({ head: () => ({ meta: [{ title: "Audit red flags · OpenGov Namibia" }, { name: "description", content: "Automatic alerts for projects paid ahead of physical progress, awarded above budget, or short of promised local jobs." }, { property: "og:title", content: "Audit red flags · OpenGov Namibia" }, { property: "og:description", content: "Automatic alerts for projects paid ahead of physical progress, awarded above budget, or short of promised local jobs." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: Flags });
function Flags() {
  const L = useLedger();
  const flags = redFlags(L.tenders, L.jobs);
  return (<>
    <PageHead kicker="Module 5" title="Automated audit red flags" sub="Payment ahead of progress by more than 20 points, awards above the budgeted estimate, fewer than half the promised local jobs on site once work is past 20%, contracts past their completion date, or contract time used running more than 25 points ahead of work done." />
    <div className="space-y-3">{flags.map((f, i) => (
      <div key={i} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-l-4 border-destructive bg-card p-4">
        <div><Badge tone={f.kind === "overrun" ? "warn" : "danger"}>{LABEL[f.kind]}</Badge><p className="mt-2 font-medium"><Link to="/projects/$slug" params={{ slug: tenderSlug(f.tender) }} className="hover:underline">{f.tender.title}</Link></p><p className="text-xs text-muted-foreground">{f.tender.tender_id} · {contractorName(L, f.tender.contractor_id)}</p></div>
        <p className="font-mono text-sm">{f.detail}</p>
      </div>))}</div>
  </>);
}
