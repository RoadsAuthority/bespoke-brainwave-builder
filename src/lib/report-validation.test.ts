import { describe, expect, it } from "vitest";
import { checkPhotoData, updateInput, validatePhoto } from "./report-validation";

const b64 = (bytes: number[], pad = 32) => btoa(String.fromCharCode(...bytes, ...new Array(pad).fill(0)));

describe("progress update validation", () => {
  const report = { tender_id: "W/ONB/MoHSS-11/2025", observation_status: "Completed", progress_pct: null, comment: "Clinic is open.", gps: "", photos: [] };
  it("accepts a citizen observation", () => expect(updateInput.safeParse(report).success).toBe(true));
  it("accepts an official update type", () => expect(updateInput.safeParse({ ...report, observation_status: "Milestone reached", progress_pct: 60 }).success).toBe(true));
  it("rejects unknown observation types", () => expect(updateInput.safeParse({ ...report, observation_status: "Great!" }).success).toBe(false));
  it("requires a nonblank comment", () => expect(updateInput.safeParse({ ...report, comment: "  " }).success).toBe(false));
  it("rejects progress above 100%", () => expect(updateInput.safeParse({ ...report, progress_pct: 101 }).success).toBe(false));
  it("allows at most 4 photos", () => {
    const photo = { mime: "image/jpeg" as const, data: b64([0xff, 0xd8, 0xff]) };
    expect(updateInput.safeParse({ ...report, photos: Array(5).fill(photo) }).success).toBe(false);
  });
});

describe("photo checks", () => {
  it("rejects unsupported formats before upload", () => expect(validatePhoto({ type: "image/svg+xml", size: 100 })).not.toBeNull());
  it("rejects huge raw files before upload", () => expect(validatePhoto({ type: "image/jpeg", size: 16 * 1024 * 1024 })).not.toBeNull());
  it("accepts real JPEG, PNG and WebP headers", () => {
    expect(checkPhotoData("image/jpeg", b64([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
    expect(checkPhotoData("image/png", b64([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(checkPhotoData("image/webp", b64([..."RIFF"].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [..."WEBP"].map((c) => c.charCodeAt(0)))))).toBeNull();
  });
  it("rejects a file whose bytes don't match its claimed type", () => {
    expect(checkPhotoData("image/jpeg", b64([0x3c, 0x73, 0x76, 0x67]))).not.toBeNull(); // "<svg"
  });
  it("rejects data over the stored size limit", () => {
    expect(checkPhotoData("image/jpeg", "/9j/" + "A".repeat(2_000_004))).not.toBeNull();
  });
});
