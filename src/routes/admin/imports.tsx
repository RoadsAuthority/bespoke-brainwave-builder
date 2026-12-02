import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Download, Eye, EyeOff } from "lucide-react";
import { importTendersNow, listImports, setTenderHidden } from "@/lib/tenders.functions";
import { useMe } from "@/lib/session";
import { readError } from "@/lib/errors";
import { Badge, PageHead } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/imports")({ component: AdminImports });

const KEY = ["admin-imports"] as const;
const when = (iso: string) => new Date(iso).toLocaleString("en-NA", { timeZone: "Africa/Windhoek", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function AdminImports() {
  const me = useMe();
  const qc = useQueryClient();
  const router = useRouter();
  const q = useQuery({ queryKey: KEY, queryFn: () => listImports(), enabled: me?.role === "superadmin" });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  if (me?.role !== "superadmin") return <p className="py-10 text-center text-muted-foreground">Only superadmins manage tender imports.</p>;

  const run = async () => {
    setBusy("import"); setError(""); setNotice("");
    try {
      const r = await importTendersNow();
      setNotice(`Imported from CPBN: ${r.found} notices read, ${r.added} new, ${r.updated} refreshed.${r.new_awards ? ` ${r.new_awards} new award${r.new_awards === 1 ? "" : "s"}: the AI is reading ${r.new_awards === 1 ? "it" : "them"} in the background (see New project).` : ""}`);
      await qc.invalidateQueries({ queryKey: KEY }); await router.invalidate();
    } catch (e) { setError(readError(e)); await qc.invalidateQueries({ queryKey: KEY }); } finally { setBusy(""); }
  };
  const hide = async (id: string, hidden: boolean) => {
    setBusy(id); setError("");
    try { await setTenderHidden({ data: { id, hidden } }); await qc.invalidateQueries({ queryKey: KEY }); }
    catch (e) { setError(readError(e)); } finally { setBusy(""); }
  };
  const now = Date.now();

  return (<>
    <PageHead kicker="Imports" title="Official tenders from CPBN" sub="Reads the Central Procurement Board's public lists of open bids and award notices. Titles, dates, references and document names are kept; the documents stay on CPBN's site." />
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <Button type="button" onClick={run} disabled={!!busy}><Download />{busy === "import" ? "Importing…" : "Import from CPBN now"}</Button>
      <Link to="/open-tenders" className="text-sm text-primary underline">Public page</Link>
    </div>
    {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
    {notice && <p role="status" className="mb-4 text-sm text-ok">{notice}</p>}
    <p className="mb-6 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">Daily automatic import: the GitHub Actions workflow <span className="font-mono">import-tenders</span> calls this site once a day. It needs the <span className="font-mono">CRON_SECRET</span> secret set both in Lovable and in the GitHub repository (see AGENTS.md).</p>

    {q.isLoading ? <p className="text-muted-foreground">Loading…</p> : q.data && <>
      <h2 className="mb-3 font-display text-xl">Recent runs</h2>
      {!q.data.runs.length ? <p className="mb-8 text-sm text-muted-foreground">No imports yet.</p> :
      <div className="mb-8 overflow-x-auto rounded-lg border border-border bg-card"><table className="w-full text-sm">
        <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">When</th><th className="p-3">How</th><th className="p-3">Result</th></tr></thead>
        <tbody>{q.data.runs.map((r) => (
          <tr key={r.id} className="border-t border-border align-top">
            <td className="p-3 font-mono text-xs">{when(r.started_at)}</td>
            <td className="p-3">{r.triggered_by === "schedule" ? "Daily schedule" : "Button"}</td>
            <td className="p-3">{r.ok ? <span className="text-ok">{r.found} read · {r.added} new · {r.updated} refreshed</span> : <span className="text-destructive">{r.error}</span>}</td>
          </tr>))}</tbody>
      </table></div>}

      <h2 className="mb-3 font-display text-xl">Imported notices ({q.data.tenders.length})</h2>
      <p className="mb-3 text-sm text-muted-foreground">Hide anything wrong or irrelevant; the next import won't bring it back.</p>
      <div className="overflow-x-auto rounded-lg border border-border bg-card"><table className="w-full text-sm">
        <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Notice</th><th className="p-3">Status</th><th className="p-3"><span className="sr-only">Hide</span></th></tr></thead>
        <tbody>{q.data.tenders.map((t) => (
          <tr key={t.id} className={`border-t border-border align-top ${t.hidden ? "opacity-50" : ""}`}>
            <td className="p-3"><a href={t.source_key} target="_blank" rel="noopener noreferrer" className="hover:underline">{t.title}</a><p className="font-mono text-xs text-muted-foreground">{t.reference ?? "no reference"}</p></td>
            <td className="p-3">{t.status === "awarded" ? <Badge tone="ok">Award notice</Badge> : t.closes_at && new Date(t.closes_at).getTime() > now ? <Badge tone="warn">Open</Badge> : <Badge>Closed</Badge>}{t.hidden && <Badge tone="danger">Hidden</Badge>}</td>
            <td className="p-3"><Button type="button" size="sm" variant="ghost" disabled={busy === t.id} onClick={() => hide(t.id, !t.hidden)} aria-label={t.hidden ? `Show ${t.title}` : `Hide ${t.title}`}>{t.hidden ? <Eye /> : <EyeOff />}</Button></td>
          </tr>))}</tbody>
      </table></div>
    </>}
  </>);
}
