import { MAX_STORED_PHOTO_BYTES } from "./report-validation";

/**
 * Shrinks a photo in the browser before upload: longest side ≤ 1600 px, JPEG.
 * Re-encoding through a canvas also drops EXIF metadata (including the phone's GPS position),
 * which protects people who report on powerful contractors.
 */
export async function compressImage(file: File): Promise<{ mime: "image/jpeg"; data: string }> {
  const bitmap = await createImageBitmap(file);
  let maxSide = 1600, quality = 0.78;
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("This browser can't process photos.");
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
      if (!blob) throw new Error("Could not process this photo.");
      if (blob.size <= MAX_STORED_PHOTO_BYTES) return { mime: "image/jpeg", data: await toBase64(blob) };
      maxSide = Math.round(maxSide * 0.75); quality -= 0.1;
    }
  } finally { bitmap.close(); }
  throw new Error("This photo is too large. Try a smaller one.");
}

function toBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Could not read this photo."));
    reader.readAsDataURL(blob);
  });
}
