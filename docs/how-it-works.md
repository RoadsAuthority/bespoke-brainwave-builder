# How it works

For developers joining the project. The binding rules are in [AGENTS.md](../AGENTS.md). This page
explains the shape of the code and why it is built this way.

## Stack and layout

TanStack Start (React with server functions and file-based routes), Tailwind, Neon Postgres,
Vitest.

| Path | What's there |
| --- | --- |
| `src/routes/` | Pages and API endpoints, one file per URL (`$id` = parameter). `routeTree.gen.ts` is generated: never edit it |
| `src/routes/admin/` | Staff area |
| `src/routes/api/` | Public API (`v1/`), photos, the cron endpoint |
| `src/lib/*.functions.ts` | Server functions called from pages; each one checks the user's role |
| `src/lib/*.ts` | Pure logic shared by browser and server: red flags, schedules, ratings, CPBN parsing. Unit-tested |
| `src/server/` | Server-only code: database, auth, AI, CPBN import. Load it with `await import(...)` inside a handler, never at the top of a route |
| `src/components/` | Shared UI |
| `db/` | `schema.sql` (idempotent), `setup.ts`, `create-admin.ts` |

## Data

All data lives in Neon Postgres. Each page load reads one "ledger" (ministries, projects,
contractors, jobs, commitments), which the root route provides to every page. After a change,
pages call `router.invalidate()` to reload it.

In the code a project is called a `Tender` (`L.tenders`, `tender_id`), and the Projects page's
URL is `/tenders`. On screen, "tender" means only an official CPBN notice; those live in the
`external_tenders` table.

## Accounts

The app has its own accounts:
- passwords are stored as PBKDF2 hashes;
- sign-in sets an HttpOnly session cookie, and only the token's SHA-256 is stored.

There are three roles: `superadmin`, `ministry_admin` (scoped to one `vote_id`) and `citizen`.
Page guards only shape the interface. The real check is in each server function.

## CPBN tenders and awards

1. **Import** (`src/server/tender-import.server.ts`): CPBN has no API or feed, so the import reads
   its public HTML lists. It makes two requests per run, sends an identifying User-Agent, and
   won't run again within 5 minutes. It stores titles, dates, references and document names, and
   links back to CPBN. The e-GP portal refuses automated requests; don't try to get around that.
2. **Award reading** (`src/server/award-reader.server.ts`): for one notice it fetches the bid page,
   the download pop-up and the award PDF (3 requests). The PDFs are scans, so Gemini reads the PDF
   itself.
   - The AI only **copies table rows**. The app sums each winner's share and checks it against
     the printed total, the amount in words and the reference.
   - The result is kept in `external_tenders.award_extract` and is visible to staff only.
3. **Background reading**: each import queues award notices it hasn't seen before and reads up to
   5 of them after replying. A notice whose PDF isn't up yet is retried on later imports, 3
   attempts in all.
4. **Publishing**: staff confirm the winners, which are stored in `award_published`. Only that is
   public. An award can become a project (`projects.source_url`, one project per notice), whose
   `starts_on` and `due_on` drive the "late" and "behind" flags.

Citizens can't bid on official tenders in the app: the Public Procurement Act requires the
official channel. Quotes for project **subcontracts** and **job applications** are taken in the app.

## AI

Google Gemini's free tier, called directly from `src/server/ai.server.ts`:
- **Keys:** award reading tries `GEMINI_AWARDS_API_KEY` first, then `GEMINI_API_KEY`. Summaries
  use `GEMINI_API_KEY`. A key that fails is skipped.
- **Models:** the code tries a list of models in turn. `GEMINI_MODELS` can override that list.
- **Caps:** 20 uses per person per day, and a daily cap for the whole site.
- **Public documents only:** Google may use free-tier input to train its models.
- **Never published unchecked:**
  - summaries must quote the source, and the server re-checks every quote and figure;
  - award readings are checked by the app;
  - staff publish by hand in both cases.
- **Optional:** the app works fully without a key.

## Red flags and schedules

`redFlags()` and `schedule()` in `src/lib/data.ts`:
- **Days** are counted in Windhoek calendar days.
- **"Late"** fires when the due date has passed and the project isn't marked Completed.
- **"Behind"** fires when the share of contract time used is more than 25 points ahead of
  physical progress (`SCHEDULE_RULE`).

## Tests

`npm test` runs the Vitest unit tests for the pure logic:
- CPBN parsing and award checks;
- amounts in words;
- red flags and schedules;
- commitment ratings, documents, jobs and report checks.
