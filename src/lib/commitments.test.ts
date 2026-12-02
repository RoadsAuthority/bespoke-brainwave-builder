import { describe, expect, it } from "vitest";
import { commitmentSummary, parseQuarter, quarterLabel, quarterOf, quarterTimeline, quartersBetween, suggestRating } from "./commitments";
import { sampleLedger as L, type Commitment, type Ledger } from "./data";

const NOW = new Date("2026-12-01T12:00:00Z");
const byTitle = (s: string) => L.commitments.find((c) => c.title.includes(s))!;

describe("fiscal quarters (1 April – 31 March)", () => {
  it("maps dates to the right quarter", () => {
    expect(quarterOf(new Date("2026-04-01T00:00:00Z"))).toBe("2026/27-Q1");
    expect(quarterOf(new Date("2026-12-01T00:00:00Z"))).toBe("2026/27-Q3");
    expect(quarterOf(new Date("2027-03-31T00:00:00Z"))).toBe("2026/27-Q4");
    expect(quarterOf(new Date("2099-01-15T00:00:00Z"))).toBe("2098/99-Q4");
    expect(quarterOf(new Date("2099-04-15T00:00:00Z"))).toBe("2099/00-Q1");
  });
  it("knows each quarter's dates", () => {
    const q = parseQuarter("2026/27-Q4")!;
    expect(q.start.toISOString().slice(0, 10)).toBe("2027-01-01");
    expect(q.end.toISOString().slice(0, 10)).toBe("2027-03-31");
    expect(quarterLabel("2026/27-Q2")).toBe("Q2 2026/27 (Jul–Sep 2026)");
    expect(parseQuarter("2026-Q2")).toBeNull();
  });
  it("lists quarters across a year boundary", () => {
    expect(quartersBetween(new Date("2026-02-01T00:00:00Z"), new Date("2026-07-01T00:00:00Z"))).toEqual(["2025/26-Q4", "2026/27-Q1", "2026/27-Q2"]);
  });
});

describe("quarterly reporting status", () => {
  it("marks a missing report overdue 30 days after the quarter ends", () => {
    const states = Object.fromEntries(quarterTimeline(byTitle("Rundu"), L.reports, NOW).map((q) => [q.quarter, q.state]));
    expect(states).toEqual({ "2026/27-Q3": "in_progress", "2026/27-Q2": "overdue", "2026/27-Q1": "reported" });
  });
  it("is only 'due' inside the grace period", () => {
    const states = Object.fromEntries(quarterTimeline(byTitle("Rundu"), L.reports, new Date("2026-10-20T00:00:00Z")).map((q) => [q.quarter, q.state]));
    expect(states["2026/27-Q2"]).toBe("due"); // Q2 ended 30 Sep; overdue only after 30 Oct
  });
  it("never counts quarters before tracking began", () => {
    const quarters = quarterTimeline(byTitle("Okongo"), L.reports, NOW).map((q) => q.quarter);
    expect(quarters).toEqual(["2026/27-Q2", "2026/27-Q1"]); // ends at the deadline (Sep 2026), starts at tracking (Apr 2026)
  });
});

describe("suggested rating from evidence", () => {
  it("rates a commitment ahead of schedule green", () => {
    expect(suggestRating(L, byTitle("boreholes"), NOW)).toMatchObject({ rating: "green", mismatch: false });
  });
  it("catches a ministry rating itself green while its project is stalled", () => {
    const s = suggestRating(L, byTitle("Havana"), NOW);
    expect(s).toMatchObject({ rating: "red", selfRating: "green", mismatch: true });
    expect(s.reasons.join(" ")).toContain("stalled");
  });
  it("flags amber when a linked project has a red flag", () => {
    expect(suggestRating(L, byTitle("MR78"), NOW)).toMatchObject({ rating: "amber", selfRating: "amber", mismatch: false });
  });
  it("turns red when the deadline passes short of target", () => {
    const c: Commitment = { ...byTitle("boreholes"), id: "x", tender_ids: [], due_date: "2026-11-30" };
    expect(suggestRating({ ...L, reports: [] }, c, NOW).rating).toBe("red");
  });
  it("handles targets that go down (e.g. reducing unemployment)", () => {
    const c: Commitment = { ...byTitle("boreholes"), id: "down", tender_ids: [], baseline: 40, target: 30, start_date: "2026-01-01", due_date: "2027-12-31" };
    const ledger: Ledger = { ...L, reports: [{ id: "r", commitment_id: "down", quarter: "2026/27-Q2", rating: "green", actual_value: 37, narrative: "", created_at: "", photo_ids: [] }] };
    expect(suggestRating(ledger, c, NOW).progress).toBeCloseTo(0.3);
  });
});

describe("summary", () => {
  it("counts ratings, mismatches and overdue reports across the sample", () => {
    expect(commitmentSummary(L, L.commitments, NOW)).toMatchObject({ green: 2, amber: 2, red: 1, mismatches: 1, overdueReports: 1 });
  });
});
