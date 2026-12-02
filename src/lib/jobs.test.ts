import { describe, it, expect } from "vitest";
import { redFlags, jobsPerMillion, jobsTotals, tenderSlug, tenderBySlug, explainTender, tenders, tenderJobs, sampleLedger as L, type Tender, type TenderJobs } from "./data";

const t: Tender = { tender_id: "T/1", vote_id: "V13", contractor_id: "C01", title: "Test clinic", region: "Khomas", procuring_entity: "", method: "", budgeted_nad: 100, awarded_nad: 100, paid_to_date_nad: 30, physical_progress_pct: 30, status: "Active" };
const j: TenderJobs = { tender_id: "T/1", local_jobs_promised: 40, workers_counted: 30, local_counted: 20, youth_counted: 10, counted_on: "2026-11-01", openings: [], subcontracts: [] };
const kinds = (tt: Tender, jj: TenderJobs) => redFlags([tt], [jj]).map((f) => f.kind);

describe("local hiring flag", () => {
  it("does not flag exactly half the promised local jobs", () => {
    expect(kinds(t, j)).toEqual([]);
  });
  it("flags fewer than half the promised local jobs once work is past 20%", () => {
    expect(kinds(t, { ...j, local_counted: 19 })).toEqual(["hiring"]);
  });
  it("gives a project time to hire before 20% progress", () => {
    expect(kinds({ ...t, physical_progress_pct: 19, paid_to_date_nad: 19 }, { ...j, local_counted: 0 })).toEqual([]);
  });
  it("skips projects with no local-jobs promise", () => {
    expect(kinds(t, { ...j, local_jobs_promised: 0, local_counted: 0 })).toEqual([]);
  });
});

describe("jobs metrics", () => {
  it("counts workers per N$1m paid", () => {
    expect(jobsPerMillion({ ...t, paid_to_date_nad: 2_000_000 }, { ...j, workers_counted: 30 })).toBe(15);
    expect(jobsPerMillion({ ...t, paid_to_date_nad: 0 }, j)).toBe(0);
  });
  it("totals openings and subcontracts across projects", () => {
    const withWork = { ...j, openings: [{ id: "o1", role: "a", skill: "Trades" as const, count: 3, requirement: "" }, { id: "o2", role: "b", skill: "Security" as const, count: 2, requirement: "" }], subcontracts: [{ id: "s1", package: "p", value_nad: 1, closes: "", youth_reserved: true }] };
    expect(jobsTotals([t], [withWork])).toMatchObject({ workers: 30, local: 20, youth: 10, promised: 40, openPositions: 5, subcontracts: 1 });
  });
  it("every sample tender has jobs data", () => {
    expect(tenders.every((x) => tenderJobs.some((y) => y.tender_id === x.tender_id))).toBe(true);
  });
});

describe("tender slugs", () => {
  it("are URL-safe, unique and reversible", () => {
    const slugs = tenders.map(tenderSlug);
    expect(slugs.every((s) => /^[a-z0-9-]+$/.test(s))).toBe(true);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const x of tenders) expect(tenderBySlug(L, tenderSlug(x))).toBe(x);
  });
});

describe("plain-language summary", () => {
  it("mentions the overrun only when the award exceeds the estimate", () => {
    expect(explainTender(L, t)).not.toContain("more than the government estimated");
    expect(explainTender(L, { ...t, awarded_nad: 120 })).toContain("more than the government estimated");
  });
});
