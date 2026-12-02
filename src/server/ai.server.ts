// Google Gemini API (free tier). Server-only: GEMINI_API_KEY must never reach the browser.
// Free-tier requests may be used by Google to improve its models, so send PUBLIC documents only.

const DEFAULT_MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash"];
const PER_USER_PER_DAY = 20;
const SITE_PER_DAY = 200;

export const hasAI = () => Boolean(process.env["GEMINI_API_KEY"]);

export class AIUnavailable extends Error {}

/** Throws a friendly error when this user or the whole site has used today's AI allowance. */
export async function checkAIAllowance(userId: string) {
  const { db } = await import("./db.server");
  const [r] = await db()`select count(*) filter (where user_id = ${userId})::int as mine, count(*)::int as all
    from ai_usage where created_at > now() - interval '1 day'`;
  if ((r?.["mine"] ?? 0) >= PER_USER_PER_DAY) throw new AIUnavailable(`You've used today's ${PER_USER_PER_DAY} AI drafts. Write the summary yourself, or try again tomorrow.`);
  if ((r?.["all"] ?? 0) >= SITE_PER_DAY) throw new AIUnavailable("The site's AI allowance for today is used up. Write the summary yourself, or try again tomorrow.");
}

async function logUsage(userId: string, model: string, ok: boolean) {
  const { db } = await import("./db.server");
  await db()`insert into ai_usage (user_id, model, ok) values (${userId}, ${model}, ${ok})`;
}

/**
 * Ask Gemini for JSON matching `schema`. Tries the next model when one is overloaded or out of
 * free quota (429/5xx), so a busy model doesn't break a demo.
 */
export async function generateJson(o: { userId: string; system: string; prompt: string; schema: object }): Promise<{ data: unknown; model: string }> {
  const key = process.env["GEMINI_API_KEY"];
  if (!key) throw new AIUnavailable("AI summaries are not set up on this site. Write the summary yourself.");
  const models = (process.env["GEMINI_MODELS"] ?? "").split(",").map((m) => m.trim()).filter(Boolean);
  let lastProblem = "";
  for (const model of models.length ? models : DEFAULT_MODELS) {
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: o.system }] },
          contents: [{ role: "user", parts: [{ text: o.prompt }] }],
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
    if (!res.ok) {
      await logUsage(o.userId, model, false);
      console.error("Gemini error", res.status, body.error?.message);
      throw new Error("The AI service rejected the request. Write the summary yourself, or try a shorter document.");
    }
    const c = body.candidates?.[0];
    const text = c?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (c?.finishReason !== "STOP" || !text) {
      await logUsage(o.userId, model, false);
      lastProblem = c?.finishReason === "MAX_TOKENS" ? "The AI's answer was cut off." : "The AI couldn't summarise this document.";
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
  throw new AIUnavailable(`${lastProblem || "The AI service is unavailable."} Try again in a few minutes, or write the summary yourself.`);
}
