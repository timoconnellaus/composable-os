// What people must have first to get in at a location (stage 157, ADR 2173): a level or a skill, an
// induction usually. The same `Needs` a class type holds, kept in core_settings by location, so a
// location that asks for nothing has no row.
import { type CoreDatabase, jsonColumnOf } from "@composable-os/db";
import { type Needs, needsIn } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import type { HandlerContext } from "../operation.ts";

type Db = Kysely<CoreDatabase>;

const PREFIX = "door_needs:";

export async function loadDoorNeeds(db: Db, location: string): Promise<Needs | null> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", `${PREFIX}${location}`)
    .executeTakeFirst();
  return row ? needsIn(jsonColumnOf(db, row.value)) : null;
}

export function writeDoorNeeds(ctx: HandlerContext, location: string, needs: Needs | null): void {
  const key = `${PREFIX}${location}`;
  if (!needs) {
    ctx.write(ctx.db.deleteFrom("core_settings").where("key", "=", key));
    return;
  }
  const values = { value: JSON.stringify(needs), updated_at: ctx.now, updated_by: ctx.user.id };
  ctx.write(
    ctx.db
      .insertInto("core_settings")
      .values({ key, ...values })
      .onConflict((oc) => oc.column("key").doUpdateSet(values)),
  );
}

/** The locations whose door asks for something `names` finds. */
export async function doorsNeeding(
  db: Db,
  names: (needs: unknown) => boolean,
): Promise<{ id: string; title: string }[]> {
  const rows = await db
    .selectFrom("core_settings")
    .select(["key", "value"])
    .where("key", "like", `${PREFIX}%`)
    .execute();
  const ids = rows
    .filter((row) => names(jsonColumnOf(db, row.value)))
    .map((row) => row.key.slice(PREFIX.length));
  if (!ids.length) return [];
  const places = await db
    .selectFrom("core_location")
    .select(["id", "name"])
    .where("id", "in", ids)
    .execute();
  return places.map((place) => ({ id: place.id, title: place.name }));
}
