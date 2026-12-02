/** Server-function errors: validation failures arrive as a JSON list of zod issues; show the first message. */
export function readError(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  try {
    const issues = JSON.parse(msg);
    if (Array.isArray(issues) && issues[0]?.message) return String(issues[0].message);
  } catch { /* plain message */ }
  return msg || "Something went wrong. Please try again.";
}
