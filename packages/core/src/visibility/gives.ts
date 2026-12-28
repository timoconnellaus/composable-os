// What a customer is given while a record of theirs is live (the SDK's `gives`, stage 154, ADR
// 2141): a booked class's online link. The value sits on a record no outsider reads the field of;
// this is the one place that answers it, and only for a record that is the caller's own (or a live
// dependant's, where the object opens to guardians), in a state that gives it, between two moments
// by the host's clock. Everyone who may ask about the places is told when it opens, never the value.
import type { FirstChoice } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { NotFoundError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { boundMoment, type PathReader, pathReader } from "../records/windows.ts";
import { unknownObject } from "./customer.ts";
import { orgReader, ownReadSource, type Reader } from "./index.ts";

type Gives = NonNullable<ObjectDefinition["gives"]>[string];

/** Whether the first of the choice's paths with a value holds one of its values. */
export async function choiceHolds(reader: PathReader, choice: FirstChoice): Promise<boolean> {
  for (const path of choice.first) {
    const value = await reader.read(path);
    if (value === null || value === undefined || value === "") continue;
    return typeof value === "string" && choice.in.includes(value);
  }
  return false;
}

const iso = (moment: number | null) => (moment === null ? null : new Date(moment).toISOString());

/** When `given` opens and closes for the record `reader` reads. */
async function momentsOf(
  org: Reader,
  reader: PathReader,
  given: Gives,
): Promise<{ opens: number | null; closes: number | null }> {
  return {
    opens: await boundMoment(org, reader, given.opens),
    closes: await boundMoment(org, reader, given.closes),
  };
}

/**
 * When what one holding a place on `name`'s record `id` is given opens and closes, by its key, for
 * each that is given for that record; undefined when there is none. Never the value, nor whether
 * one has been filled in.
 */
export async function givesFacts(
  reader: Reader,
  name: string,
  id: string,
): Promise<Record<string, { opensAt: string | null; closesAt: string | null }> | undefined> {
  const claimant = listObjects().find((o) => o.claims?.object === name && o.gives);
  if (!claimant?.gives || !claimant.claims) return undefined;
  const org = orgReader(reader.db);
  const paths = pathReader(org, claimant, { [claimant.claims.on]: id });
  const out: Record<string, { opensAt: string | null; closesAt: string | null }> = {};
  for (const [key, given] of Object.entries(claimant.gives)) {
    if (given.when && !(await choiceHolds(paths, given.when))) continue;
    const { opens, closes } = await momentsOf(org, paths, given);
    out[key] = { opensAt: iso(opens), closesAt: iso(closes) };
  }
  return Object.keys(out).length ? out : undefined;
}

/** What `my.given` answers. */
export interface GivenView {
  /** The value, only between the two moments; null before, after, and when none is filled in. */
  value: string | null;
  opensAt: string | null;
  closesAt: string | null;
}

/**
 * What a customer is given of `key` for their record `id`, at `now`. A record that is not theirs,
 * is in no state that gives it, or whose class gives nothing is not found, all alike.
 */
export async function readGiven(
  reader: Reader,
  name: string,
  id: string,
  key: string,
  now: string,
): Promise<GivenView> {
  const object = getObject(name);
  const given = object?.gives && Object.hasOwn(object.gives, key) ? object.gives[key] : undefined;
  const stateField = object?.states?.field;
  if (!object || !given || !stateField) throw unknownObject(name);
  // Whose it is: the seam's own scope, which refuses anyone but a customer.
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const mine = await (reader.db as Kysely<any>)
    .selectFrom(ownReadSource(reader, object, "own"))
    .select("own.id")
    .where("own.id", "=", id)
    .executeTakeFirst();
  if (!mine) throw new NotFoundError(name, id);
  const org = orgReader(reader.db);
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const row = (await (org.db as Kysely<any>)
    .selectFrom(object.source)
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst()) as Record<string, unknown> | undefined;
  if (!row) throw new NotFoundError(name, id);
  const values: Record<string, unknown> = {};
  for (const field of object.fields) {
    if (field.column && Object.hasOwn(row, field.column)) values[field.name] = row[field.column];
  }
  const paths = pathReader(org, object, values);
  if (
    !given.live.includes(String(values[stateField])) ||
    (given.when && !(await choiceHolds(paths, given.when)))
  ) {
    throw new NotFoundError(name, id);
  }
  const { opens, closes } = await momentsOf(org, paths, given);
  const at = Date.parse(now);
  let value: string | null = null;
  // A moment that cannot be worked out opens nothing.
  if (opens !== null && closes !== null && at >= opens && at < closes) {
    for (const path of given.value) {
      const found = await paths.read(path);
      if (typeof found !== "string" || !found) continue;
      // An address that isn't https gives way to one named after it (ADR 2341's note on 2141): an
      // app may refuse to open it, and the customer is better given the business's own.
      if (/^(?!https:)[a-z][a-z0-9+.-]*:/i.test(found)) {
        value ??= found;
        continue;
      }
      value = found;
      break;
    }
  }
  return { value, opensAt: iso(opens), closesAt: iso(closes) };
}
