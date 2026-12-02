import { createServerFn } from "@tanstack/react-start";

export const getLedger = createServerFn({ method: "GET" }).handler(async () => {
  const { loadLedger } = await import("@/server/ledger.server");
  return loadLedger();
});
