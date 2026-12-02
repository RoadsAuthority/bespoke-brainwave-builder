import { describe, it, expect } from "vitest";
import { redFlags, schedule, type Tender } from "./data";
const base: Tender = { tender_id: "T", vote_id: "V", contractor_id: "C", title: "", region: "", procuring_entity: "", method: "", budgeted_nad: 100, awarded_nad: 100, paid_to_date_nad: 50, physical_progress_pct: 40, status: "Active" };
describe("red flags", () => {
  it("flags paid% more than 20 points above progress", () => {
    expect(redFlags([{ ...base, paid_to_date_nad: 61 }], []).map((f) => f.kind)).toEqual(["mismatch"]);
  });
  it("does not flag a gap of exactly 20 points", () => {
    expect(redFlags([{ ...base, paid_to_date_nad: 60 }], [])).toEqual([]);
  });
  it("flags awarded above budget", () => {
    expect(redFlags([{ ...base, awarded_nad: 101, paid_to_date_nad: 40 }], []).map((f) => f.kind)).toEqual(["overrun"]);
  });
});

describe("contract period", () => {
  const b0: Tender = { ...base, paid_to_date_nad: 0 };
  const now = new Date("2026-12-02T10:00:00+02:00");
  it("flags work past its completion date unless completed", () => {
    const t = { ...b0, starts_on: "2026-01-01", due_on: "2026-11-30", physical_progress_pct: 70 };
    expect(schedule(t, now)).toMatchObject({ late: true, daysLeft: -2 });
    expect(redFlags([t], [], now).map((f) => f.kind)).toContain("late");
    expect(redFlags([{ ...t, status: "Completed" }], [], now).map((f) => f.kind)).not.toContain("late");
  });
  it("counts the whole due day as on time", () => {
    expect(schedule({ ...b0, due_on: "2026-12-02" }, now)).toMatchObject({ late: false, daysLeft: 0 });
    expect(schedule({ ...b0, due_on: "2026-12-01" }, now)).toMatchObject({ late: true, daysLeft: -1 });
  });
  it("flags time used running well ahead of work done", () => {
    const t = { ...b0, starts_on: "2026-06-01", due_on: "2027-05-31", physical_progress_pct: 10 }; // about half the time used
    expect(redFlags([t], [], now).find((f) => f.kind === "behind")?.detail).toMatch(/^\d+% of contract time used, 10% built$/);
    expect(redFlags([{ ...t, physical_progress_pct: 40 }], [], now).map((f) => f.kind)).not.toContain("behind");
  });
  it("says nothing without an end date", () => {
    expect(schedule(b0, now)).toBeNull();
    expect(redFlags([{ ...b0, starts_on: "2020-01-01" }], [], now).filter((f) => f.kind === "late" || f.kind === "behind")).toEqual([]);
  });
});
