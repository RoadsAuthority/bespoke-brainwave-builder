export type Vote = { vote_id: string; ministry: string; accounting_officer: string; sector: string; fiscal_year: string; allocated_nad: number; spent_nad: number; achievements: string[] };
export type Tender = { tender_id: string; vote_id: string; contractor_id: string; title: string; region: string; procuring_entity: string; method: string; budgeted_nad: number; awarded_nad: number; paid_to_date_nad: number; physical_progress_pct: number; status: "Active" | "Completed" | "Stalled" };
export type Contractor = { contractor_id: string; company_name: string; jv_partners: string[] };
export type Report = { report_id: string; tender_id: string; timestamp: string; observation_status: string; comment: string; gps?: string };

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

export const seedReports: Report[] = [
  { report_id: "R1", tender_id: "W/ONB/MEIYSAC-07/2025", timestamp: "2026-11-12T09:20:00Z", observation_status: "Site abandoned", comment: "No workers on site for three weeks. Roof trusses left exposed.", gps: "-22.5194, 17.0712" },
  { report_id: "R2", tender_id: "W/ONB/MoHSS-11/2025", timestamp: "2026-11-09T14:05:00Z", observation_status: "Completed", comment: "Clinic is open and receiving patients.", gps: "-17.5612, 16.0154" },
];

export const OBS = ["Active construction", "Completed", "Site abandoned", "Substandard quality"];

export const nad = (n: number) => n >= 1e9 ? `N$${(n / 1e9).toFixed(2)}bn` : n >= 1e6 ? `N$${(n / 1e6).toFixed(1)}m` : `N$${n.toLocaleString()}`;
export const voteById = (id: string) => votes.find((v) => v.vote_id === id)!;
export const contractorById = (id: string) => contractors.find((c) => c.contractor_id === id)!;

export type Flag = { tender: Tender; kind: "mismatch" | "overrun"; detail: string };
/** Red-flag rules: paid% exceeds progress% by more than 20 points; awarded exceeds budgeted. */
export function redFlags(list: Tender[] = tenders): Flag[] {
  const out: Flag[] = [];
  for (const t of list) {
    const paidPct = (t.paid_to_date_nad / t.awarded_nad) * 100;
    if (paidPct - t.physical_progress_pct > 20) out.push({ tender: t, kind: "mismatch", detail: `${paidPct.toFixed(0)}% paid vs ${t.physical_progress_pct}% built` });
    if (t.awarded_nad > t.budgeted_nad) out.push({ tender: t, kind: "overrun", detail: `Awarded ${nad(t.awarded_nad - t.budgeted_nad)} over estimate (+${(((t.awarded_nad / t.budgeted_nad) - 1) * 100).toFixed(1)}%)` });
  }
  return out;
}

export function contractorStats(id: string) {
  const ts = tenders.filter((t) => t.contractor_id === id);
  const awarded = ts.reduce((s, t) => s + t.awarded_nad, 0);
  const paid = ts.reduce((s, t) => s + t.paid_to_date_nad, 0);
  const avg = ts.length ? ts.reduce((s, t) => s + t.physical_progress_pct, 0) / ts.length : 0;
  return { tenders: ts, awarded, paid, avg };
}
