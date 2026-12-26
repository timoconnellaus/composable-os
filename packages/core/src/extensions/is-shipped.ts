import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";

/** Whether an extension is a pack of this release and is on: what a host read for packs asks. */
export async function isShippedPack(
  db: Kysely<CoreDatabase>,
  id: string | undefined,
): Promise<boolean> {
  if (!id) return false;
  const row = await db
    .selectFrom("core_extensions")
    .select(["source", "status"])
    .where("id", "=", id)
    .executeTakeFirst();
  return row?.source === "shipped" && row.status === "active";
}
