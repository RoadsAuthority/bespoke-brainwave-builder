import { describe, expect, it } from "vitest";
import { reportInput, validatePhoto } from "./report-validation";

describe("citizen report validation", () => {
  const report = { tender_id: "W/ONB/MoHSS-11/2025", observation_status: "Completed", comment: "Clinic is open.", gps: "" };
  it("accepts a citizen observation for a known tender", () => expect(reportInput.safeParse(report).success).toBe(true));
  it("rejects unknown tenders", () => expect(reportInput.safeParse({ ...report, tender_id: "unknown" }).success).toBe(false));
  it("requires a nonblank comment", () => expect(reportInput.safeParse({ ...report, comment: "  " }).success).toBe(false));
  it("rejects unsupported photo formats", () => expect(validatePhoto({ type: "image/svg+xml", size: 100 })).not.toBeNull());
  it("rejects photos above the bucket limit", () => expect(validatePhoto({ type: "image/jpeg", size: 10485761 })).not.toBeNull());
});