// What staff see of a guest (stage 181): who brings them, and whether to check who they are. There is
// no picture of somebody who has never been, or who does not want one kept, so the check is their ID.

import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { photosOf } from "../care/store.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { jsonList } from "../records/common.ts";
import { holds } from "./target.ts";

type Db = Kysely<CoreDatabase>;

/** Those of these People staff check the ID of: no picture is held, and they are a guest or said no to one. */
export async function whoseIdToCheck(
  db: Db,
  personIds: readonly string[],
  guests: ReadonlySet<string>,
  now: string,
): Promise<Set<string>> {
  if (!personIds.length) return new Set();
  const [answers, pictures] = await Promise.all([
    photosOf(db, personIds, now),
    db
      .selectFrom("core_member_file")
      .select("person_id")
      .where("use", "=", "profile")
      .where("person_id", "in", jsonList(personIds))
      .execute(),
  ]);
  const pictured = new Set(pictures.map((p) => p.person_id));
  return new Set(
    personIds.filter(
      (id) => !pictured.has(id) && (guests.has(id) || answers.get(id)?.app === false),
    ),
  );
}

/** Who brings each guest of a class, by the guest's id. Empty where nobody is one. */
export async function guestsOfRecord(db: Db, recordId: string): Promise<Map<string, string>> {
  const rows = await db
    .selectFrom("core_guest_visit as g")
    .innerJoin("core_person as m", "m.id", "g.member_id")
    .select(["g.person_id", "m.display_name"])
    .where("g.record_id", "=", recordId)
    .where("g.state", "!=", "cancelled")
    .execute();
  return new Map(rows.map((r) => [r.person_id, r.display_name]));
}

/** Who brought each of these check-ins, by the check-in's id: the visit they were brought to then. */
export async function broughtBy(
  db: Db,
  visits: readonly { id: string; person_id: string; at: string }[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!visits.length) return out;
  const rows = await db
    .selectFrom("core_guest_visit as g")
    .innerJoin("core_person as m", "m.id", "g.member_id")
    .select(["g.person_id", "g.starts_at", "g.ends_at", "m.display_name"])
    .where("g.person_id", "in", jsonList([...new Set(visits.map((v) => v.person_id))]))
    .where("g.state", "=", "came")
    .execute();
  for (const visit of visits) {
    const came = Date.parse(visit.at);
    const found = rows.find(
      (r) =>
        r.person_id === visit.person_id &&
        came >= Date.parse(r.starts_at) - EARLY_MS &&
        came < Date.parse(r.ends_at),
    );
    if (found) out.set(visit.id, found.display_name);
  }
  return out;
}

/** How long before a visit starts a check-in is still for it, as `guestCame` has it. */
const EARLY_MS = 2 * 3_600_000;

/** The first names of the guests a member has with them now at a location, or is about to have. */
export async function guestsWith(
  db: Db,
  memberId: string,
  location: string,
  now: string,
): Promise<string[]> {
  const rows = await db
    .selectFrom("core_guest_visit")
    .select("first_name")
    .where("member_id", "=", memberId)
    .where("location_id", "=", location)
    .where("state", "in", ["coming", "came"])
    .where("ends_at", ">", now)
    .where("starts_at", "<", new Date(Date.parse(now) + EARLY_MS).toISOString())
    .orderBy("starts_at")
    .orderBy("id")
    .execute();
  return [...new Set(rows.map((r) => r.first_name))];
}

/** The first names of the guests whose places go with a member's own booking when it enters `state`. */
export async function guestsGoing(
  db: Db,
  object: ObjectDefinition,
  id: string,
  state: string,
): Promise<string[]> {
  if (!object.guests || holds(object, state)) return [];
  const rows = await db
    .selectFrom("core_guest_visit")
    .select("first_name")
    .where("host_type", "=", object.name)
    .where("host_id", "=", id)
    .where("state", "=", "coming")
    .orderBy("created_at")
    .orderBy("id")
    .execute();
  return rows.map((r) => r.first_name);
}
