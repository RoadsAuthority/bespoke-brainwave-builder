# Setup and hosting

## Run it locally

You need Node.js 22 and a free [Neon](https://neon.tech) Postgres database.

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the values (see below). `.env.local` is
   git-ignored. **Never put real values in `.env`**: that file is committed.
3. Create the tables:
   - `npm run db:setup` creates the tables and loads sample data marked **demo**;
   - `npm run db:setup -- --no-demo` creates the tables only;
   - `npm run db:setup -- --remove-demo` deletes the demo rows once real data is in.

   The schema is in `db/schema.sql`. It is safe to run again after pulling changes: it only adds
   what's missing.
4. Create the first superadmin: `npm run db:create-admin -- you@example.com "Your Name"`.
   You'll be asked for a password of at least 10 characters.
5. `npm run dev`, then open the address it prints.

Tests: `npm test`.

## Environment variables

| Name | Needed? | What it is |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Neon connection string (Neon → your project → Connect) |
| `GEMINI_API_KEY` | Optional | Free Google Gemini key ([aistudio.google.com](https://aistudio.google.com) → Get API key). Powers document summaries, and award reading if there's no awards key |
| `GEMINI_AWARDS_API_KEY` | Optional | A second Gemini key just for reading award notices. Ideally from a different Google Cloud project, so it has its own free quota |
| `GEMINI_MODELS` | Optional | Comma-separated list of Gemini models to try, overriding the built-in list |
| `CRON_SECRET` | For the daily import | Any long random string (24+ characters). The daily import must send it |

Without Gemini keys the app still works: staff write summaries and type in award winners by hand.

All of these are server-only. They never reach the browser.

## Host it on Render

1. On [render.com](https://render.com), choose **New → Web Service** and connect this GitHub
   repository (branch `main`).
2. Settings:
   - **Build command:** `npm ci && NITRO_PRESET=node_server npm run build`
   - **Start command:** `node .output/server/index.mjs`
   - **Instance type:** Free works. It sleeps when idle, so the first visit after a quiet spell
     is slow.
3. **Environment**: add `NODE_VERSION` = `22` plus the variables in the table above.
4. Deploy. Every push to `main` redeploys.

When the schema changes, run `npm run db:setup -- --no-demo` from your computer, pointed at the
same database. You don't need to do anything on Render.

## The daily tender import

`.github/workflows/import-tenders.yml` runs every day at 07:15 Windhoek time. It POSTs to
`/api/cron/import-tenders` with `Authorization: Bearer <CRON_SECRET>`.

Set two **GitHub repository secrets** (Settings → Secrets and variables → Actions):

| Secret | Value |
| --- | --- |
| `SITE_URL` | The site's public address, e.g. `https://your-app.onrender.com` |
| `CRON_SECRET` | Exactly the same value as on Render |

To test it, go to **Actions → import-tenders → Run workflow**. Superadmins can also run an import
from **Admin → Tender imports**.

Each run makes two requests to CPBN and won't run again within 5 minutes. It then reads up to 5 new
award notices with the AI, in the background.

## Lovable

The repository is connected to Lovable. Pushes to `main` show up in the Lovable editor, so:
- keep `main` working;
- never force-push or rewrite pushed commits;
- store secrets in Lovable Secrets (or Render's environment), never in the repo.
