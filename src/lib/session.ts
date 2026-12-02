import { getRouteApi } from "@tanstack/react-router";
import type { Ledger } from "./data";
import type { SessionUser } from "./auth-types";

// The root route loads the ledger and the signed-in user once per navigation (see __root.tsx);
// every page reads them from here. Call router.invalidate() after a change to reload both.
const root = getRouteApi("__root__");

export const useLedger = (): Ledger => root.useLoaderData().ledger;
export const useMe = (): SessionUser | null => root.useLoaderData().me;
