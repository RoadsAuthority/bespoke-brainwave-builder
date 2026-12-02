import { createFileRoute } from "@tanstack/react-router";
import { PageHead } from "@/components/ui-bits";
import { UpdatesTimeline } from "@/components/updates";
import { useMe } from "@/lib/session";

export const Route = createFileRoute("/admin/moderation")({ component: Moderation });

function Moderation() {
  const me = useMe();
  return (<>
    <PageHead kicker="Moderation" title="Updates & citizen reports" sub={me?.role === "superadmin" ? "Every update on every project. Hide anything abusive, false or unsafe; hidden items disappear from public pages and the API." : "Updates on your ministry's projects. Hide anything abusive, false or unsafe."} />
    <div className="max-w-3xl"><UpdatesTimeline moderation /></div>
  </>);
}
