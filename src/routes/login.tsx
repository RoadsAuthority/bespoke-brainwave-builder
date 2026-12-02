import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { signIn, signUp } from "@/lib/auth.functions";
import { readError } from "@/lib/errors";
import { PageHead } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";

/** Only same-site paths, so a crafted link can't bounce people to another site after sign-in. */
const safeRedirect = (v: unknown) => (typeof v === "string" && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : undefined);

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>): { redirect?: string } => { const r = safeRedirect(s["redirect"]); return r ? { redirect: r } : {}; },
  head: () => ({ meta: [{ title: "Sign in · OpenGov Namibia" }, { name: "description", content: "Sign in to report on public projects or manage your ministry's projects." }, { property: "og:title", content: "Sign in · OpenGov Namibia" }, { property: "og:description", content: "Sign in to report on public projects or manage your ministry's projects." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Login,
});

function Login() {
  const router = useRouter();
  const { redirect } = Route.useSearch();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = "mt-1 w-full rounded-md border border-input bg-card px-3 py-2 text-sm";
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      if (mode === "in") await signIn({ data: { email: f.email, password: f.password } });
      else await signUp({ data: f });
      await router.invalidate();
      await router.history.push(redirect ?? "/");
    } catch (err) {
      setError(readError(err));
    } finally { setBusy(false); }
  };
  return (<>
    <PageHead kicker="Account" title={mode === "in" ? "Sign in" : "Create an account"} sub={mode === "in" ? "Ministry staff and residents use the same sign-in." : "Residents: create an account to post reports with photos. Your name is never shown publicly."} />
    <form onSubmit={submit} className="max-w-md space-y-4 rounded-lg border border-border bg-card p-5">
      <fieldset disabled={busy} className="space-y-3">
        {mode === "up" && <label className="block text-sm">Name<input className={input} autoComplete="name" required maxLength={100} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>}
        <label className="block text-sm">Email<input className={input} type="email" autoComplete="email" required maxLength={200} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label className="block text-sm">Password<input className={input} type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} required minLength={mode === "up" ? 10 : 1} maxLength={200} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          {mode === "up" && <span className="mt-1 block text-xs text-muted-foreground">At least 10 characters.</span>}</label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button className="w-full" disabled={busy}>{busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}</Button>
      <p className="text-center text-sm text-muted-foreground">{mode === "in" ? "New here? " : "Already have an account? "}
        <button type="button" className="text-primary underline" onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(""); }}>{mode === "in" ? "Create an account" : "Sign in"}</button></p>
    </form>
  </>);
}