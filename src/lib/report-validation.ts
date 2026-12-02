import { z } from "zod";
import { OBS, OFFICIAL_UPDATES } from "./data";

export const MAX_PHOTOS = 4;
/** Raw file limit before in-browser compression. */
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
/** Stored size limit after compression (matches the photos.data check in db/schema.sql). */
export const MAX_STORED_PHOTO_BYTES = 1_500_000;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export function validatePhoto(file: { type: string; size: number }) {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return "Choose a JPEG, PNG, or WebP photo.";
  if (file.size > MAX_PHOTO_BYTES) return "Photos must be 15 MB or smaller.";
  return null;
}

const MAGIC: Record<(typeof PHOTO_TYPES)[number], (b: string) => boolean> = {
  "image/jpeg": (b) => b.startsWith("\xff\xd8\xff"),
  "image/png": (b) => b.startsWith("\x89PNG"),
  "image/webp": (b) => b.startsWith("RIFF") && b.slice(8, 12) === "WEBP",
};

/** Checks a base64 photo really is the image type it claims and fits the stored limit. */
export function checkPhotoData(mime: (typeof PHOTO_TYPES)[number], base64: string) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return "Photo data is corrupted.";
  if (Math.floor((base64.length * 3) / 4) > MAX_STORED_PHOTO_BYTES) return "Photo is too large after compression.";
  let head: string;
  try { head = atob(base64.slice(0, 16)); } catch { return "Photo data is corrupted."; }
  return MAGIC[mime](head) ? null : "File is not a valid image.";
}

export const photoInput = z.object({ mime: z.enum(PHOTO_TYPES), data: z.string().min(16) });

export const updateInput = z.object({
  tender_id: z.string().min(1, "Choose a project.").max(60),
  observation_status: z.string().refine((s) => OBS.includes(s) || OFFICIAL_UPDATES.includes(s), "Choose what you saw."),
  progress_pct: z.number().int().min(0).max(100).nullable(),
  comment: z.string().trim().min(1, "Add a comment.").max(2000),
  gps: z.string().trim().max(100),
  photos: z.array(photoInput).max(MAX_PHOTOS, `Add at most ${MAX_PHOTOS} photos.`),
});
export type UpdateInput = z.infer<typeof updateInput>;
