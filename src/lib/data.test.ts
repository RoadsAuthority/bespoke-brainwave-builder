import { describe, it, expect } from "vitest";
import { redFlags, type Tender } from "./data";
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
