// What orders are in, for a queued call whose amount is money in cents; nothing for any other call.

import { useOp } from "#/lib/query";
import { AMOUNT_IN_CENTS } from "./describe.ts";

export function useCents(operation: string): string | undefined {
  const enabled = AMOUNT_IN_CENTS.has(operation);
  return (
    useOp("order.settings.get", {}, { staleTime: 5 * 60_000, enabled }).data?.currency ?? undefined
  );
}
