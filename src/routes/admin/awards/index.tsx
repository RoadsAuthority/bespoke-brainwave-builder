import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { listAwardNotices } from "@/lib/tenders.functions";
import { Badge, PageHead } from "@/components/ui-bits";

export const Route = createFileRoute("/admin/awards/")({
  loader: () => listAwardNotices(),
  component: AdminAwards,
});

const FILTERS = { todo: "To check", published: "Published", all: "All" } as const;
type Filter = keyof typeof FILTERS;

function AdminAwards() {
  const notices = Route.useLoaderData();
  const [filter, setFilter] = useState<Filter>("todo");
  const [term, setTerm] = useState("");
  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  const list = notices.filter((n) => (filter === "all" || (filter === "published" ? !!n.award : !n.award))
    && words.every((w) => `${n.title} ${n.reference ?? ""} ${n.ai_winners.join(" ")}`.toLowerCase().includes(w)));
  const counts = { todo: notices.filter((n) => !n.award).length, published: notices.filter((n) => n.award).length, all: notices.length };
  return (<>
    <PageHead kicker="Awards" title="Who won each government tender" sub="Award notices imported from the CPBN. The AI reads the winners and amounts from each notice; you check them against the original and publish them on the public award page." />
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {(Object.keys(FILTERS) as Filter[]).map((f) => (
        <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-md px-3 py-1.5 text-sm ${filter === f ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-muted"}`}>{FILTERS[f]} <span className="font-mono text-xs">{counts[f]}</span></button>))}
      <label className="relative ml-auto min-w-0 flex-1 sm:max-w-xs"><Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
        <input className="w-full rounded-md border border-input bg-background py-2 pr-3 pl-8 text-sm" placeholder="Search" value={term} onChange={(e) => setTerm(e.target.value)} /></label>
    </div>
    {!notices.length ? <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No award notices imported yet. A superadmin can import them under Tender imports.</p> :
    <ul className="divide-y divide-border rounded-lg border border-border bg-card">{list.slice(0, 200).map((n) => (
      <li key={n.id}><Link to="/admin/awards/$id" params={{ id: n.id }} className="flex flex-wrap items-center gap-3 p-3 text-sm hover:bg-muted/60">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{n.title}</p>
          <p className="text-xs text-muted-foreground"><span className="font-mono">{n.reference}</span>
            {n.award ? ` · ${n.award.winners.map((w) => w.name).slice(0, 2).join(", ")}${n.award.winners.length > 2 ? ` +${n.award.winners.length - 2}` : ""}`
              : n.ai_winner_count ? ` · AI read: ${n.ai_winners.slice(0, 2).join(", ")}${n.ai_winner_count > 2 ? ` +${n.ai_winner_count - 2}` : ""}` : ""}</p>
        </div>
        <div className="flex flex-wrap gap-1">
          {n.award ? <Badge tone="ok">Published</Badge> : n.ai_read ? <Badge tone="warn">Ready to check</Badge> : n.ai_pending ? <Badge>AI reading soon</Badge> : n.ai_error ? <Badge tone="danger">AI couldn't read</Badge> : <Badge>Not read</Badge>}
          {n.tracked_by && <Badge>Tracked</Badge>}
        </div>
        <ChevronRight className="size-4 text-muted-foreground" />
      </Link></li>))}
      {!list.length && <li className="p-4 text-sm text-muted-foreground">Nothing here.</li>}
    </ul>}
  </>);
}
