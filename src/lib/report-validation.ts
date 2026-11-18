import { z } from "zod";
import { OBS, tenders } from "./data";

export const reportInput = z.object({
  tender_id: z.string().refine((id) => tenders.some((t) => t.tender_id === id), "Choose a project."),
  observation_status: z.string().refine((s) => OBS.includes(s), "Choose an observation."),
  comment: z.string().trim().min(1, "Add a comment.").max(2000),
  gps: z.string().trim().max(100),
});
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export function validatePhoto(file: { type: string; size: number }) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return "Choose a JPEG, PNG, or WebP photo.";
  if (file.size > MAX_PHOTO_BYTES) return "Photos must be 10 MB or smaller.";
  return null;
}