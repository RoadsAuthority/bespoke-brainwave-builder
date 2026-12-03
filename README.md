# OpenGov Namibia

Follow public money from the national budget to what's built on the ground, and find the
jobs and small contracts it creates.

Built for the CRAN Tech Challenge.

## What it does

| Area | What people see |
| --- | --- |
| **Budget votes** | Each ministry's allocation, spending and accountable official |
| **Projects** | Work paid for from those votes: contractor, amounts awarded and paid, progress, contract dates |
| **Open tenders** | Official CPBN tenders open for bidding, and who won past tenders and whether they're delivering |
| **Commitments** | What each ministry promised, with quarterly self-ratings checked against the evidence |
| **Documents** | Long government reports summarised in plain English, each point quoting the original |
| **Find work** | Jobs and subcontracts on public projects, with in-app applications and quotes |
| **Red flags** | Automatic warnings: paid ahead of progress, over budget, local-hiring shortfall, late, behind schedule |
| **Citizen reports** | Residents post photos and progress from project sites |

Ministry staff manage their own projects, commitments, documents, awards and bids from **Admin**.

## Documentation

- [Citizen guide](docs/citizen-guide.md): using the public site
- [Staff guide](docs/staff-guide.md): the admin area, roles and daily tasks
- [Setup and hosting](docs/setup-and-hosting.md): running locally, environment variables, Render, the daily import
- [Public API](docs/api.md): read-only JSON endpoints for journalists and researchers
- [How it works](docs/how-it-works.md): architecture, data and the rules that keep it trustworthy

Rules for anyone (or any AI agent) changing the code are in [AGENTS.md](AGENTS.md).

## Quick start

You need Node.js 22 and a [Neon](https://neon.tech) Postgres database.

```sh
npm install
cp .env.example .env.local        # then fill in DATABASE_URL (and optionally the other keys)
npm run db:setup                   # creates the tables and loads sample data marked "demo"
npm run db:create-admin -- you@example.com "Your Name"
npm run dev
```

Open the address `npm run dev` prints and sign in at `/login`.
See [Setup and hosting](docs/setup-and-hosting.md) for the details.

## Tech

TanStack Start (React, server functions, file routes) · Tailwind · Neon Postgres ·
Google Gemini (free tier, for public documents only) · Vitest.

## Lovable

This project is connected to [Lovable](https://lovable.dev/projects/8a2e5c0a-cfbf-47cc-954a-088e0fc0a7b5).
Commits pushed to `main` sync back into the Lovable editor, so keep `main` working, and never
force-push or rewrite pushed history.
