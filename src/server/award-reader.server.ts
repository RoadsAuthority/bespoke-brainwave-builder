// Reads the winner and amount from a CPBN award notice. The notice PDFs are scans, so Gemini reads
// the PDF itself; the answer is then cross-checked (amount in figures vs in words, reference number)
// and shown to staff, who confirm it before it reaches the public. Each notice is fetched and read once.
import { db } from "./db.server";
import { AIUnavailable, checkAIAllowance, generateJson, hasAI } from "./ai.server";
import { CPBN_ORIGIN, parseBidDocuments, parseDownloadLink, pickAwardDocument, summariseAward } from "@/lib/cpbn";
import type { AwardReading } from "@/lib/tenders.functions";

const USER_AGENT = "OpenGovNamibia-TenderImport/1.0 (civic open-data project; reads public bid lists once a day)";
const MAX_PDF_BYTES = 15_000_000;

async function get(url: string, accept: string) {
  if (!url.startsWith(`${CPBN_ORIGIN}/`)) throw new Error("Only CPBN's own site is read.");
  const res = await fetch(url, { headers: { "user-agent": USER_AGENT, accept }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`CPBN returned HTTP ${res.status}.`);
  if (Number(res.headers.get("content-length") ?? 0) > MAX_PDF_BYTES) throw new Error("The award document is too large to read.");
  return res;
}

const SYSTEM = `You read official Namibian procurement award notices (often scanned) and copy out facts exactly as printed.
Never guess. If something is not printed in the document, leave it empty. Copy names, numbers and words character for character.`;

const PROMPT = `From this award notice, copy out:
- lines: every row of the award table, in order. For each row:
  - winner_name: the awarded bidder's name exactly as printed, without the "Bidder no. N" label (keep any "JV" partners as printed).
  - amount_figures: that row's awarded amount in figures exactly as printed, e.g. "60,869,844.05". Use the final/proposed award amount column (including VAT if there is such a column).
- total_figures: the total awarded amount if a total is printed, exactly as printed, else "".
- amount_words: the awarded amount written in words exactly as printed, or "" if not printed.
- includes_vat: true if the awarded amounts include VAT.
- notice_date: the date of the notice as YYYY-MM-DD, or "".
- reference: the bid reference number exactly as printed.
- found: false if this is not an award notice or no winner is named.`;

const SCHEMA = {
  type: "object",
  properties: {
    found: { type: "boolean" },
    lines: { type: "array", items: { type: "object", properties: { winner_name: { type: "string" }, amount_figures: { type: "string" } }, required: ["winner_name", "amount_figures"] } },
    total_figures: { type: "string" },
    amount_words: { type: "string" },
    includes_vat: { type: "boolean" },
    notice_date: { type: "string" },
    reference: { type: "string" },
  },
  required: ["found", "lines", "total_figures", "amount_words", "includes_vat", "notice_date", "reference"],
};

type Raw = Parameters<typeof summariseAward>[0];

/** `userId` is null when run in the background after an import. */
export async function readAwardNotice(noticeId: string, userId: string | null, force: boolean): Promise<AwardReading> {
  const sql = db();
  const [n] = await sql`select source_key, reference, status, award_extract from external_tenders where id = ${noticeId}`;
  if (!n) throw new Error("That award notice wasn't found.");
  if (n["status"] !== "awarded") throw new Error("This tender hasn't been awarded yet.");
  const cached = n["award_extract"] as AwardReading | null;
  if (cached && Array.isArray(cached.winners) && !force) return cached;
  await checkAIAllowance(userId, "awards");

  // 1. The notice page lists its documents; 2. the download pop-up names the file; 3. the PDF.
  const page = await (await get(n["source_key"], "text/html")).text();
  const doc = pickAwardDocument(parseBidDocuments(page));
  if (!doc) throw new Error("No Notice of Award document is listed on this CPBN notice yet.");
  const pdfUrl = parseDownloadLink(await (await get(`${CPBN_ORIGIN}/ajax/download/${doc.id}`, "text/html")).text());
  if (!pdfUrl) throw new Error("Couldn't find the award document's file on CPBN.");
  const bytes = new Uint8Array(await (await get(pdfUrl, "application/pdf")).arrayBuffer());
  if (bytes.length > MAX_PDF_BYTES) throw new Error("The award document is too large to read.");
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") throw new Error("The award document isn't a PDF.");

  const { data, model } = await generateJson({
    userId, system: SYSTEM, prompt: PROMPT, schema: SCHEMA, purpose: "awards",
    files: [{ mimeType: "application/pdf", base64: Buffer.from(bytes).toString("base64") }],
    fallback: "Open the notice on CPBN and type the winner and amount yourself.",
  });
  const reading: AwardReading = { ...summariseAward(data as Raw, n["reference"]), document_name: doc.name, pdf_url: pdfUrl, model, read_at: new Date().toISOString() };
  await sql`update external_tenders set award_extract = ${JSON.stringify(reading)}, award_pending = false, award_error = null where id = ${noticeId}`;
  return reading;
}

/** Per run, so an import stays light on CPBN (3 requests per notice) and on the free AI quota. */
const BACKGROUND_PER_RUN = 5;
const MAX_ATTEMPTS = 3;
let running = false;

/**
 * Reads newly published award notices queued by the import, so staff find the winner already filled in.
 * Runs after the import has answered; one run at a time; stops when the AI allowance is used up.
 * A notice whose award document isn't up yet is retried on the next few imports, then left for staff.
 */
export async function readPendingAwards(): Promise<{ read: number; failed: number }> {
  if (running || !hasAI("awards")) return { read: 0, failed: 0 };
  running = true;
  let read = 0, failed = 0;
  try {
    const sql = db();
    const queue = await sql`select id from external_tenders where award_pending and not hidden order by first_seen_at desc limit ${BACKGROUND_PER_RUN}`;
    for (const q of queue) {
      try {
        await readAwardNotice(q["id"], null, false);
        read++;
      } catch (e) {
        if (e instanceof AIUnavailable) break; // allowance or quota used up: try again after the next import
        failed++;
        const message = (e instanceof Error ? e.message : String(e)).slice(0, 300);
        await sql`update external_tenders set award_attempts = award_attempts + 1, award_error = ${message},
          award_pending = award_attempts + 1 < ${MAX_ATTEMPTS} where id = ${q["id"]}`;
      }
    }
  } finally {
    running = false;
  }
  if (read || failed) console.log(`Award notices read in the background: ${read} read, ${failed} failed`);
  return { read, failed };
}
