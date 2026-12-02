// The person who holds a thing (`heldBy`: a membership, a pass; ADR 1080, amended 2026-12-02): a
// held record is named by its holder wherever it is listed, and opens their page.
import { useOp } from "#/lib/query";
import type { ObjectInfo } from "#/lib/schema";
import { holderOf } from "#/lib/slice-map";

/**
 * The name of the person who holds `record` (a held object's), or null: the object is not held,
 * or the person cannot be read. One cached read per person, with the caller's own rights.
 */
export function useHolderName(
  info: Pick<ObjectInfo, "heldBy">,
  record: { values: Record<string, unknown> },
): string | null {
  const holder = holderOf(info, record.values);
  const person = useOp(
    "record.get",
    { object: "person", id: holder ?? "" },
    { enabled: Boolean(holder), staleTime: 60_000, retry: false },
  );
  return holder ? person.data?.title?.trim() || null : null;
}
