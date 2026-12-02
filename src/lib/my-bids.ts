import { useQuery } from "@tanstack/react-query";
import { listMyBids } from "./bids.functions";
import { useMe } from "./session";

export const MY_BIDS_KEY = ["my-bids"] as const;

/** The signed-in person's own quotes and applications. */
export function useMyBids() {
  const me = useMe();
  return useQuery({ queryKey: MY_BIDS_KEY, queryFn: () => listMyBids(), enabled: !!me, staleTime: 30_000 });
}
