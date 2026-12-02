import { db } from "./db.server";
import type { CheckedPoint, DocKind, DocumentRow, Suggestion } from "@/lib/documents";

type Filter = { id?: string; publishedOnly?: boolean; voteId?: string; commitmentId?: string };

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

/** Documents without their page text (which can be megabytes). */
export async function loadDocuments(f: Filter): Promise<DocumentRow[]> {
  const rows = await db()`
    select d.id, d.vote_id, d.commitment_id, d.kind, d.title, d.source_url, d.file_name, d.page_count,
      d.headline, d.summary, d.key_points, d.youth_and_jobs, d.suggestion, d.ai_model, d.focus_from, d.focus_to, d.status,
      r.role as reviewer_role, d.published_at, d.created_at, d.updated_at
    from documents d left join users r on r.id = d.reviewed_by
    where (${f.id ?? null}::uuid is null or d.id = ${f.id ?? null}::uuid)
      and (${!!f.publishedOnly} = false or d.status = 'published')
      and (${f.voteId ?? null}::text is null or d.vote_id = ${f.voteId ?? null}::text)
      and (${f.commitmentId ?? null}::uuid is null or d.commitment_id = ${f.commitmentId ?? null}::uuid)
    order by coalesce(d.published_at, d.updated_at) desc
    limit 500`;
  return rows.map((r) => ({
    id: r["id"], vote_id: r["vote_id"], commitment_id: r["commitment_id"], kind: r["kind"] as DocKind, title: r["title"],
    source_url: r["source_url"], file_name: r["file_name"], page_count: Number(r["page_count"]),
    headline: r["headline"], summary: r["summary"], key_points: r["key_points"] as CheckedPoint[], youth_and_jobs: r["youth_and_jobs"],
    suggestion: (r["suggestion"] as Suggestion | null) ?? null, ai_model: r["ai_model"],
    focus_from: r["focus_from"] === null ? null : Number(r["focus_from"]),
    focus_to: r["focus_to"] === null ? null : Number(r["focus_to"]),
    status: r["status"], reviewer_role: r["reviewer_role"] ?? null,
    published_at: iso(r["published_at"]), created_at: iso(r["created_at"])!, updated_at: iso(r["updated_at"])!,
  }));
}

/** A document's full text, one string per page (pages live in document_pages). */
export async function loadPages(id: string): Promise<{ vote_id: string; pages: string[] } | null> {
  const sql = db();
  const [r] = await sql`select vote_id, page_count from documents where id = ${id}`;
  if (!r) return null;
  const rows = await sql`select page_no, text from document_pages where document_id = ${id} order by page_no`;
  const pages: string[] = Array.from({ length: Number(r["page_count"]) }, () => "");
  for (const p of rows) pages[Number(p["page_no"]) - 1] = p["text"] as string;
  return { vote_id: r["vote_id"], pages };
}
