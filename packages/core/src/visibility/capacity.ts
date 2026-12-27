// What a caller may know of a record's places (stage 26, ADR 0433). Staff see the real numbers.
// A customer or the public is told only what the object's `show` allows, worked out here, in the
// host: `exact` the number left, `low` available, "only N left" at or below the threshold, or
// sold out, `availability` available or sold out. Never held or taken, and never the pool's.
//
// A customer or the public may ask about a record they may read (stage 27, ADR 0438, amending
// ADR 0433): a ticket type the public scope shows them (while its event is on sale), or one of
// their own. Any other record is not found, as one that does not exist. The answer is limited to
// `show`.
//
// A record something can wait for (a class whose bookings have a waitlist, ADR 0520) also says
// how many wait, never who, and when the waitlist stops moving people in: the class's own facts,
// given to everyone who may ask about its places (stage 96 step 7, for the owner's review). With
// `show: "exact"` they are also told how many places it has, and, when what takes its places
// declares requests (a booking's cancel), until when each enters its first state (in time).
import { moveOrigins, type WaitlistWay } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { keptBack } from "../capacity/keeps.ts";
import { waitlistOf } from "../capacity/waitlist.ts";
import { waitlistWay } from "../capacity/waitlist-offers.ts";
import { NotFoundError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { CapacityDefinition, ObjectDefinition } from "../fields/types.ts";
import {
  boundMoment,
  extensionSettingValues,
  pathReader,
  windowNumber,
} from "../records/windows.ts";
import { unknownObject } from "./customer.ts";
import { givesFacts } from "./gives.ts";
import {
  type AnyRow,
  orgReader,
  type Reader,
  type VisibleSource,
  visibleSource,
  visibleTable,
} from "./index.ts";

export type CapacityStatus = "available" | "low" | "sold_out";

/** capacity.get's answer. Outside callers get `status` and at most `available`. */
export interface CapacityView {
  object: string;
  id: string;
  status: CapacityStatus;
  /** Places left (the fewer of the record's and its pool's); null when unlimited. */
  available?: number | null;
  places?: number | null;
  held?: number;
  taken?: number;
  show?: CapacityDefinition["show"];
  lowAt?: number | null;
  pool?: {
    object: string;
    id: string;
    places: number | null;
    held: number;
    taken: number;
    available: number | null;
  } | null;
  /** Only on a record something can wait for: how many wait, and the waitlist's cut-off. */
  waitlist?: WaitlistFacts;
  /**
   * Only when what takes the record's places declares requests (a booking's `cancel`): until when
   * each, made by one holding a place, enters its first state (cancelled in time), ISO 8601;
   * null when that has no end or cannot be worked out.
   */
  requests?: Record<string, string | null>;
  /**
   * Only when what takes the record's places gives its customer something (ADR 2141, a booking's
   * online link) and it is given for this record: when it opens and closes, never what it is.
   */
  gives?: Record<string, { opensAt: string | null; closesAt: string | null }>;
}

/**
 * Until when each request of the object that takes `name`'s places (a booking's cancel) enters its
 * first state for one holding a place on `id` (the window of the move from its first confirmed
 * state), read as the host; undefined when nothing that claims it declares requests.
 */
async function requestEnds(
  reader: Reader,
  name: string,
  id: string,
): Promise<Record<string, string | null> | undefined> {
  const claimant = listObjects().find(
    (o) => o.claims?.object === name && o.states?.requests && o.states.field,
  );
  const states = claimant?.states;
  const claims = claimant?.claims;
  if (!claimant || !states?.requests || !claims) return undefined;
  return requestEndsOf(reader, claimant, claims.confirmed[0] ?? states.initial, {
    [claims.on]: id,
  });
}

/**
 * Until when each request of `object` enters its first state for a record in `holding` with
 * `values`, made or not (a booking about to be made, an appointment at a free time), read as the
 * host: null for one with no end, or that cannot be worked out.
 */
export async function requestEndsOf(
  reader: Reader,
  object: ObjectDefinition,
  holding: string | undefined,
  values: Record<string, unknown>,
): Promise<Record<string, string | null>> {
  const states = object.states;
  const org = orgReader(reader.db);
  const out: Record<string, string | null> = {};
  if (!states?.requests) return out;
  for (const [request, into] of Object.entries(states.requests)) {
    const to = into[0];
    const move = states.moves.find(
      (m) => m.to === to && holding !== undefined && moveOrigins(m).includes(holding),
    );
    const until = (move?.customerWindow ?? move?.window)?.until;
    const moment = until
      ? await boundMoment(org, pathReader(org, object, { ...values, [states.field]: to }), until)
      : null;
    out[request] = moment === null ? null : new Date(moment).toISOString();
  }
  return out;
}

/** A waitlist on a record's places: how many wait (never who) and when it stops (ISO 8601). */
export interface WaitlistFacts {
  waiting: number;
  /** When the waitlist stops moving people in; null when it cannot be worked out. */
  closesAt: string | null;
  /**
   * Only where places may be offered (ADR 2250), what a business chose for this record: what
   * happens to a place that comes free, how long somebody asked has to say yes, the most who may
   * wait (null: no limit) and how long somebody moved in late may cancel for free (null: no longer
   * than anyone).
   */
  way?: WaitlistWay;
  answerMinutes?: number | null;
  most?: number | null;
  freeMinutes?: number | null;
}

/** The waitlist on `name`'s places (the claimant object that waits for them), read as the host. */
async function waitlistFacts(
  reader: Reader,
  name: string,
  id: string,
): Promise<WaitlistFacts | undefined> {
  const t = listObjects()
    .map(waitlistOf)
    .find((w) => w?.claims.object === name);
  if (!t) return undefined;
  const org = orgReader(reader.db);
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const row = (await (org.db as Kysely<any>)
    .selectFrom(t.source)
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where(t.onColumn, "=", id)
    .where(t.stateColumn, "=", t.waitlist.state)
    .executeTakeFirst()) as { n: number | string } | undefined;
  const at = pathReader(org, t.object, { [t.claims.on]: id });
  const closes = await boundMoment(org, at, t.waitlist.until);
  const facts: WaitlistFacts = {
    waiting: Number(row?.n ?? 0),
    closesAt: closes === null ? null : new Date(closes).toISOString(),
  };
  if (!t.waitlist.offers) return facts;
  return {
    ...facts,
    way: await waitlistWay(at, t),
    answerMinutes: await windowNumber(at, t.waitlist.offers.minutes, Math.max),
    most: await windowNumber(at, t.waitlist.most, Math.min),
    freeMinutes: await windowNumber(at, t.waitlist.drop?.minutes, Math.max),
  };
}

interface Row {
  places: number | null;
  held: number;
  taken: number;
  pool_object_type: string | null;
  pool_record_id: string | null;
  pool_places: number | null;
  pool_held: number | null;
  pool_taken: number | null;
}

const left = (places: number | null, held: number, taken: number) =>
  places === null ? null : Math.max(places - held - taken, 0);

/** The status `show` gives for `available` places left (null: unlimited). */
export function capacityStatus(
  capacity: CapacityDefinition,
  available: number | null,
): CapacityStatus {
  if (available === null) return "available";
  if (available === 0) return "sold_out";
  if (capacity.show === "low" && capacity.lowAt !== undefined && available <= capacity.lowAt) {
    return "low";
  }
  return "available";
}

/** What `show` lets someone outside the organisation know. */
export function outsideView(
  object: ObjectDefinition & { capacity: CapacityDefinition },
  id: string,
  available: number | null,
  places?: number | null,
): CapacityView {
  const status = capacityStatus(object.capacity, available);
  const base = { object: object.name, id, status };
  switch (object.capacity.show) {
    case "exact":
      // The number left, and of how many (stage 96 step 7: "5 of 14 places left").
      return { ...base, available, ...(places === undefined ? {} : { places }) };
    case "low":
      return status === "low" ? { ...base, available } : base;
    default:
      return base;
  }
}

/** The declaration with `show` as the business set it (`showSetting`, ADR 2140). */
async function asChosen<T extends ObjectDefinition & { capacity: CapacityDefinition }>(
  reader: Reader,
  object: T,
): Promise<T> {
  const { showSetting } = object.capacity;
  if (!showSetting || !object.extension) return object;
  const chosen = (await extensionSettingValues(reader.db, object.extension))[showSetting];
  const show =
    chosen === "exact" || chosen === "low" || chosen === "availability"
      ? chosen
      : object.capacity.show;
  return { ...object, capacity: { ...object.capacity, show } };
}

/** Whether an outside caller may read the record through the seam (their own or the public's). */
async function readableBy(reader: Reader, object: ObjectDefinition, id: string): Promise<boolean> {
  let source: VisibleSource<AnyRow, string>;
  try {
    source = visibleSource(reader, object);
  } catch {
    // The object does not exist for this caller.
    return false;
  }
  // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view, not a key of the typed schema.
  const row = await (reader.db as any)
    .selectFrom(source)
    .select("id")
    .where("id", "=", id)
    .executeTakeFirst();
  return Boolean(row);
}

/**
 * A record's places for `reader`: everything for staff, what `show` allows for a customer or the
 * public. An object without a capacity, or a record not live, is not found.
 */
export async function readCapacity(
  reader: Reader,
  name: string,
  id: string,
): Promise<CapacityView> {
  const object = getObject(name);
  if (!object?.capacity) throw unknownObject(name);
  const withCapacity = await asChosen(
    reader,
    object as ObjectDefinition & { capacity: CapacityDefinition },
  );
  // Whether the record is live, read as the organisation: the caller's own scope would hide a
  // record that is not theirs, which is every record a buyer asks about.
  const live = await orgReader(reader.db)
    .db.selectFrom(visibleTable(orgReader(reader.db), object, "t"))
    .select("t.deleted_at")
    .where("t.id", "=", id)
    .executeTakeFirst();
  if (!live || live.deleted_at !== null) throw new NotFoundError(name, id);
  if (reader.principal.kind !== "staff" && !(await readableBy(reader, object, id))) {
    throw new NotFoundError(name, id);
  }
  const row = (await reader.db
    .selectFrom("core_capacity as c")
    .leftJoin("core_capacity as p", (join) =>
      join
        .onRef("p.object_type", "=", "c.pool_object_type")
        .onRef("p.record_id", "=", "c.pool_record_id"),
    )
    .select([
      "c.places",
      "c.held",
      "c.taken",
      "c.pool_object_type",
      "c.pool_record_id",
      "p.places as pool_places",
      "p.held as pool_held",
      "p.taken as pool_taken",
    ])
    .where("c.object_type", "=", name)
    .where("c.record_id", "=", id)
    .executeTakeFirst()) as Row | undefined;
  const own = row ? left(row.places, row.held, row.taken) : null;
  const pool =
    row?.pool_object_type && row.pool_record_id
      ? {
          object: row.pool_object_type,
          id: row.pool_record_id,
          places: row.pool_places,
          held: row.pool_held ?? 0,
          taken: row.pool_taken ?? 0,
          available: left(row.pool_places, row.pool_held ?? 0, row.pool_taken ?? 0),
        }
      : null;
  const available =
    own === null
      ? (pool?.available ?? null)
      : pool?.available == null
        ? own
        : Math.min(own, pool.available);
  const waitlist = await waitlistFacts(reader, name, id);
  const requests = await requestEnds(reader, name, id);
  const gives = await givesFacts(reader, name, id);
  const also = {
    ...(waitlist ? { waitlist } : {}),
    ...(requests ? { requests } : {}),
    ...(gives ? { gives } : {}),
  };
  if (reader.principal.kind !== "staff") {
    return { ...outsideView(withCapacity, id, available, row?.places ?? null), ...also };
  }
  return {
    object: name,
    id,
    status: capacityStatus(withCapacity.capacity, available),
    available,
    places: row?.places ?? null,
    held: (row?.held ?? 0) - (await keptBack(reader.db, name, id)),
    taken: row?.taken ?? 0,
    show: withCapacity.capacity.show,
    lowAt: object.capacity.lowAt ?? null,
    pool,
    ...also,
  };
}
