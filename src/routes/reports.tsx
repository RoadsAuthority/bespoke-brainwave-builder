import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useLedger } from "@/lib/session";
import { PageHead } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { UpdateForm, UpdatesTimeline } from "@/components/updates";

export const Route = createFileRoute("/reports")({
  validateSearch: (search: Record<string, unknown>): { tender?: string } => {
    const tender = search["tender"];
    return typeof tender === "string" && tender.length <= 60 ? { tender } : {};
  },
  head: () => ({ meta: [{ title: "Citizen reports · OpenGov Namibia" }, { name: "description", content: "Residents and ministries share timestamped observations and photo evidence from Namibia's public project sites." }, { property: "og:title", content: "Citizen reports · OpenGov Namibia" }, { property: "og:description", content: "Residents and ministries share timestamped observations and photo evidence from Namibia's public project sites." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Reports,
});

function Reports() {
  const { tenders } = useLedger();
  const search = Route.useSearch();
  const queryClient = useQueryClient();
  const preset = tenders.some((t) => t.tender_id === search.tender) ? search.tender : undefined;
  return (<>
    <PageHead kicker="Module 6" title="Citizen ground-truthing" sub="Live near a project? Show everyone what's really happening, with photos." />
    <div className="grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <UpdateForm tenders={tenders} defaultTenderId={preset} />
      <section className="min-w-0 space-y-3" aria-label="Progress feed">
        <div className="flex items-center justify-between"><h2 className="font-display text-xl">Latest from project sites</h2><Button type="button" variant="ghost" size="sm" onClick={() => queryClient.invalidateQueries({ queryKey: ["updates"] })}>Refresh</Button></div>
        <UpdatesTimeline />
      </section>
    </div>
  </>);
}
