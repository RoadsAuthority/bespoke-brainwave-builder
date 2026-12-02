// Browser-only: read the text of a PDF, one string per page. Loaded on demand (pdf.js is large).
export const MAX_PDF_BYTES = 60 * 1024 * 1024;

export async function pdfPages(file: File, onProgress?: (done: number, total: number) => void): Promise<string[]> {
  if (file.size > MAX_PDF_BYTES) throw new Error("That PDF is larger than 60 MB. Split it into parts.");
  const pdfjs = await import("pdfjs-dist");
  const { default: workerUrl } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  } catch (e) {
    if (e instanceof Error && e.name === "PasswordException") throw new Error("This PDF is password-protected. Use an unlocked copy.");
    throw new Error("This file couldn't be read as a PDF.");
  }
  const pages: string[] = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let text = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        text += item.str + (item.hasEOL ? "\n" : " ");
      }
      pages.push(text.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim());
      page.cleanup();
      onProgress?.(i, doc.numPages);
    }
  } finally {
    await doc.loadingTask.destroy();
  }
  return pages;
}
