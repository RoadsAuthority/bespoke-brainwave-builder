# Public API

Read-only JSON for journalists, researchers and other apps. No key is needed.

- Every endpoint is a `GET` under `/api/v1/`.
- Responses allow any origin (CORS `*`) and are cached for 60 seconds.
- Version 1 stays backwards compatible: fields may be added, never removed or renamed.

Every list response has this shape:

```json
{ "source": "database", "generated_at": "2026-12-03T17:46:25.124Z", "count": 7, "projects": [ ... ] }
```

`source` is `"sample"` when the site is running on demo data. Records also carry
`is_demo: true` when they're sample data, so don't report those as real.

## Projects

`GET /api/v1/projects`

| Filter | Example | Meaning |
| --- | --- | --- |
| `region` | `?region=Oshana` | Projects in one region |
| `vote` | `?vote=V13` | Projects funded from one budget vote |
| `flagged` | `?flagged=true` | Only projects with at least one red flag |

Each project:

```json
{
  "id": "w-onb-mohss-11-2025",
  "tender_id": "W/ONB/MoHSS-11/2025",
  "title": "…",
  "region": "Ohangwena",
  "status": "Active",
  "ministry": { "vote_id": "V13", "name": "Health and Social Services" },
  "contractor": { "id": "…", "name": "…" },
  "procurement": { "entity": "…", "method": "Open National Bidding" },
  "money_nad": { "budgeted": 0, "awarded": 0, "paid_to_date": 0, "paid_pct": 0 },
  "physical_progress_pct": 0,
  "contract_period": { "starts_on": "2026-01-15", "due_on": "2027-06-30" },
  "award_notice_url": "https://www.cpbn.com.na/…",
  "jobs": { "local_promised": 0, "workers_counted": 0, "local_counted": 0, "youth_counted": 0, "counted_on": null, "openings": [], "subcontracts": [] },
  "red_flags": [{ "kind": "behind", "detail": "60% of contract time used, 20% built" }],
  "is_demo": false
}
```

`red_flags[].kind` is one of `mismatch`, `overrun`, `hiring`, `late` or `behind` (see the
[citizen guide](citizen-guide.md#red-flags)). `contractor`, `contract_period` dates,
`award_notice_url` and `jobs` can be `null`.

`GET /api/v1/projects/{id}` returns `{ "project": {…}, "updates": [...] }`, where `id` is the
project's `id` from the list. `updates` holds the public progress timeline: `kind`, `observation`,
`progress_pct`, `comment`, `created_at` and `photos` (image URLs). Hidden updates are never included.

## Commitments

`GET /api/v1/commitments`

| Filter | Example | Meaning |
| --- | --- | --- |
| `vote` | `?vote=V13` | One ministry |
| `rating` | `?rating=red` | Ministry's own latest rating: `green`, `amber` or `red` |
| `mismatch` | `?mismatch=true` | Only where the ministry's rating disagrees with the evidence |

Each commitment has:
- the target: `indicator`, `unit`, `baseline` and `target`;
- `start_date` and `due_date`;
- `latest_value`, `progress_pct` and `time_used_pct`;
- `self_rating`, `evidence_rating`, `evidence_reasons` and `rating_mismatch`;
- `linked_tender_ids`, and `quarters` (each quarterly report and whether it's overdue).

## Documents

`GET /api/v1/documents`

| Filter | Example | Meaning |
| --- | --- | --- |
| `vote` | `?vote=V13` | One ministry |
| `kind` | `?kind=budget` | `quarterly_report`, `annual_report`, `budget`, `audit` or `other` |
| `commitment` | `?commitment=<uuid>` | Documents attached to one commitment |

Only published summaries are listed. Each document has:
- `title`, `kind` and `page_count`;
- `source_url`, the original document;
- `headline` and `summary`;
- `key_points`, each with the exact `quote` and the `page` it came from.

## Photos

`GET /api/photos/{id}` returns a JPEG. Photos on hidden updates aren't served publicly.
