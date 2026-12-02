// Google Gemini API (free tier). Server-only: the keys must never reach the browser.
// Free-tier requests may be used by Google to improve its models, so send PUBLIC documents only.
//
// Keys: GEMINI_API_KEY (document summaries) and optionally GEMINI_AWARDS_API_KEY (reading award
// notices). Award reading tries its own key first and falls back to the main one. A free-tier quota
// belongs to a Google Cloud project, so the second key only adds quota if it's from another project.

const DEFAULT_MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash"];
const PER_USER_PER_DAY = 20;
const SITE_PER_DAY = 200;

export type AIPurpose = "summaries" | "awards";

function aiKeys(purpose: AIPurpose): string[] {
  const main = process.env["GEMINI_API_KEY"], awards = process.env["GEMINI_AWARDS_API_KEY"];
  const keys = purpose === "awards" ? [awards, main] : [main];
  return [...new Set(keys.filter((k): k is string => !!k && k.trim().length > 0).map((k) => k.trim()))];
}

export const hasAI = (purpose: AIPurpose = "summaries") => aiKeys(purpose).length > 0;

export class AIUnavailable extends Error {}

/**
 * Throws a friendly error when this user or the whole site has used today's AI allowance.
 * `userId` is null for background work (e.g. reading new award notices after an import).
 */
export async function checkAIAllowance(userId: string | null, purpose: AIPurpose = "summaries") {
  const { db } = await import("./db.server");
  const [r] = await db()`select count(*) filter (where user_id = ${userId})::int as mine, count(*)::int as all
    from ai_usage where created_at > now() - interval '1 day'`;
  if (userId && (r?.["mine"] ?? 0) >= PER_USER_PER_DAY) throw new AIUnavailable(`You've used today's ${PER_USER_PER_DAY} AI uses. Do it by hand, or try again tomorrow.`);
  if ((r?.["all"] ?? 0) >= SITE_PER_DAY * Math.max(1, aiKeys(purpose).length)) throw new AIUnavailable("The site's AI allowance for today is used up. Do it by hand, or try again tomorrow.");
}

async function logUsage(userId: string | null, model: string, ok: boolean) {
  const { db } = await import("./db.server");
  await db()`insert into ai_usage (user_id, model, ok) values (${userId}, ${model}, ${ok})`;
}

/**
 * Ask Gemini for JSON matching `schema`. Tries the next model when one is overloaded or out of
 * free quota (429/5xx), so a busy model doesn't break a demo.
 */
export async function generateJson(o: {
  userId: string | null; system: string; prompt: string; schema: object;
  /** Which keys to use (default: summaries) */
  purpose?: AIPurpose;
  /** Files the model reads along with the prompt, e.g. a scanned PDF (public documents only). */
  files?: { mimeType: string; base64: string }[];
  /** What staff can do instead if the AI fails, e.g. "Write the summary yourself." */
  fallback?: string;
}): Promise<{ data: unknown; model: string }> {
  const fallback = o.fallback ?? "Write the summary yourself.";
  const keys = aiKeys(o.purpose ?? "summaries");
  if (!keys.length) throw new AIUnavailable(`AI is not set up on this site. ${fallback}`);
  const models = (process.env["GEMINI_MODELS"] ?? "").split(",").map((m) => m.trim()).filter(Boolean);
  let lastProblem = "";
  // Every model on the first key, then every model on the next (a different quota).
  const badKeys = new Set<string>();
  for (const [key, model] of keys.flatMap((k) => (models.length ? models : DEFAULT_MODELS).map((m) => [k, m] as const))) {
    if (badKeys.has(key)) continue;
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: o.system }] },
          contents: [{ role: "user", parts: [...(o.files ?? []).map((f) => ({ inlineData: { mimeType: f.mimeType, data: f.base64 } })), { text: o.prompt }] }],
          generationConfig: { temperature: 0.2, responseMimeType: "application/json", responseJsonSchema: o.schema },
        }),
        // A busy model can hang; give up after 75 s and try the next one.
        signal: AbortSignal.timeout(75_000),
      });
    } catch {
      lastProblem = "The AI service did not answer in time.";
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      lastProblem = res.status === 429 ? "The free AI quota is used up for now." : "The AI service is busy.";
      continue;
    }
    const body = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[];
    };
    // A wrong, revoked or restricted key: skip to the next key, if there is one.
    if (res.status === 401 || res.status === 403 || (res.status === 400 && /api key/i.test(body.error?.message ?? ""))) {
      console.error("Gemini key refused", res.status, body.error?.message);
      badKeys.add(key);
      lastProblem = "An AI key was refused. Check GEMINI_API_KEY / GEMINI_AWARDS_API_KEY.";
      continue;
    }
    if (!res.ok) {
      await logUsage(o.userId, model, false);
      console.error("Gemini error", res.status, body.error?.message);
      throw new Error(`The AI service rejected the request. ${fallback}`);
    }
    const c = body.candidates?.[0];
    const text = c?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (c?.finishReason !== "STOP" || !text) {
      await logUsage(o.userId, model, false);
      lastProblem = c?.finishReason === "MAX_TOKENS" ? "The AI's answer was cut off." : "The AI couldn't read this document.";
      continue;
    }
    try {
      const data: unknown = JSON.parse(text);
      await logUsage(o.userId, model, true);
      return { data, model };
    } catch {
      await logUsage(o.userId, model, false);
      lastProblem = "The AI returned an unreadable answer.";
    }
  }
  throw new AIUnavailable(`${lastProblem || "The AI service is unavailable."} Try again in a few minutes. ${fallback}`);
}
