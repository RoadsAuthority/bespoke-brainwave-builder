import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { canManage, isStaff } from "./auth-types";
import {
  DOC_KINDS, MAX_DOC_CHARS, MAX_DOC_PAGES, MAX_KEY_POINTS, SUMMARY_INSTRUCTIONS, SUMMARY_SCHEMA,
  checkPoint, checkSuggestion, documentFigures, documentForAI, findSection, publishProblems, summaryPrompt, type DocumentRow,
} from "./documents";

const text = (max: number) => z.string().trim().max(max);
const sourceUrl = z.string().trim().max(500).refine((u) => !u || /^https?:\/\/\S+$/.test(u), "Use a full web address starting with https://");

// ---------- reading ----------

/** Published documents for everyone; staff also see their own ministry's drafts (scope "admin"). */
export const listDocuments = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ scope: z.enum(["public", "admin"]), commitment_id: z.string().uuid().optional() }).parse(d))
  .handler(async ({ data }): Promise<DocumentRow[]> => {
    const { hasDatabase } = await import("@/server/db.server");
    if (!hasDatabase()) return [];
    const { loadDocuments } = await import("@/server/documents.server");
    const cid = data.commitment_id ? { commitmentId: data.commitment_id } : {};
    if (data.scope === "public") return loadDocuments({ publishedOnly: true, ...cid });
    const { requireUser } = await import("@/server/auth.server");
    const user = await requireUser("superadmin", "ministry_admin");
    return loadDocuments(user.role === "superadmin" ? cid : { voteId: user.vote_id!, ...cid });
  });

export const getDocument = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<{ doc: DocumentRow | null; aiReady: boolean }> => {
    const { hasDatabase } = await import("@/server/db.server");
    if (!hasDatabase()) return { doc: null, aiReady: false };
    const { loadDocuments } = await import("@/server/documents.server");
    const { currentUser } = await import("@/server/auth.server");
    const { hasAI } = await import("@/server/ai.server");
    const [doc] = await loadDocuments({ id: data.id });
    const me = await currentUser();
    if (!doc || (doc.status !== "published" && !canManage(me, doc.vote_id))) return { doc: null, aiReady: false };
    return { doc, aiReady: hasAI() && isStaff(me) };
  });

// ---------- writing (staff only) ----------

export const documentInput = z.object({
  vote_id: z.string().min(1, "Choose a ministry."),
  commitment_id: z.string().uuid().nullable(),
  kind: z.enum(DOC_KINDS),
  title: text(200).min(3, "Give the document a title."),
  source_url: sourceUrl,
  file_name: text(200),
  pages: z.array(z.string()).min(1, "Add the document's text.").max(MAX_DOC_PAGES, `That document has too many pages (${MAX_DOC_PAGES.toLocaleString("en-NA")} max).`),
});

export const createDocument = createServerFn({ method: "POST" })
  .validator((d: unknown) => documentInput.parse(d))
  .handler(async ({ data: d }) => {
    const { db } = await import("@/server/db.server");
    const { requireUser } = await import("@/server/auth.server");
    const user = await requireUser("superadmin", "ministry_admin");
    const sql = db();
    const voteId = user.role === "ministry_admin" ? user.vote_id! : d.vote_id;
    const [ministry] = await sql`select name from ministries where vote_id = ${voteId}`;
    if (!ministry) throw new Error("Choose a ministry.");
    if (d.commitment_id) {
      const [c] = await sql`select vote_id from commitments where id = ${d.commitment_id}`;
      if (!c || c["vote_id"] !== voteId) throw new Error("The linked commitment must belong to the same ministry.");
    }
    // Postgres text can't hold NUL characters, which some PDFs contain.
    const pages = d.pages.map((p) => p.replaceAll("\0", "").slice(0, 200_000));
    const chars = pages.reduce((s, p) => s + p.length, 0);
    if (chars < 200) throw new Error("Hardly any text was found. If this is a scanned PDF, use a version with selectable text.");
    if (chars > MAX_DOC_CHARS) throw new Error(`This document is too long to store (${MAX_DOC_CHARS / 1e6} million characters max). Split it into parts.`);
    // Long documents covering many ministries: point the AI at this ministry's section.
    const section = pages.length > 1 ? findSection(pages, ministry["name"], voteId) : null;
    const [row] = await sql`insert into documents (vote_id, commitment_id, kind, title, source_url, file_name, page_count, focus_from, focus_to, created_by)
      values (${voteId}, ${d.commitment_id}, ${d.kind}, ${d.title}, ${d.source_url || null}, ${d.file_name}, ${pages.length},
        ${section?.from ?? null}, ${section?.to ?? null}, ${user.id}) returning id`;
    const id = row!["id"] as string;
    // Save pages in batches of ~1 MB so no single database request gets too large.
    try {
      for (let start = 0; start < pages.length; ) {
        let end = start, size = 0;
        while (end < pages.length && (end === start || size + pages[end]!.length < 1_000_000)) size += pages[end++]!.length;
        const nums = Array.from({ length: end - start }, (_, k) => start + k + 1);
        await sql`insert into document_pages (document_id, page_no, text)
          select ${id}, n, t from unnest(${nums}::int[], ${pages.slice(start, end)}::text[]) as x(n, t)`;
        start = end;
      }
    } catch (e) {
      await sql`delete from documents where id = ${id}`;
      throw e;
    }
    return { id, section };
  });

async function requireDocManager(id: string) {
  const { requireUser } = await import("@/server/auth.server");
  const { loadPages } = await import("@/server/documents.server");
  const user = await requireUser("superadmin", "ministry_admin");
  const doc = await loadPages(id);
  if (!doc) throw new Error("That document no longer exists.");
  if (!canManage(user, doc.vote_id)) throw new Error("You can only manage your ministry's documents.");
  return { user, pages: doc.pages };
}

const aiAnswer = z.object({
  headline: z.string(),
  summary: z.string(),
  key_points: z.array(z.object({ text: z.string(), quote: z.string(), page: z.number() })),
  youth_and_jobs: z.string(),
  indicator_value: z.object({ found: z.boolean(), value: z.number().optional(), quote: z.string().optional(), page: z.number().optional() }),
});

/**
 * Ask the AI for a draft summary of pages `from`–`to` (default: the saved focus, else from page 1),
 * then check every quote and figure against the WHOLE document.
 */
export const generateSummary = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: z.string().uuid(), from: z.number().int().min(1).optional(), to: z.number().int().min(1).optional() })
    .refine((r) => !r.from || !r.to || r.to >= r.from, "The last page must come after the first page.").parse(d))
  .handler(async ({ data }) => {
    const { db } = await import("@/server/db.server");
    const { checkAIAllowance, generateJson } = await import("@/server/ai.server");
    const { user, pages } = await requireDocManager(data.id);
    await checkAIAllowance(user.id);
    const sql = db();
    const [meta] = await sql`select d.title, d.kind, d.focus_from, d.focus_to, m.name as ministry, c.indicator, c.unit
      from documents d join ministries m on m.vote_id = d.vote_id left join commitments c on c.id = d.commitment_id where d.id = ${data.id}`;
    const from: number = data.from ?? meta!["focus_from"] ?? 1;
    const to: number = data.to ?? (data.from ? pages.length : meta!["focus_to"] ?? pages.length);
    const read = documentForAI(pages, from, to);
    const docText = read.text;
    const { data: raw, model } = await generateJson({
      userId: user.id,
      system: SUMMARY_INSTRUCTIONS,
      schema: SUMMARY_SCHEMA,
      prompt: summaryPrompt({
        title: meta!["title"], ministry: meta!["ministry"], kind: meta!["kind"], text: docText,
        indicator: meta!["indicator"] ? { name: meta!["indicator"], unit: meta!["unit"] ?? "" } : undefined,
        pages: { from: read.from, to: read.to, total: pages.length },
      }),
    });
    const parsed = aiAnswer.safeParse(raw);
    if (!parsed.success) throw new Error("The AI returned an incomplete answer. Try again, or write the summary yourself.");
    const a = parsed.data;
    const points = a.key_points.slice(0, MAX_KEY_POINTS).map((p) => checkPoint(pages, {
      text: p.text.trim().slice(0, 600), quote: p.quote.trim().slice(0, 600), page: Math.round(p.page),
    }));
    const iv = a.indicator_value;
    const suggestion = meta!["indicator"] && iv.found && typeof iv.value === "number" && iv.quote
      ? checkSuggestion(pages, { value: iv.value, quote: iv.quote.slice(0, 600), page: Math.round(iv.page ?? 1) })
      : null;
    await sql`update documents set headline = ${a.headline.trim().slice(0, 200)}, summary = ${a.summary.trim().slice(0, 4000)},
      key_points = ${JSON.stringify(points)}, youth_and_jobs = ${a.youth_and_jobs.trim().slice(0, 2000)},
      suggestion = ${suggestion ? JSON.stringify(suggestion) : null}, ai_model = ${model}, focus_from = ${read.from}, focus_to = ${read.to},
      status = 'draft', reviewed_by = null, published_at = null, updated_at = now()
      where id = ${data.id}`;
    const problems = publishProblems({ headline: a.headline, summary: a.summary, youth_and_jobs: a.youth_and_jobs, key_points: points }, documentFigures(pages));
    return { verified: points.filter((p) => p.verified).length, total: points.length, from: read.from, to: read.to, pageCount: pages.length, problems };
  });

export const saveDocument = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({
    id: z.string().uuid(),
    title: text(200).min(3, "Give the document a title."),
    source_url: sourceUrl,
    headline: text(200),
    summary: text(4000),
    youth_and_jobs: text(2000),
    key_points: z.array(z.object({ text: text(600).min(1, "A key point is empty."), quote: text(600), page: z.number().int().min(1) })).max(MAX_KEY_POINTS),
  }).parse(d))
  .handler(async ({ data: d }) => {
    const { db } = await import("@/server/db.server");
    const { pages } = await requireDocManager(d.id);
    // Never trust the browser's idea of what is verified: re-check against the stored text.
    const points = d.key_points.map((p) => checkPoint(pages, p));
    // Any edit by staff sends a published document back to draft until it is published again.
    await db()`update documents set title = ${d.title}, source_url = ${d.source_url || null}, headline = ${d.headline}, summary = ${d.summary},
      youth_and_jobs = ${d.youth_and_jobs}, key_points = ${JSON.stringify(points)},
      status = 'draft', reviewed_by = null, published_at = null, updated_at = now() where id = ${d.id}`;
    return { problems: publishProblems({ headline: d.headline, summary: d.summary, youth_and_jobs: d.youth_and_jobs, key_points: points }, documentFigures(pages)) };
  });

export const setPublished = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: z.string().uuid(), publish: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const { db } = await import("@/server/db.server");
    const { loadDocuments } = await import("@/server/documents.server");
    const { user, pages } = await requireDocManager(data.id);
    if (data.publish) {
      const [doc] = await loadDocuments({ id: data.id });
      const problems = publishProblems(doc!, documentFigures(pages));
      if (problems.length) throw new Error(problems.join(" "));
      await db()`update documents set status = 'published', reviewed_by = ${user.id}, published_at = now() where id = ${data.id}`;
    } else {
      await db()`update documents set status = 'draft', reviewed_by = null, published_at = null where id = ${data.id}`;
    }
    return { ok: true };
  });

export const deleteDocument = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { db } = await import("@/server/db.server");
    await requireDocManager(data.id);
    await db()`delete from documents where id = ${data.id}`;
    return { ok: true };
  });
