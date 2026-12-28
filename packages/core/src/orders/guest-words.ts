// What a guest's email and page say of their place (stage 183, ADR 2433).
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { businessName } from "../agreements/copy.ts";
import { getObject } from "../fields/index.ts";
import { viewColumnOf } from "../records/columns.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import type { OrderPersonRow } from "./people.ts";
import { viewRow } from "./sellable.ts";

type Db = Kysely<CoreDatabase>;

/** Who booked a place, by first name, and the business's name. */
export async function bookedWords(db: Db, place: OrderPersonRow) {
  const [business, booker] = await Promise.all([
    businessName(db),
    db
      .selectFrom("core_order as o")
      .leftJoin("core_person as p", "p.id", "o.person_id")
      .select(["p.given_name", "p.display_name"])
      .where("o.id", "=", place.order_id)
      .executeTakeFirst(),
  ]);
  const name = booker?.given_name?.trim() || booker?.display_name?.trim().split(" ")[0] || null;
  return { business, booker: name };
}

/** What the place is at: the title of the record the limits count over (an event). */
export async function placeTitle(
  db: Db,
  place: Pick<OrderPersonRow, "of_object" | "of_id">,
): Promise<string | null> {
  const object = getObject(place.of_object);
  const field = object?.fields.find((f) => f.name === object.titleField);
  const column = field ? viewColumnOf(field) : null;
  if (!object || !column) return null;
  const row = await viewRow(db, visibleSource(orgReader(db), object), place.of_id);
  const title = row?.[column];
  return title == null || title === "" ? null : String(title);
}
