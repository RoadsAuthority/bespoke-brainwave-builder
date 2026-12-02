export type Vote = { vote_id: string; ministry: string; accounting_officer: string; sector: string; fiscal_year: string; allocated_nad: number; spent_nad: number; achievements: string[]; is_demo?: boolean };
export const STATUSES = ["Active", "Completed", "Stalled"] as const;
export const REGIONS = ["Erongo", "Hardap", "//Kharas", "Kavango East", "Kavango West", "Khomas", "Kunene", "Ohangwena", "Omaheke", "Omusati", "Oshana", "Oshikoto", "Otjozondjupa", "Zambezi"] as const;
/** contractor_id is "" while no contractor has been appointed. */
export type Tender = { tender_id: string; vote_id: string; contractor_id: string; title: string; region: string; procuring_entity: string; method: string; budgeted_nad: number; awarded_nad: number; paid_to_date_nad: number; physical_progress_pct: number; status: (typeof STATUSES)[number]; is_demo?: boolean;
  /** Contract period (YYYY-MM-DD) and the official award notice, when known. */
  starts_on?: string; due_on?: string; source_url?: string };
export type Contractor = { contractor_id: string; company_name: string; jv_partners: string[] };

export const votes: Vote[] = [
  { vote_id: "V13", ministry: "Health and Social Services", accounting_officer: "Executive Director, MoHSS", sector: "Health", fiscal_year: "2026/27", allocated_nad: 10_400_000_000, spent_nad: 6_180_000_000, achievements: ["4 district clinics completed", "212 nurses deployed to rural posts"] },
  { vote_id: "V27", ministry: "Education, Innovation, Youth, Sports, Arts and Culture", accounting_officer: "Executive Director, MEIYSAC", sector: "Education", fiscal_year: "2026/27", allocated_nad: 19_800_000_000, spent_nad: 12_950_000_000, achievements: ["318 classrooms built", "41,000 desks delivered"] },
  { vote_id: "V24", ministry: "Works and Transport", accounting_officer: "Executive Director, MWT", sector: "Infrastructure", fiscal_year: "2026/27", allocated_nad: 6_900_000_000, spent_nad: 2_430_000_000, achievements: ["118 km of road upgraded to bitumen"] },
  { vote_id: "V37", ministry: "Urban and Rural Development", accounting_officer: "Executive Director, MURD", sector: "Housing & Sanitation", fiscal_year: "2026/27", allocated_nad: 3_200_000_000, spent_nad: 1_040_000_000, achievements: ["2,140 serviced erven", "9,800 households given sanitation"] },
  { vote_id: "V21", ministry: "Agriculture, Fisheries, Water and Land Reform", accounting_officer: "Executive Director, MAFWLR", sector: "Infrastructure", fiscal_year: "2026/27", allocated_nad: 4_100_000_000, spent_nad: 2_870_000_000, achievements: ["36 boreholes drilled", "Rural water schemes in 3 regions"] },
];

export const contractors: Contractor[] = [
  { contractor_id: "C01", company_name: "Kalahari Civil Works (Pty) Ltd", jv_partners: ["Benguela Engineering"] },
  { contractor_id: "C02", company_name: "Etosha Build & Supply cc", jv_partners: [] },
  { contractor_id: "C03", company_name: "Namib Roads Consortium", jv_partners: ["Zambezi Asphalt", "Orange River Plant Hire"] },
  { contractor_id: "C04", company_name: "Omaheke Water Solutions", jv_partners: [] },
];

export const tenders: Tender[] = [
  { tender_id: "G/OIB/CPBN-02/2025", vote_id: "V24", contractor_id: "C03", title: "Upgrade of Gobabis–Otjinene road (MR78) to bitumen", region: "Omaheke", procuring_entity: "Central Procurement Board of Namibia", method: "Open International Bidding", budgeted_nad: 780_000_000, awarded_nad: 846_000_000, paid_to_date_nad: 512_000_000, physical_progress_pct: 38, status: "Active" },
  { tender_id: "W/ONB/MoHSS-11/2025", vote_id: "V13", contractor_id: "C01", title: "Construction of Okongo District Clinic", region: "Ohangwena", procuring_entity: "MoHSS Procurement Committee", method: "Open National Bidding", budgeted_nad: 64_000_000, awarded_nad: 61_500_000, paid_to_date_nad: 58_000_000, physical_progress_pct: 96, status: "Completed" },
  { tender_id: "W/ONB/MEIYSAC-07/2025", vote_id: "V27", contractor_id: "C02", title: "24 classrooms at Havana Primary, Windhoek", region: "Khomas", procuring_entity: "MEIYSAC Procurement Committee", method: "Open National Bidding", budgeted_nad: 38_000_000, awarded_nad: 41_200_000, paid_to_date_nad: 30_100_000, physical_progress_pct: 45, status: "Stalled" },
  { tender_id: "W/ONB/MURD-03/2026", vote_id: "V37", contractor_id: "C01", title: "Bulk sewer & servicing of 600 erven, Rundu", region: "Kavango East", procuring_entity: "Central Procurement Board of Namibia", method: "Open National Bidding", budgeted_nad: 112_000_000, awarded_nad: 108_400_000, paid_to_date_nad: 40_000_000, physical_progress_pct: 34, status: "Active" },
  { tender_id: "W/ONB/MAFWLR-09/2025", vote_id: "V21", contractor_id: "C04", title: "Drilling & equipping of 36 boreholes", region: "Kunene", procuring_entity: "MAFWLR Procurement Committee", method: "Open National Bidding", budgeted_nad: 27_000_000, awarded_nad: 26_300_000, paid_to_date_nad: 24_900_000, physical_progress_pct: 90, status: "Active" },
  { tender_id: "W/ONB/MEIYSAC-14/2026", vote_id: "V27", contractor_id: "C02", title: "Hostel renovation, Opuwo Secondary", region: "Kunene", procuring_entity: "MEIYSAC Procurement Committee", method: "Restricted Bidding", budgeted_nad: 18_500_000, awarded_nad: 19_900_000, paid_to_date_nad: 14_000_000, physical_progress_pct: 22, status: "Active" },
];

/** What a citizen can report seeing. */
export const OBS = ["Active construction", "Completed", "Site abandoned", "Substandard quality"];
/** What ministry staff can post as an official update. */
export const OFFICIAL_UPDATES = ["Progress update", "Milestone reached", "Payment made", "Delayed", "Completed"];

export const nad = (n: number) => n >= 1e9 ? `N$${(n / 1e9).toFixed(2)}bn` : n >= 1e6 ? `N$${(n / 1e6).toFixed(1)}m` : `N$${n.toLocaleString()}`;

/** Everything the public pages show: from Neon when DATABASE_URL is set, otherwise the sample below. */
export type Ledger = { source: "database" | "sample"; votes: Vote[]; contractors: Contractor[]; tenders: Tender[]; jobs: TenderJobs[]; commitments: Commitment[]; reports: QuarterlyReport[];
  /** Public counts of quotes/applications per subcontract or opening id (no personal details). */
  bidStats: Record<string, BidStat> };
export type BidStat = { quotes: number; youth_quotes: number; applications: number; awarded_to: string | null };

export const voteById = (L: Ledger, id: string) => L.votes.find((v) => v.vote_id === id);
export const ministryName = (L: Ledger, id: string) => voteById(L, id)?.ministry ?? id;
export const contractorById = (L: Ledger, id: string) => L.contractors.find((c) => c.contractor_id === id);
export const contractorName = (L: Ledger, id: string) => contractorById(L, id)?.company_name ?? "Contractor not yet appointed";

/** URL-safe id for a tender (tender numbers contain slashes). */
export const tenderSlug = (t: Pick<Tender, "tender_id">) => t.tender_id.toLowerCase().replace(/[^a-z0-9]+/g, "-");
export const tenderBySlug = (L: Ledger, slug: string) => L.tenders.find((t) => tenderSlug(t) === slug);
export const paidPct = (t: Tender) => (t.awarded_nad > 0 ? (t.paid_to_date_nad / t.awarded_nad) * 100 : 0);

// ---------- Jobs on public projects ----------
export const SKILLS = ["General labour", "Trades", "Driving & plant", "Catering & cleaning", "Security", "Admin & IT"] as const;
export type Skill = (typeof SKILLS)[number];
/** `id` is stable across edits, so applications and quotes stay attached when a role or package is renamed. */
export type Opening = { id: string; role: string; skill: Skill; count: number; requirement: string };
export type Subcontract = { id: string; package: string; value_nad: number; closes: string; youth_reserved: boolean };
export type TenderJobs = {
  tender_id: string;
  /** Local jobs the contractor committed to in the bid. */
  local_jobs_promised: number;
  /** Latest site count by community monitors. */
  workers_counted: number; local_counted: number; youth_counted: number; counted_on: string;
  openings: Opening[]; subcontracts: Subcontract[];
};

export const tenderJobs: TenderJobs[] = [
  { tender_id: "G/OIB/CPBN-02/2025", local_jobs_promised: 120, workers_counted: 96, local_counted: 61, youth_counted: 34, counted_on: "2026-11-20",
    openings: [
      { id: "demo-o1", role: "Flag controllers", skill: "General labour", count: 12, requirement: "ID and basic road-safety induction (given on site)" },
      { id: "demo-o2", role: "General workers", skill: "General labour", count: 30, requirement: "ID, physically fit" },
      { id: "demo-o3", role: "Plant operators", skill: "Driving & plant", count: 4, requirement: "Code C1 licence; grader or roller experience" },
    ],
    subcontracts: [
      { id: "demo-s1", package: "Construction camp catering (12 months)", value_nad: 2_400_000, closes: "2026-12-18", youth_reserved: true },
      { id: "demo-s2", package: "Road signage supply & installation", value_nad: 6_800_000, closes: "2027-01-15", youth_reserved: false },
      { id: "demo-s3", package: "Road-reserve fencing, km 0–40", value_nad: 4_100_000, closes: "2026-12-22", youth_reserved: true },
    ] },
  { tender_id: "W/ONB/MoHSS-11/2025", local_jobs_promised: 45, workers_counted: 41, local_counted: 38, youth_counted: 19, counted_on: "2026-11-09",
    openings: [{ id: "demo-o4", role: "Cleaning & grounds staff", skill: "Catering & cleaning", count: 6, requirement: "ID; previous cleaning work an advantage" }],
    subcontracts: [{ id: "demo-s4", package: "Clinic grounds maintenance (12 months)", value_nad: 900_000, closes: "2026-12-12", youth_reserved: true }] },
  { tender_id: "W/ONB/MEIYSAC-07/2025", local_jobs_promised: 60, workers_counted: 4, local_counted: 3, youth_counted: 1, counted_on: "2026-11-12",
    openings: [], subcontracts: [] },
  { tender_id: "W/ONB/MURD-03/2026", local_jobs_promised: 150, workers_counted: 52, local_counted: 30, youth_counted: 14, counted_on: "2026-11-18",
    openings: [
      { id: "demo-o5", role: "General workers (trenching)", skill: "General labour", count: 40, requirement: "ID, physically fit" },
      { id: "demo-o6", role: "Pipe layers", skill: "Trades", count: 10, requirement: "Plumbing trade test or 1 year pipe-laying experience" },
      { id: "demo-o7", role: "Site security guards", skill: "Security", count: 6, requirement: "Registered security officer (SESORB)" },
      { id: "demo-o8", role: "Site clerk", skill: "Admin & IT", count: 1, requirement: "Grade 12; Excel and record keeping" },
    ],
    subcontracts: [
      { id: "demo-s5", package: "Site security services", value_nad: 1_800_000, closes: "2026-12-15", youth_reserved: true },
      { id: "demo-s6", package: "Trench excavation, section B", value_nad: 9_500_000, closes: "2027-01-10", youth_reserved: false },
    ] },
  { tender_id: "W/ONB/MAFWLR-09/2025", local_jobs_promised: 30, workers_counted: 28, local_counted: 25, youth_counted: 12, counted_on: "2026-11-16",
    openings: [{ id: "demo-o9", role: "Borehole pump attendant trainees", skill: "Trades", count: 36, requirement: "Live within 10 km of a borehole site; Grade 10" }],
    subcontracts: [{ id: "demo-s7", package: "Solar pump panel installation", value_nad: 3_200_000, closes: "2026-12-20", youth_reserved: true }] },
  { tender_id: "W/ONB/MEIYSAC-14/2026", local_jobs_promised: 40, workers_counted: 30, local_counted: 24, youth_counted: 15, counted_on: "2026-11-14",
    openings: [
      { id: "demo-o10", role: "Painters", skill: "Trades", count: 8, requirement: "Own basic tools an advantage" },
      { id: "demo-o11", role: "Plumber's assistants", skill: "Trades", count: 4, requirement: "ID; any plumbing exposure" },
      { id: "demo-o12", role: "Hostel kitchen staff (after handover)", skill: "Catering & cleaning", count: 10, requirement: "Food-handling certificate (training offered)" },
    ],
    subcontracts: [{ id: "demo-s8", package: "Hostel furniture supply", value_nad: 1_200_000, closes: "2027-01-08", youth_reserved: true }] },
];
export const jobsFor = (L: Ledger, id: string) => L.jobs.find((j) => j.tender_id === id);

/** Workers on site per N$1m paid so far — how much work the money is creating. */
export const jobsPerMillion = (t: Tender, j: TenderJobs) => (t.paid_to_date_nad > 0 ? j.workers_counted / (t.paid_to_date_nad / 1e6) : 0);

export function jobsTotals(list: Tender[], jobs: TenderJobs[]) {
  const js = list.map((t) => jobs.find((j) => j.tender_id === t.tender_id)).filter((j): j is TenderJobs => !!j);
  const sum = (f: (j: TenderJobs) => number) => js.reduce((s, j) => s + f(j), 0);
  return {
    workers: sum((j) => j.workers_counted), local: sum((j) => j.local_counted), youth: sum((j) => j.youth_counted),
    promised: sum((j) => j.local_jobs_promised),
    openPositions: sum((j) => j.openings.reduce((s, o) => s + o.count, 0)),
    subcontracts: sum((j) => j.subcontracts.length),
  };
}

/** Plain-language summary of a tender for people who don't read procurement notices. */
export function explainTender(L: Ledger, t: Tender) {
  const c = contractorById(L, t.contractor_id), v = voteById(L, t.vote_id);
  const who = v ? `The Ministry of ${v.ministry}` : "The government";
  const state = t.status === "Stalled" ? "Work has stalled." : t.status === "Completed" ? "The work is reported as finished." : "Work is under way.";
  if (!c || t.awarded_nad <= 0) return `${who} plans to deliver: ${t.title} (${t.region}), estimated at ${nad(t.budgeted_nad)}. No contractor has been appointed yet.`;
  const over = t.awarded_nad > t.budgeted_nad ? ` That is ${nad(t.awarded_nad - t.budgeted_nad)} more than the government estimated.` : "";
  const sc = schedule(t);
  const by = !sc || t.status === "Completed" ? "" : sc.late ? ` It was due on ${t.due_on} and is ${-sc.daysLeft} days late.` : ` It is due by ${t.due_on}.`;
  return `${who} is paying ${c.company_name} ${nad(t.awarded_nad)} to deliver: ${t.title} (${t.region}).${over} So far ${nad(t.paid_to_date_nad)} (${paidPct(t).toFixed(0)}%) has been paid and about ${t.physical_progress_pct}% of the work is done. ${state}${by}`;
}

/** Documents a Namibian bidder is typically asked for. The bidding document is the final word. */
export const READINESS = [
  { id: "bipa", label: "Business registered with BIPA (CC or company documents)" },
  { id: "tax", label: "Valid certificate of good standing from NamRA" },
  { id: "ssc", label: "Social Security Commission good-standing certificate" },
  { id: "aa", label: "Affirmative Action compliance certificate or exemption letter" },
  { id: "sme", label: "SME certificate (for reserved or preferential packages)" },
  { id: "bank", label: "Bank confirmation letter" },
  { id: "profile", label: "Company profile with past work or references" },
] as const;

// ---------- Contract period ----------
const DAY = 86_400_000;
const at = (d: string) => new Date(`${d}T00:00:00+02:00`).getTime();
/** Where a contract stands against its promised period. null when the end date isn't known. */
export function schedule(t: Tender, now = new Date()) {
  if (!t.due_on) return null;
  const due = at(t.due_on) + DAY; // the whole due day counts
  const start = t.starts_on ? at(t.starts_on) : null;
  const elapsedPct = start !== null && due > start ? Math.min(100, Math.max(0, ((now.getTime() - start) / (due - start)) * 100)) : null;
  // Whole calendar days (Windhoek) from today to the due date: 0 = due today, -2 = due two days ago.
  const today = at(new Date(now.getTime() + 2 * 3600_000).toISOString().slice(0, 10));
  const daysLeft = Math.round((at(t.due_on) - today) / DAY);
  return { elapsedPct, daysLeft, late: t.status !== "Completed" && daysLeft < 0 };
}
/** Contract time used minus work done, in percentage points, before a project counts as behind schedule. */
export const SCHEDULE_RULE = { behindByPct: 25 };

// ---------- Red flags ----------
export type Flag = { tender: Tender; kind: "mismatch" | "overrun" | "hiring" | "late" | "behind"; detail: string };
/** Minimum progress before the local-hiring rule applies, and the share of promised local jobs expected. */
export const HIRING_RULE = { minProgressPct: 20, minShareOfPromised: 0.5 };
/** Red-flag rules: paid% exceeds progress% by more than 20 points; awarded exceeds budgeted;
 *  once work is past 20%, fewer than half the promised local jobs are on site;
 *  past the contract end date and not completed; or contract time used runs 25+ points ahead of work done. */
export function redFlags(list: Tender[], jobs: TenderJobs[], now = new Date()): Flag[] {
  const out: Flag[] = [];
  for (const t of list) {
    const pp = paidPct(t);
    if (t.awarded_nad > 0 && pp - t.physical_progress_pct > 20) out.push({ tender: t, kind: "mismatch", detail: `${pp.toFixed(0)}% paid vs ${t.physical_progress_pct}% built` });
    if (t.budgeted_nad > 0 && t.awarded_nad > t.budgeted_nad) out.push({ tender: t, kind: "overrun", detail: `Awarded ${nad(t.awarded_nad - t.budgeted_nad)} over estimate (+${(((t.awarded_nad / t.budgeted_nad) - 1) * 100).toFixed(1)}%)` });
    const j = jobs.find((x) => x.tender_id === t.tender_id);
    if (j && j.local_jobs_promised > 0 && t.physical_progress_pct >= HIRING_RULE.minProgressPct && j.local_counted < j.local_jobs_promised * HIRING_RULE.minShareOfPromised)
      out.push({ tender: t, kind: "hiring", detail: `${j.local_counted} of ${j.local_jobs_promised} promised local jobs on site` });
    const sc = schedule(t, now);
    if (sc?.late) out.push({ tender: t, kind: "late", detail: `${-sc.daysLeft} days past the contract end date, ${t.physical_progress_pct}% built` });
    else if (sc && t.status !== "Completed" && sc.elapsedPct !== null && sc.elapsedPct - t.physical_progress_pct > SCHEDULE_RULE.behindByPct)
      out.push({ tender: t, kind: "behind", detail: `${sc.elapsedPct.toFixed(0)}% of contract time used, ${t.physical_progress_pct}% built` });
  }
  return out;
}

export function contractorStats(L: Ledger, id: string) {
  const ts = L.tenders.filter((t) => t.contractor_id === id);
  const awarded = ts.reduce((s, t) => s + t.awarded_nad, 0);
  const paid = ts.reduce((s, t) => s + t.paid_to_date_nad, 0);
  const avg = ts.length ? ts.reduce((s, t) => s + t.physical_progress_pct, 0) / ts.length : 0;
  const jobs = jobsTotals(ts, L.jobs);
  return { tenders: ts, awarded, paid, avg, jobs, jobsPerMillion: paid > 0 ? jobs.workers / (paid / 1e6) : 0 };
}

// ---------- Commitments (e.g. NDP6) with quarterly green/amber/red reports ----------
export const RATINGS = ["green", "amber", "red"] as const;
export type Rating = (typeof RATINGS)[number];
export type Commitment = {
  id: string; vote_id: string; ndp_goal: string; title: string;
  /** What is counted, e.g. "Boreholes equipped", in `unit` */
  indicator: string; unit: string; baseline: number; target: number;
  start_date: string; due_date: string; responsible_official: string;
  /** Reporting on this platform starts here; earlier quarters are never counted as overdue. */
  tracking_since: string;
  /** Projects that deliver this commitment */
  tender_ids: string[]; is_demo?: boolean;
};
/** quarter is a fiscal-year key like "2026/27-Q2" (Namibia's fiscal year starts 1 April). */
export type QuarterlyReport = { id: string; commitment_id: string; quarter: string; rating: Rating; actual_value: number; narrative: string; created_at: string; edited_at?: string | null; photo_ids: string[] };

const demoId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const sampleCommitments: Commitment[] = [
  { id: demoId(1), vote_id: "V21", ndp_goal: "Demo goal: Water for rural communities", title: "Equip 36 rural boreholes in Kunene", indicator: "Boreholes equipped", unit: "boreholes", baseline: 0, target: 36, start_date: "2025-07-01", due_date: "2027-03-31", responsible_official: "Executive Director, MAFWLR", tracking_since: "2026-04-01", tender_ids: ["W/ONB/MAFWLR-09/2025"], is_demo: true },
  { id: demoId(2), vote_id: "V27", ndp_goal: "Demo goal: Quality basic education", title: "Build 24 classrooms at Havana Primary", indicator: "Classrooms completed", unit: "classrooms", baseline: 0, target: 24, start_date: "2025-04-01", due_date: "2026-12-31", responsible_official: "Executive Director, MEIYSAC", tracking_since: "2026-04-01", tender_ids: ["W/ONB/MEIYSAC-07/2025"], is_demo: true },
  { id: demoId(3), vote_id: "V37", ndp_goal: "Demo goal: Serviced land and sanitation", title: "Service 600 erven with bulk sewer in Rundu", indicator: "Erven serviced", unit: "erven", baseline: 0, target: 600, start_date: "2026-04-01", due_date: "2028-03-31", responsible_official: "Executive Director, MURD", tracking_since: "2026-04-01", tender_ids: ["W/ONB/MURD-03/2026"], is_demo: true },
  { id: demoId(4), vote_id: "V13", ndp_goal: "Demo goal: Access to primary health care", title: "Open Okongo District Clinic", indicator: "Clinic open to patients", unit: "clinic", baseline: 0, target: 1, start_date: "2025-06-01", due_date: "2026-09-30", responsible_official: "Executive Director, MoHSS", tracking_since: "2026-04-01", tender_ids: ["W/ONB/MoHSS-11/2025"], is_demo: true },
  { id: demoId(5), vote_id: "V24", ndp_goal: "Demo goal: Connected regions", title: "Upgrade the Gobabis–Otjinene road (MR78) to bitumen", indicator: "Kilometres upgraded", unit: "km", baseline: 0, target: 120, start_date: "2025-10-01", due_date: "2027-09-30", responsible_official: "Executive Director, MWT", tracking_since: "2026-04-01", tender_ids: ["G/OIB/CPBN-02/2025"], is_demo: true },
];
export const sampleQuarterlyReports: QuarterlyReport[] = [
  { id: demoId(101), commitment_id: demoId(1), quarter: "2026/27-Q1", rating: "green", actual_value: 20, narrative: "20 boreholes drilled and equipped; pump attendant training started.", created_at: "2026-07-20T10:00:00Z", photo_ids: [] },
  { id: demoId(102), commitment_id: demoId(1), quarter: "2026/27-Q2", rating: "green", actual_value: 30, narrative: "30 boreholes equipped with solar pumps.", created_at: "2026-10-15T10:00:00Z", photo_ids: [] },
  { id: demoId(103), commitment_id: demoId(2), quarter: "2026/27-Q1", rating: "green", actual_value: 12, narrative: "Half of the classrooms are at roof level.", created_at: "2026-07-28T10:00:00Z", photo_ids: [] },
  { id: demoId(104), commitment_id: demoId(2), quarter: "2026/27-Q2", rating: "green", actual_value: 12, narrative: "Work continues as planned.", created_at: "2026-10-29T10:00:00Z", photo_ids: [] },
  { id: demoId(105), commitment_id: demoId(3), quarter: "2026/27-Q1", rating: "amber", actual_value: 120, narrative: "Trenching slower than planned due to rocky ground.", created_at: "2026-07-30T10:00:00Z", photo_ids: [] },
  { id: demoId(106), commitment_id: demoId(4), quarter: "2026/27-Q1", rating: "amber", actual_value: 0, narrative: "Building complete; awaiting equipment delivery.", created_at: "2026-07-18T10:00:00Z", photo_ids: [] },
  { id: demoId(107), commitment_id: demoId(4), quarter: "2026/27-Q2", rating: "green", actual_value: 1, narrative: "Clinic opened to patients in September.", created_at: "2026-10-10T10:00:00Z", photo_ids: [] },
  { id: demoId(108), commitment_id: demoId(5), quarter: "2026/27-Q1", rating: "amber", actual_value: 38, narrative: "38 km sealed; rains delayed the base course.", created_at: "2026-07-25T10:00:00Z", photo_ids: [] },
  { id: demoId(109), commitment_id: demoId(5), quarter: "2026/27-Q2", rating: "amber", actual_value: 46, narrative: "46 km sealed.", created_at: "2026-10-27T10:00:00Z", photo_ids: [] },
];

export const sampleLedger: Ledger = { source: "sample", votes, contractors, tenders, jobs: tenderJobs, commitments: sampleCommitments, reports: sampleQuarterlyReports, bidStats: {} };
