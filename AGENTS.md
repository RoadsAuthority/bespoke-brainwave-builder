<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project data: Neon (decided 2026-12-01)

Lovable Cloud was unreachable, so all app data, sign-in and photos moved to the owner's
Neon Postgres database. Lovable Cloud (`src/integrations/supabase`) is no longer used.

- **Schema** lives in `db/schema.sql` (idempotent) and is applied with `npm run db:setup`;
  not in `drizzle/` or `supabase/migrations/`, which belong to Lovable Cloud.
- **Connection**: `DATABASE_URL` comes from `.env.local` locally (git-ignored) and from Lovable
  Secrets when hosted. Never put it in `.env`: that file is committed.
- **Server-only code** lives in `src/server/`. Import it inside server-function handlers with
  `await import(...)`, never at the top of a route or `*.functions.ts` file.
- **Auth**: own accounts (PBKDF2 hashes, HttpOnly session cookie, SHA-256 of the token stored).
  Roles: `superadmin`, `ministry_admin` (scoped to one `vote_id`), `citizen`. Every admin server
  function re-checks the role; page guards are only for UX.
- **Photos** are compressed in the browser (which also strips EXIF/GPS), stored in `photos.data`,
  and served by `/api/photos/:id`; photos on hidden updates are visible to moderating staff only.
- **Public read-only API** under `/api/v1/` must stay backwards compatible.

## AI document summaries: Google Gemini free tier (decided 2026-12-02)

Exception to the "Lovable AI gateway" rule above: the owner has no budget for gateway credits, so
document summaries use the Gemini API's free tier directly (`src/server/ai.server.ts`).

- **Key**: `GEMINI_API_KEY` in `.env.local` locally and in Lovable Secrets when hosted; server-only.
  Optional `GEMINI_MODELS` (comma-separated) overrides the fallback list of models.
- **Public documents only.** Free-tier input may be used by Google to improve its models. Never send
  personal data, user accounts or unpublished material to it.
- **Never publish AI output unchecked.** Every key point must quote the source; the server re-checks
  quotes and figures against the stored text, and staff must publish by hand. Keep it that way.
- The app must keep working without a key: staff can always write summaries themselves.

## Citizen bids and official tenders (decided 2026-12-02)

- **Official government tenders can't be bid on in this app.** The Public Procurement Act requires
  bids through the official channel (e-GP portal or tender box). `/open-tenders` lists them and
  guides people there; never add a way to "submit" an official bid here.
- **Quotes on project subcontracts and job applications** are taken in the app
  (`subcontract_quotes`, `job_applications`). Bidders' details and prices are private to the
  bidder and the project's ministry staff. The public sees counts, and the winner's business name.
  Staff of the responsible ministry can't bid on its work.
- Jobs and subcontracts are JSON entries in `projects`; each has a stable `id` that bids point at.
  Keep ids when editing (`saveProject` does).
- **Tender import** (`src/server/tender-import.server.ts`) reads CPBN's public HTML lists; there is
  no feed or API. Keep it polite: two requests per run, identifying User-Agent, at most every few
  minutes, store titles/dates/references/document names only and link back to CPBN.
  The e-GP portal (egp1.gov.na) refused automated requests when checked; don't try to get around that.
- **Daily run**: `.github/workflows/import-tenders.yml` POSTs to `/api/cron/import-tenders` with
  `CRON_SECRET`. Set `CRON_SECRET` in Lovable Secrets, and `SITE_URL` + `CRON_SECRET` as GitHub
  repository secrets.
- **Tracking awarded contracts**: staff turn a CPBN award notice into a project (Admin → New project →
  "Start from a CPBN award notice"); `projects.source_url` links it (one project per notice). The winner and
  amount come from the notice's PDF, entered by staff. `starts_on`/`due_on` drive the "late" and
  "behind schedule" red flags (`schedule()` in `src/lib/data.ts`).
- **AI award reading** (`src/server/award-reader.server.ts`): on a staff click, fetches one notice's page,
  download pop-up and award PDF from CPBN (3 requests, once per notice; the result is kept in
  `external_tenders.award_extract`, staff-only). The PDFs are scans, so Gemini reads the PDF itself. The AI
  only copies rows; the app sums each winner's share and checks rows vs printed total, figures vs words,
  and the reference. Names can still be misread: staff confirm in the form before anything is public.
- **Background award reading**: each import queues awards it hasn't seen before (`award_pending`; never the
  first import's backlog) and then reads at most 5 per run, after replying. Notices whose PDF isn't up yet
  are retried on the next imports, 3 attempts in all. Award reading uses `GEMINI_AWARDS_API_KEY` first
  (optional, ideally from a different Google Cloud project so it has its own free quota), then `GEMINI_API_KEY`.
