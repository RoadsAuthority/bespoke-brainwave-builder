-- OpenGov Namibia schema for Neon (Postgres). Safe to re-run: every statement is idempotent.
-- Apply with: npm run db:setup

create extension if not exists pgcrypto;

create table if not exists ministries (
  vote_id            text primary key check (vote_id ~ '^[A-Za-z0-9-]{1,20}$'),
  name               text not null check (length(name) between 2 and 200),
  accounting_officer text not null default '',
  sector             text not null default '',
  fiscal_year        text not null default '2026/27',
  allocated_nad      bigint not null default 0 check (allocated_nad >= 0),
  spent_nad          bigint not null default 0 check (spent_nad >= 0),
  achievements       text[] not null default '{}',
  is_demo            boolean not null default false
);

create table if not exists users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique check (email = lower(email) and email like '%_@_%'),
  name          text not null check (length(name) between 1 and 100),
  password_hash text not null,
  role          text not null default 'citizen' check (role in ('superadmin', 'ministry_admin', 'citizen')),
  vote_id       text references ministries(vote_id) on update cascade,
  created_at    timestamptz not null default now(),
  constraint ministry_admin_has_ministry check (role <> 'ministry_admin' or vote_id is not null)
);

create table if not exists sessions (
  token_hash text primary key,
  user_id    uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists sessions_user_idx on sessions(user_id);

create table if not exists contractors (
  contractor_id text primary key,
  company_name  text not null unique check (length(company_name) between 2 and 200),
  jv_partners   text[] not null default '{}'
);

create table if not exists projects (
  tender_id            text primary key check (length(tender_id) between 2 and 60),
  vote_id              text not null references ministries(vote_id) on update cascade,
  contractor_id        text references contractors(contractor_id),
  title                text not null check (length(title) between 3 and 200),
  region               text not null,
  procuring_entity     text not null default '',
  method               text not null default '',
  budgeted_nad         bigint not null default 0 check (budgeted_nad >= 0),
  awarded_nad          bigint not null default 0 check (awarded_nad >= 0),
  paid_to_date_nad     bigint not null default 0 check (paid_to_date_nad >= 0),
  physical_progress_pct integer not null default 0 check (physical_progress_pct between 0 and 100),
  status               text not null default 'Active' check (status in ('Active', 'Completed', 'Stalled')),
  -- jobs
  local_jobs_promised  integer not null default 0 check (local_jobs_promised >= 0),
  workers_counted      integer not null default 0 check (workers_counted >= 0),
  local_counted        integer not null default 0 check (local_counted between 0 and workers_counted),
  youth_counted        integer not null default 0 check (youth_counted between 0 and workers_counted),
  counted_on           date,
  openings             jsonb not null default '[]' check (jsonb_typeof(openings) = 'array'),
  subcontracts         jsonb not null default '[]' check (jsonb_typeof(subcontracts) = 'array'),
  is_demo              boolean not null default false,
  created_by           uuid references users(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index if not exists projects_vote_idx on projects(vote_id);

-- Official updates (ministry staff) and citizen reports share one timeline per project.
create table if not exists progress_updates (
  id                 uuid primary key default gen_random_uuid(),
  tender_id          text not null references projects(tender_id) on update cascade on delete cascade,
  user_id            uuid references users(id) on delete set null,
  kind               text not null check (kind in ('official', 'citizen')),
  observation_status text not null check (length(observation_status) between 1 and 60),
  progress_pct       integer check (progress_pct between 0 and 100),
  comment            text not null check (length(btrim(comment)) between 1 and 2000),
  gps                text check (length(gps) <= 100),
  hidden             boolean not null default false,
  created_at         timestamptz not null default now()
);
create index if not exists progress_updates_tender_idx on progress_updates(tender_id, created_at desc);

create table if not exists photos (
  id         uuid primary key default gen_random_uuid(),
  update_id  uuid not null references progress_updates(id) on delete cascade,
  mime       text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  data       bytea not null check (octet_length(data) <= 1500000),
  created_at timestamptz not null default now()
);
create index if not exists photos_update_idx on photos(update_id);

-- ---------- Commitments (e.g. NDP6) and quarterly green/amber/red reports ----------
create table if not exists commitments (
  id                   uuid primary key default gen_random_uuid(),
  vote_id              text not null references ministries(vote_id) on update cascade,
  ndp_goal             text not null default '' check (length(ndp_goal) <= 200),
  title                text not null check (length(title) between 3 and 200),
  indicator            text not null check (length(indicator) between 1 and 200),
  unit                 text not null default '' check (length(unit) <= 40),
  baseline             numeric not null default 0,
  target               numeric not null,
  start_date           date not null,
  due_date             date not null,
  responsible_official text not null default '' check (length(responsible_official) <= 200),
  tracking_since       date not null default current_date,
  tender_ids           text[] not null default '{}',
  is_demo              boolean not null default false,
  created_by           uuid references users(id) on delete set null,
  created_at           timestamptz not null default now(),
  constraint commitment_dates check (due_date > start_date)
);
create index if not exists commitments_vote_idx on commitments(vote_id);

create table if not exists quarterly_reports (
  id            uuid primary key default gen_random_uuid(),
  commitment_id uuid not null references commitments(id) on delete cascade,
  quarter       text not null check (quarter ~ '^[0-9]{4}/[0-9]{2}-Q[1-4]$'),
  rating        text not null check (rating in ('green', 'amber', 'red')),
  actual_value  numeric not null,
  narrative     text not null check (length(btrim(narrative)) between 1 and 2000),
  user_id       uuid references users(id) on delete set null,
  created_at    timestamptz not null default now(),
  -- set when a filed report is changed later; shown publicly so silent re-rating is visible
  edited_at     timestamptz,
  unique (commitment_id, quarter)
);

-- Photos belong to exactly one of: a progress update, or a quarterly report.
alter table photos alter column update_id drop not null;
alter table photos add column if not exists report_id uuid references quarterly_reports(id) on delete cascade;
alter table photos drop constraint if exists photos_one_parent;
alter table photos add constraint photos_one_parent check (num_nonnulls(update_id, report_id) = 1);
create index if not exists photos_report_idx on photos(report_id);

-- ---------- Documents: public plain-language summaries of long official documents ----------
-- The PDF's text is extracted in the browser; only the text is stored (one array item per page),
-- so every quote in a summary can be checked against the source.
create table if not exists documents (
  id             uuid primary key default gen_random_uuid(),
  vote_id        text not null references ministries(vote_id) on update cascade,
  commitment_id  uuid references commitments(id) on delete set null,
  kind           text not null check (kind in ('quarterly_report', 'annual_report', 'budget', 'audit', 'other')),
  title          text not null check (length(title) between 3 and 200),
  source_url     text check (source_url ~ '^https?://' and length(source_url) <= 500),
  file_name      text not null default '' check (length(file_name) <= 200),
  pages          text[] not null default '{}' check (octet_length(array_to_string(pages, '')) <= 2000000),
  headline       text not null default '' check (length(headline) <= 200),
  summary        text not null default '' check (length(summary) <= 4000),
  key_points     jsonb not null default '[]' check (jsonb_typeof(key_points) = 'array'),
  youth_and_jobs text not null default '' check (length(youth_and_jobs) <= 2000),
  -- what the AI found for the linked commitment's indicator: {value, quote, page, verified}
  suggestion     jsonb,
  -- set when the AI wrote the current draft; null when staff wrote it themselves
  ai_model       text,
  ai_pages_read  integer,
  status         text not null default 'draft' check (status in ('draft', 'published')),
  created_by     uuid references users(id) on delete set null,
  reviewed_by    uuid references users(id) on delete set null,
  published_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists documents_vote_idx on documents(vote_id);
create index if not exists documents_commitment_idx on documents(commitment_id);

-- One row per AI request, to keep within the free Gemini quota.
create table if not exists ai_usage (
  id         bigint generated always as identity primary key,
  user_id    uuid references users(id) on delete set null,
  model      text not null default '',
  ok         boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_created_idx on ai_usage(created_at);

-- Large documents (a budget book is 700+ pages): one row per page, saved in batches,
-- instead of one array in documents.pages (kept only so older rows can be migrated).
create table if not exists document_pages (
  document_id uuid not null references documents(id) on delete cascade,
  page_no     integer not null check (page_no >= 1),
  text        text not null check (length(text) <= 200000),
  primary key (document_id, page_no)
);
alter table documents drop constraint if exists documents_pages_check;
alter table documents add column if not exists page_count integer not null default 0;
-- pages the AI reads for this document; null = from the first page
alter table documents add column if not exists focus_from integer check (focus_from >= 1);
alter table documents add column if not exists focus_to integer check (focus_to >= 1);
insert into document_pages (document_id, page_no, text)
  select d.id, p.n, p.t from documents d, unnest(d.pages) with ordinality as p(t, n) where cardinality(d.pages) > 0
  on conflict do nothing;
update documents set page_count = cardinality(pages), pages = '{}' where cardinality(pages) > 0;

-- ---------- Citizens bidding: quotes on subcontracts, applications for jobs ----------
-- Jobs and subcontracts live in projects.openings / projects.subcontracts (JSON). Give every
-- entry a stable id so quotes and applications stay attached when an entry is renamed.
update projects set openings = (
    select coalesce(jsonb_agg(case when o ? 'id' then o else o || jsonb_build_object('id', gen_random_uuid()::text) end), '[]'::jsonb)
    from jsonb_array_elements(openings) o)
  where exists (select 1 from jsonb_array_elements(openings) o where not o ? 'id');
update projects set subcontracts = (
    select coalesce(jsonb_agg(case when s ? 'id' then s else s || jsonb_build_object('id', gen_random_uuid()::text) end), '[]'::jsonb)
    from jsonb_array_elements(subcontracts) s)
  where exists (select 1 from jsonb_array_elements(subcontracts) s where not s ? 'id');

-- A quote from a citizen or small business for a subcontract. Private: only the bidder and the
-- project's ministry staff see it. The public sees counts, and the winner's business name.
create table if not exists subcontract_quotes (
  id              uuid primary key default gen_random_uuid(),
  tender_id       text not null references projects(tender_id) on update cascade on delete cascade,
  subcontract_id  text not null check (length(subcontract_id) between 1 and 60),
  user_id         uuid not null references users(id) on delete cascade,
  business_name   text not null check (length(business_name) between 2 and 200),
  registration_no text not null default '' check (length(registration_no) <= 60),
  youth_owned     boolean not null,
  phone           text not null check (length(phone) between 6 and 30),
  price_nad       bigint not null check (price_nad > 0),
  offer           text not null check (length(btrim(offer)) between 10 and 2000),
  documents_held  text[] not null default '{}',
  status          text not null default 'submitted' check (status in ('submitted', 'shortlisted', 'awarded', 'not_selected', 'withdrawn')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (subcontract_id, user_id)
);
create index if not exists subcontract_quotes_tender_idx on subcontract_quotes(tender_id);

-- An application for a job on a public project. Private like quotes.
create table if not exists job_applications (
  id          uuid primary key default gen_random_uuid(),
  tender_id   text not null references projects(tender_id) on update cascade on delete cascade,
  opening_id  text not null check (length(opening_id) between 1 and 60),
  user_id     uuid not null references users(id) on delete cascade,
  full_name   text not null check (length(full_name) between 2 and 120),
  phone       text not null check (length(phone) between 6 and 30),
  town        text not null default '' check (length(town) <= 100),
  youth       boolean not null,
  experience  text not null default '' check (length(experience) <= 2000),
  status      text not null default 'submitted' check (status in ('submitted', 'shortlisted', 'hired', 'not_selected', 'withdrawn')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (opening_id, user_id)
);
create index if not exists job_applications_tender_idx on job_applications(tender_id);

-- ---------- Official tenders imported from other websites (CPBN) ----------
-- Only titles, dates, references and document names are stored; documents stay on the source site.
create table if not exists external_tenders (
  id            uuid primary key default gen_random_uuid(),
  source        text not null check (source in ('cpbn')),
  -- the source's own URL for this notice: identifies it across imports
  source_key    text not null check (source_key ~ '^https://'),
  reference     text check (length(reference) <= 120),
  title         text not null check (length(title) between 1 and 600),
  closes_at     timestamptz,
  notice_date   date,
  status        text not null default 'open' check (status in ('open', 'awarded')),
  documents     text[] not null default '{}',
  hidden        boolean not null default false,
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  unique (source, source_key)
);
create index if not exists external_tenders_closes_idx on external_tenders(closes_at);

create table if not exists import_runs (
  id           bigint generated always as identity primary key,
  source       text not null,
  triggered_by text not null check (triggered_by in ('button', 'schedule')),
  started_at   timestamptz not null default now(),
  ok           boolean not null,
  found        integer not null default 0,
  added        integer not null default 0,
  updated      integer not null default 0,
  error        text
);

-- Tracking official contracts after award: the CPBN notice it came from, and the promised contract period.
alter table projects add column if not exists source_url text check (source_url ~ '^https://');
alter table projects add column if not exists starts_on date;
alter table projects add column if not exists due_on date;
alter table projects drop constraint if exists projects_contract_period_check;
alter table projects add constraint projects_contract_period_check check (due_on is null or starts_on is null or due_on >= starts_on);
create unique index if not exists projects_source_url_idx on projects(source_url) where source_url is not null;

-- What the AI read from an award notice's PDF (winner, amount…), kept so each PDF is fetched and read once.
-- Shown to staff only, to check before they save it to a project; never published as it is.
alter table external_tenders add column if not exists award_extract jsonb;

-- Newly published awards wait here to be read by the AI in the background after an import.
alter table external_tenders add column if not exists award_pending boolean not null default false;
alter table external_tenders add column if not exists award_attempts integer not null default 0;
alter table external_tenders add column if not exists award_error text;
create index if not exists external_tenders_award_pending_idx on external_tenders(first_seen_at) where award_pending;

-- Winners of an award as confirmed by staff (checked against the official notice). This is what the public sees.
alter table external_tenders add column if not exists award_published jsonb;
alter table external_tenders add column if not exists award_published_by uuid references users(id) on delete set null;
