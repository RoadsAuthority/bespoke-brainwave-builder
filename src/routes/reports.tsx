import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { queryOptions, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Camera, MapPin, Send, X, LogOut } from "lucide-react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { tenders, OBS } from "@/lib/data";
import { PageHead, Badge } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { ReportPhoto } from "@/components/report-photo";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { listReports } from "@/lib/reports.functions";
import { reportInput, validatePhoto } from "@/lib/report-validation";

const reportsQuery = queryOptions({ queryKey: ["citizen-reports"], queryFn: () => listReports(), staleTime: 10000 });
export const Route = createFileRoute("/reports")({
  loader: ({ context }) => context.queryClient.ensureQueryData(reportsQuery),
  head: () => ({ meta: [{ title: "Citizen reports · OpenGov Namibia" }, { name: "description", content: "Residents share timestamped observations and photo evidence from Namibia's public project sites." }, { property: "og:title", content: "Citizen reports · OpenGov Namibia" }, { property: "og:description", content: "Residents share timestamped observations and photo evidence from Namibia's public project sites." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: Reports,
});
function Reports() {
  const { data: reports } = useSuspenseQuery(reportsQuery);
  const queryClient = useQueryClient();
  const { data: user } = useQuery({ queryKey: ["report-user"], queryFn: async () => (await supabase.auth.getUser()).data.user });
  const [f, setF] = useState({ tender_id: tenders[0]?.tender_id ?? "", observation_status: OBS[0] ?? "", comment: "", gps: "" });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const locate = () => {
    setError("");
    if (!navigator.geolocation) { setError("Location is unavailable on this device."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition((p) => {
      setF((x) => ({ ...x, gps: `${p.coords.latitude.toFixed(4)}, ${p.coords.longitude.toFixed(4)}` })); setLocating(false);
    }, () => { setError("Could not get your location. Allow location access or enter coordinates yourself."); setLocating(false); }, { timeout: 10000 });
  };
  const signIn = async (provider: "google" | "lovable") => {
    setError("");
    const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: `${window.location.origin}/reports` });
    if (result.error) setError("Sign-in failed. Please try again.");
    else if (!result.redirected) await queryClient.invalidateQueries({ queryKey: ["report-user"] });
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setSuccess("");
    if (!user) { setError("Sign in to publish your report."); return; }
    const parsed = reportInput.safeParse(f);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Check your report."); return; }
    if (file) { const issue = validatePhoto(file); if (issue) { setError(issue); return; } }
    setBusy(true);
    let photoPath: string | null = null;
    try {
      if (file) {
        const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[file.type] ?? "jpg";
        photoPath = `${user.id}/${crypto.randomUUID()}.${extension}`;
        const upload = await supabase.storage.from("citizen-photos").upload(photoPath, file, { contentType: file.type });
        if (upload.error) { photoPath = null; throw new Error("Photo upload failed. Please try again."); }
      }
      const { error: saveError } = await supabase.from("citizen_reports").insert({ ...parsed.data, user_id: user.id, photo_path: photoPath });
      if (saveError) throw new Error("Report could not be saved. Please try again.");
      setSuccess("Report published."); setF((x) => ({ ...x, comment: "", gps: "" })); setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      photoPath = null;
      await queryClient.invalidateQueries({ queryKey: ["citizen-reports"] });
    } catch (err) {
      if (photoPath) await supabase.storage.from("citizen-photos").remove([photoPath]);
      setError(err instanceof Error ? err.message : "Report could not be saved.");
    } finally { setBusy(false); }
  };
  const input = "mt-1 w-full min-w-0 rounded-md border border-input bg-card px-3 py-2 text-sm";
  return (<>
    <PageHead kicker="Module 6" title="Citizen ground-truthing" sub="Live near a project? Tell everyone what's really happening." />
    <div className="grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <form onSubmit={submit} className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-5">
        <h2 className="font-display text-xl">Submit an observation</h2>
        {!user ? <div className="space-y-2 border-b border-border pb-4">
          <p className="text-sm text-muted-foreground">Sign in to publish a report.</p>
          <Button type="button" variant="outline" className="google-sign-in w-full" onClick={() => signIn("google")}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>Continue with Google
          </Button>
          <Button type="button" variant="outline" className="w-full" onClick={() => signIn("lovable")}><LovableMark />Continue with Lovable</Button>
        </div> : <div className="flex min-w-0 items-center justify-between gap-2 border-b border-border pb-3"><span className="break-all text-xs text-muted-foreground">{user.email}</span><Button type="button" variant="ghost" size="icon" aria-label="Sign out" title="Sign out" onClick={async () => { await supabase.auth.signOut(); }}><LogOut /></Button></div>}
        <fieldset disabled={busy} className="min-w-0 space-y-3">
        <label className="block text-sm">Project<select className={input} value={f.tender_id} onChange={(e) => setF({ ...f, tender_id: e.target.value })}>{tenders.map((t) => <option key={t.tender_id} value={t.tender_id}>{t.title}</option>)}</select></label>
        <label className="block text-sm">What did you see?<select className={input} value={f.observation_status} onChange={(e) => setF({ ...f, observation_status: e.target.value })}>{OBS.map((o) => <option key={o}>{o}</option>)}</select></label>
        <label className="block text-sm">Comment<textarea required maxLength={2000} rows={4} className={input} value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} /></label>
        <label className="block text-sm">GPS coordinates (optional)<div className="flex items-center gap-2"><input className={input} placeholder="Latitude, longitude" value={f.gps} maxLength={100} onChange={(e) => setF({ ...f, gps: e.target.value })} /><Button type="button" variant="outline" size="icon" disabled={locating} aria-label="Use my location" title="Use my location" onClick={locate}><MapPin /></Button></div></label>
        <input ref={fileInput} type="file" className="hidden" accept="image/jpeg,image/png,image/webp" aria-label="Photo evidence" onChange={(e) => { const chosen = e.target.files?.[0]; if (!chosen) return; const issue = validatePhoto(chosen); setError(issue ?? ""); if (issue) { e.target.value = ""; return; } setFile(chosen); }} />
        <div className="flex flex-wrap items-center gap-2"><Button type="button" variant="outline" onClick={() => fileInput.current?.click()}><Camera />Add photo</Button><span className="text-xs text-muted-foreground">JPEG, PNG, WebP · up to 10 MB</span></div>
        {file && <div className="flex min-w-0 items-center gap-2"><span className="min-w-0 flex-1 break-all text-xs">{file.name}</span><Button type="button" variant="ghost" size="icon" aria-label="Remove photo" onClick={() => { setFile(null); if (fileInput.current) fileInput.current.value = ""; }}><X /></Button></div>}
        </fieldset>
        <p className="text-xs text-muted-foreground">Your comment, photo, and coordinates will be public.</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {success && <p role="status" className="text-sm text-ok">{success}</p>}
        <Button disabled={busy || !user} className="w-full"><Send />{busy ? "Publishing…" : "Publish report"}</Button>
      </form>
      <section className="min-w-0 space-y-3" aria-label="Citizen report feed"><div className="flex items-center justify-between"><h2 className="font-display text-xl">Public observations</h2><Button type="button" variant="ghost" size="sm" onClick={() => queryClient.invalidateQueries({ queryKey: ["citizen-reports"] })}>Refresh</Button></div>
        {!reports.length && <p className="border-t border-border py-6 text-sm text-muted-foreground">No reports yet.</p>}
        {reports.map((r) => (
        <article key={r.report_id} className="rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><Badge tone={r.observation_status === "Completed" ? "ok" : r.observation_status === "Active construction" ? "muted" : "danger"}>{r.observation_status}</Badge><time dateTime={r.timestamp} className="font-mono text-xs text-muted-foreground">{new Date(r.timestamp).toISOString().slice(0, 16).replace("T", " ")} UTC</time></div>
          <p className="mt-2 text-sm font-medium">{tenders.find((t) => t.tender_id === r.tender_id)?.title}</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm">{r.comment}</p>{r.gps && <p className="mt-2 flex items-center gap-1 break-all font-mono text-xs text-muted-foreground"><MapPin className="size-3 shrink-0" />{r.gps}</p>}
          {r.photo_path && <ReportPhoto path={r.photo_path} title={tenders.find((t) => t.tender_id === r.tender_id)?.title ?? "Public project"} />}
        </article>))}</section>
    </div>
  </>);
}
