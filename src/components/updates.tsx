import { Link, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Camera, EyeOff, Eye, MapPin, Send, X, ShieldCheck } from "lucide-react";
import { OBS, OFFICIAL_UPDATES, tenderSlug, type Tender } from "@/lib/data";
import { canManage } from "@/lib/auth-types";
import { useLedger, useMe } from "@/lib/session";
import { listUpdates, setUpdateHidden, submitUpdate } from "@/lib/updates.functions";
import { MAX_PHOTOS, validatePhoto } from "@/lib/report-validation";
import { compressImage } from "@/lib/compress-image";
import { readError } from "@/lib/errors";
import { Badge } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";

const updatesKey =(tenderId?: string, moderation?: boolean) => ["updates", tenderId ?? "all", !!moderation] as const;

const tone = (s: string) => (s === "Completed" || s === "Milestone reached" ? "ok" : s === "Active construction" || s === "Progress update" || s === "Payment made" ? "muted" : "danger");

export function UpdatesTimeline({ tenderId, moderation = false }: { tenderId?: string; moderation?: boolean }) {
  const L = useLedger();
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: updatesKey(tenderId, moderation), queryFn: () => listUpdates({ data: { ...(tenderId ? { tender_id: tenderId } : {}), moderation } }), staleTime: 10_000 });
  const [busy, setBusy] = useState<string | null>(null);
  if (q.isPending) return <div className="h-24 animate-pulse rounded-lg bg-muted" />;
  if (q.isError) return <p role="alert" className="text-sm text-destructive">Updates could not be loaded right now.</p>;
  if (!q.data.length) return <p className="border-t border-border py-6 text-sm text-muted-foreground">No updates yet.</p>;
  const toggle = async (id: string, hidden: boolean) => {
    setBusy(id);
    try { await setUpdateHidden({ data: { id, hidden } }); await queryClient.invalidateQueries({ queryKey: ["updates"] }); } finally { setBusy(null); }
  };
  return (
    <div className="space-y-3">{q.data.map((u) => {
      const t = L.tenders.find((x) => x.tender_id === u.tender_id);
      return (
        <article key={u.id} className={`rounded-lg border bg-card p-4 ${u.kind === "official" ? "border-primary/40" : "border-border"} ${u.hidden ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {u.kind === "official" ? <Badge tone="ok"><ShieldCheck className="mr-1 inline size-3" />Official update</Badge> : <Badge>Resident report</Badge>}
              <Badge tone={tone(u.observation_status)}>{u.observation_status}</Badge>
              {u.progress_pct !== null && <span className="font-mono text-xs">→ {u.progress_pct}% built</span>}
              {u.hidden && <Badge tone="warn">Hidden</Badge>}
            </div>
            <time dateTime={u.created_at} className="font-mono text-xs text-muted-foreground">{u.created_at.slice(0, 16).replace("T", " ")} UTC</time>
          </div>
          {!tenderId && t && <p className="mt-2 text-sm font-medium"><Link to="/projects/$slug" params={{ slug: tenderSlug(t) }} className="hover:underline">{t.title}</Link></p>}
          <p className="mt-2 whitespace-pre-wrap break-words text-sm">{u.comment}</p>
          {u.gps && <p className="mt-2 flex items-center gap-1 break-all font-mono text-xs text-muted-foreground"><MapPin className="size-3 shrink-0" />{u.gps}</p>}
          {u.photo_ids.length > 0 && <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{u.photo_ids.map((id) => (
            <a key={id} href={`/api/photos/${id}`} target="_blank" rel="noreferrer"><img src={`/api/photos/${id}`} loading="lazy" alt={`Photo: ${u.observation_status}${t ? `, ${t.title}` : ""}`} className="aspect-square w-full rounded-md bg-muted object-cover" /></a>))}</div>}
          {moderation && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
            <span className="break-all">By {u.author ?? "deleted account"}</span>
            <Button type="button" size="sm" variant="outline" disabled={busy === u.id} onClick={() => toggle(u.id, !u.hidden)}>{u.hidden ? <><Eye />Show</> : <><EyeOff />Hide</>}</Button>
          </div>}
        </article>);
    })}</div>
  );
}

type Photo = { name: string; mime: "image/jpeg"; data: string };

/** One form for both: citizens file a resident report; staff of the owning ministry post an official update. */
export function UpdateForm({ tenders, defaultTenderId, lockProject = false }: { tenders: Tender[]; defaultTenderId?: string | undefined; lockProject?: boolean }) {
  const me = useMe();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tenderId, setTenderId] = useState(defaultTenderId ?? tenders[0]?.tender_id ?? "");
  const tender = tenders.find((t) => t.tender_id === tenderId);
  const official = !!tender && canManage(me, tender.vote_id);
  const options = official ? OFFICIAL_UPDATES : OBS;
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState<string>("");
  const [comment, setComment] = useState("");
  const [gps, setGps] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const chosenStatus = options.includes(status) ? status : options[0]!;
  const input = "mt-1 w-full min-w-0 rounded-md border border-input bg-card px-3 py-2 text-sm";

  if (!me) return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-5">
      <h2 className="font-display text-xl">Post an update</h2>
      <p className="text-sm text-muted-foreground">Sign in to post a report with photos. Your name is never shown publicly.</p>
      <Link to="/login" search={{ redirect: router.state.location.href }} className="inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Sign in or create an account</Link>
    </div>
  );

  const locate = () => {
    setError("");
    if (!navigator.geolocation) { setError("Location is unavailable on this device."); return; }
    navigator.geolocation.getCurrentPosition((p) => setGps(`${p.coords.latitude.toFixed(4)}, ${p.coords.longitude.toFixed(4)}`),
      () => setError("Could not get your location. Allow location access or type the coordinates."), { timeout: 10000 });
  };
  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    setError("");
    const room = MAX_PHOTOS - photos.length;
    const list = Array.from(files).slice(0, room);
    if (files.length > room) setError(`You can add up to ${MAX_PHOTOS} photos.`);
    setProcessing(true);
    try {
      for (const f of list) {
        const issue = validatePhoto(f);
        if (issue) { setError(issue); continue; }
        const c = await compressImage(f);
        setPhotos((p) => [...p, { name: f.name, ...c }]);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Could not process that photo."); }
    finally { setProcessing(false); if (fileInput.current) fileInput.current.value = ""; }
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setSuccess("");
    if (!comment.trim()) { setError("Add a comment."); return; }
    setBusy(true);
    try {
      const res = await submitUpdate({ data: { tender_id: tenderId, observation_status: chosenStatus, progress_pct: official && progress !== "" ? Number(progress) : null,
        comment, gps, photos: photos.map(({ mime, data }) => ({ mime, data })) } });
      setSuccess(res.kind === "official" ? "Official update published." : "Report published. Thank you.");
      setComment(""); setGps(""); setPhotos([]); setProgress("");
      await queryClient.invalidateQueries({ queryKey: ["updates"] });
      if (res.kind === "official") await router.invalidate();
    } catch (err) { setError(readError(err)); }
    finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-5">
      <h2 className="font-display text-xl">{official ? "Post an official update" : "Report what you see"}</h2>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        {!lockProject && <label className="block text-sm">Project<select className={input} value={tenderId} onChange={(e) => setTenderId(e.target.value)}>{tenders.map((t) => <option key={t.tender_id} value={t.tender_id}>{t.title}</option>)}</select></label>}
        <label className="block text-sm">{official ? "Type of update" : "What did you see?"}<select className={input} value={chosenStatus} onChange={(e) => setStatus(e.target.value)}>{options.map((o) => <option key={o}>{o}</option>)}</select></label>
        {official && <label className="block text-sm">Work completed now (%, optional)<input type="number" min={0} max={100} className={input} value={progress} onChange={(e) => setProgress(e.target.value)} placeholder={tender ? `Currently ${tender.physical_progress_pct}%` : ""} /></label>}
        <label className="block text-sm">Comment<textarea required maxLength={2000} rows={4} className={input} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
        <label className="block text-sm">GPS coordinates (optional)<div className="flex items-center gap-2"><input className={input} placeholder="Latitude, longitude" value={gps} maxLength={100} onChange={(e) => setGps(e.target.value)} /><Button type="button" variant="outline" size="icon" aria-label="Use my location" title="Use my location" onClick={locate}><MapPin /></Button></div></label>
        <input ref={fileInput} type="file" multiple className="hidden" accept="image/jpeg,image/png,image/webp" aria-label="Photo evidence" onChange={(e) => addFiles(e.target.files)} />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" disabled={processing || photos.length >= MAX_PHOTOS} onClick={() => fileInput.current?.click()}><Camera />{processing ? "Preparing…" : "Add photos"}</Button>
          <span className="text-xs text-muted-foreground">Up to {MAX_PHOTOS}. Resized for mobile data; location data inside the photo is removed.</span>
        </div>
        {photos.length > 0 && <div className="grid grid-cols-4 gap-2">{photos.map((p, i) => (
          <div key={i} className="relative"><img src={`data:${p.mime};base64,${p.data}`} alt={p.name} className="aspect-square w-full rounded-md object-cover" />
            <button type="button" aria-label={`Remove ${p.name}`} className="absolute right-1 top-1 rounded-full bg-card p-0.5" onClick={() => setPhotos((x) => x.filter((_, j) => j !== i))}><X className="size-3" /></button></div>))}</div>}
      </fieldset>
      <p className="text-xs text-muted-foreground">{official ? "Published as an official ministry update." : "Your comment, photos and coordinates will be public. Your name and email are not."}</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {success && <p role="status" className="text-sm text-ok">{success}</p>}
      <Button disabled={busy || processing || !tenderId} className="w-full"><Send />{busy ? "Publishing…" : "Publish"}</Button>
    </form>
  );
}
