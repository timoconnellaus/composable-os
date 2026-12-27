// Places not given out for now (stage 173, ADR 2333): `capacity.keeps`. A class has so many places
// for each coach on it, and so many that only staff give out until a set time. Neither is a rule
// asked beside the counter: the places not given out are held on the counter itself, as one claim
// (`for_type` "kept"), so whatever reads what is left (the timetable, the waitlist, the database's
// own refusal) already leaves them out.
//
// How many are kept is worked out here (`keptOn`) and settled in SQL (`keepStatements`), under the
// counter's lock, as many as fit beside the places people have: someone taken off the class never
// takes anyone's place away, and the places that come free then go to nobody until there is room.
//
// It is settled in the batch of every write that changes it: a claim made or given back
// (records/lifecycle.ts), a coach added or taken off, the record's own places. What changes by
// itself (the time staff's places are let go, a setting) the minute cron settles
// (operations/capacity-keeps.ts), and hands what came free to whoever waits.
import { CompiledQuery, type Kysely } from "kysely";
import { ageOn } from "../ages/dates.ts";
import { dayOfEntry } from "../ages/enforce.ts";
import { birthDatesOf } from "../ages/store.ts";
import { ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type {
  CapacityDefinition,
  CapacityKeepsDefinition,
  ClaimsDefinition,
  ObjectDefinition,
} from "../fields/types.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import {
  boundMoment,
  largestOf,
  pathReader,
  type ReadCache,
  readCache,
  windowNumber,
} from "../records/windows.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { creditSimulatedClaim, readCounter } from "./records.ts";
import { handOnFree } from "./waitlist.ts";

type Db = HandlerContext["db"];
type Values = Record<string, unknown>;

/** The `for_type` of the claim that holds the places kept back. */
export const KEPT_FOR = "kept";

/** An object that keeps places back, and what claims them. */
export interface KeepsTarget {
  object: ObjectDefinition;
  capacity: CapacityDefinition;
  keeps: CapacityKeepsDefinition;
  claimant: ObjectDefinition;
  claims: ClaimsDefinition;
}

/** What an object keeps back, or null when it declares nothing. */
export function keepsOf(object: ObjectDefinition | undefined): KeepsTarget | null {
  const capacity = object?.capacity;
  if (!object || !capacity?.keeps) return null;
  const claimant = listObjects().find((o) => o.claims?.object === object.name);
  if (!claimant?.claims || !claimant.states) return null;
  return { object, capacity, keeps: capacity.keeps, claimant, claims: claimant.claims };
}

/** Every object that keeps places back. */
export const keepers = (): KeepsTarget[] =>
  listObjects()
    .map(keepsOf)
    .filter((k): k is KeepsTarget => k !== null);

/** Whether a business uses any of it anywhere: one look, so a sweep reads nothing more. */
export async function keepsInUse(db: Db, t: KeepsTarget): Promise<boolean> {
  for (const number of [t.keeps.each?.number, t.keeps.staff?.number]) {
    if (number && ((await largestOf(db, t.object, number)) ?? 0) > 0) return true;
  }
  return false;
}

/** What is kept back on one record, and why. */
export interface Kept {
  /** Its own places. */
  places: number;
  /** So many for each person giving it, and how many give it; null when places are a number. */
  each: number | null;
  people: number;
  /** The most it takes now: its own places, or those of who gives it when they are fewer. */
  limit: number;
  /** The places people have, a waitlist's included. */
  has: number;
  /** How many more have a place than it takes. */
  over: number;
  /** The places only staff can give out now. */
  staff: number;
  /** What the claim should hold: what is over the limit, and staff's. */
  hold: number;
  /** The young ones' own number and who they are under, where they have one. */
  young: { under: number; each: number } | null;
  /** The parts of one person giving it the people here use up, where the young count apart. */
  used: number;
}

/** A change this very write makes, that no read sees yet. */
export interface KeepsChange {
  /** The claimant's record entering (`in`) or leaving a place, with its values. */
  claimant?: { id: string; values: Values; in: boolean };
  /** A person beside the first one giving it, there after the write or not. */
  person?: { id: string; in: boolean };
}

const column = (object: ObjectDefinition, name: string | undefined): string | null => {
  const field = name ? object.fields.find((f) => f.name === name) : undefined;
  return field ? viewColumnOf(field) : null;
};

function valuesOf(object: ObjectDefinition, row: Values): Values {
  const values: Values = {};
  for (const field of object.fields) {
    const own = viewColumnOf(field);
    if (own && Object.hasOwn(row, own)) values[field.name] = row[own];
  }
  return values;
}

const set = (value: unknown) => value !== null && value !== undefined && value !== "";

/** Enough that a part worked out as 0.30000000000000004 is not taken for more than it is. */
const CLOSE = 1e-9;

interface Place {
  person: string | null;
  staffMade: boolean;
}

/** The places people have on some records, by record: who, and whether staff gave it. */
async function placesOn(
  db: Db,
  t: KeepsTarget,
  ids: readonly string[],
): Promise<Map<string, (Place & { id: string })[]>> {
  const { claimant, claims } = t;
  const on = column(claimant, claims.on);
  const state = column(claimant, claimant.states?.field);
  const person = column(claimant, claimant.agesOf?.person);
  const made = column(claimant, t.keeps.staff?.made);
  const unless = column(claimant, claims.unless?.field);
  const out = new Map<string, (Place & { id: string })[]>();
  if (!on || !state) return out;
  const columns = [...new Set(["id", on, person, made, unless].filter((c) => c !== null))];
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const rows = (await (db as Kysely<any>)
    .selectFrom(visibleSource(orgReader(db), claimant))
    .select(columns)
    .where(on, "in", jsonList(ids))
    .where(state, "in", [...claims.held, ...claims.confirmed])
    .execute()) as Values[];
  for (const row of rows) {
    if (unless && row[unless] === true) continue;
    const list = out.get(String(row[on])) ?? [];
    list.push({
      id: String(row.id),
      person: person && set(row[person]) ? String(row[person]) : null,
      staffMade: made !== null && set(row[made]),
    });
    out.set(String(row[on]), list);
  }
  return out;
}

/** Who gives some records beside the first on each, by record: the ids of `each.also`'s records. */
async function alsoOn(
  db: Db,
  t: KeepsTarget,
  ids: readonly string[],
): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  const also = t.keeps.each?.also;
  const object = also ? getObject(also.object) : undefined;
  const on = object ? column(object, also?.on) : null;
  const state = object ? column(object, object.states?.field) : null;
  if (!also || !object || !on || !state) return out;
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const rows = (await (db as Kysely<any>)
    .selectFrom(visibleSource(orgReader(db), object))
    .select(["id", on])
    .where(on, "in", jsonList(ids))
    .where(state, "in", [...also.in])
    .execute()) as Values[];
  for (const row of rows) {
    const list = out.get(String(row[on])) ?? new Set<string>();
    list.add(String(row.id));
    out.set(String(row[on]), list);
  }
  return out;
}

/**
 * What is kept back on some records of one object, by id, as `change` leaves the one it is about.
 * One that says nothing of it, or has no places of its own, is not in the answer.
 */
export async function keptOnAll(
  db: Db,
  t: KeepsTarget,
  records: readonly { id: string; values: Values }[],
  now: string,
  options: { change?: KeepsChange; cache?: ReadCache } = {},
): Promise<Map<string, Kept>> {
  const org = orgReader(db);
  const { each, staff } = t.keeps;
  const cache = options.cache ?? readCache();
  const { change } = options;
  const out = new Map<string, Kept>();
  const asked: {
    id: string;
    values: Values;
    places: number;
    each: number | null;
    staff: number;
    young: Kept["young"];
  }[] = [];
  for (const { id, values } of records) {
    const places = values[t.capacity.places];
    if (!set(places) || !Number.isFinite(Number(places))) continue;
    const reader = pathReader(org, t.object, values, cache);
    const number = async (from: { field?: string | undefined; setting?: string | undefined }) =>
      Math.max(0, (await windowNumber(reader, from, Math.max)) ?? 0);
    const perPerson = each ? await number(each.number) : 0;
    let kept = staff ? Math.trunc(await number(staff.number)) : 0;
    if (kept > 0 && staff) {
      const until = await boundMoment(org, reader, staff.until);
      if (until === null || Date.parse(now) >= until) kept = 0;
    }
    const under = perPerson > 0 && each?.young ? await number(each.young.under) : 0;
    const own = under > 0 && each?.young ? await number(each.young.number) : 0;
    if (perPerson <= 0 && kept <= 0) continue;
    asked.push({
      id,
      values,
      places: Number(places),
      each: perPerson > 0 ? perPerson : null,
      staff: kept,
      young: own > 0 ? { under, each: own } : null,
    });
  }
  if (!asked.length) return out;
  const ids = asked.map((a) => a.id);
  const [taken, also] = await Promise.all([
    placesOn(db, t, ids),
    asked.some((a) => a.each !== null)
      ? alsoOn(db, t, ids)
      : Promise.resolve(new Map<string, Set<string>>()),
  ]);
  for (const one of asked) {
    let has = taken.get(one.id) ?? [];
    if (change?.claimant) {
      const { id, values } = change.claimant;
      has = has.filter((p) => p.id !== id);
      if (change.claimant.in) {
        const person = values[t.claimant.agesOf?.person ?? ""];
        const made = staff ? values[staff.made] : null;
        has.push({ id, person: set(person) ? String(person) : null, staffMade: set(made) });
      }
    }
    const beside = new Set(also.get(one.id) ?? []);
    if (change?.person) {
      if (change.person.in) beside.add(change.person.id);
      else beside.delete(change.person.id);
    }
    const people = (each && set(one.values[each.first]) ? 1 : 0) + beside.size;
    let limit = one.places;
    let used = 0;
    if (one.each !== null) {
      let room = Math.floor(one.each * people);
      if (one.young) {
        used = await partsUsed(db, t, one, has, now);
        // What is left takes this many of the older ones, who take the least of it.
        room = has.length + Math.max(0, Math.floor((people - used) * one.each + CLOSE));
        if (used > people + CLOSE) room = Math.min(room, has.length - 1);
      }
      limit = Math.min(limit, Math.max(0, room));
    }
    const left = Math.max(0, one.staff - has.filter((p) => p.staffMade).length);
    out.set(one.id, {
      places: one.places,
      each: one.each,
      people,
      limit,
      has: has.length,
      over: Math.max(0, has.length - limit),
      staff: Math.min(left, Math.max(0, limit - has.length)),
      hold: Math.min(one.places, one.places - limit + left),
      young: one.young,
      used,
    });
  }
  return out;
}

/** The parts of one person giving it that those who have a place use up, the young theirs. */
async function partsUsed(
  db: Db,
  t: KeepsTarget,
  one: { id: string; each: number | null; young: Kept["young"] },
  has: readonly Place[],
  now: string,
): Promise<number> {
  const { young, each } = one;
  if (!young || !each) return 0;
  const [held, day] = await Promise.all([
    birthDatesOf(
      db,
      has.flatMap((p) => p.person ?? []),
    ),
    dayOf(db, t, one.id, now),
  ]);
  return has.reduce((sum, { person }) => {
    const birth = person ? held.get(person)?.birthDate : undefined;
    const isYoung = !birth || ageOn(birth, day) < young.under;
    return sum + 1 / (isYoung ? young.each : each);
  }, 0);
}

/** The day ages are asked on for a record: its claimant's own (`agesOf.on`). */
const dayOf = (db: Db, t: KeepsTarget, id: string, now: string): Promise<string> =>
  dayOfEntry({ ...orgReader(db), now }, t.claimant, { [t.claims.on]: id });

/** One record as the host reads it, or null when it is gone. */
async function recordOf(db: Db, t: KeepsTarget, id: string): Promise<Values | null> {
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const row = (await (db as Kysely<any>)
    .selectFrom(visibleSource(orgReader(db), t.object))
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst()) as Values | undefined;
  return row ? valuesOf(t.object, row) : null;
}

/** What is kept back on one record; null when nothing is said of it there. */
export async function keptOn(
  db: Db,
  t: KeepsTarget,
  id: string,
  now: string,
  options: { change?: KeepsChange; values?: Values } = {},
): Promise<Kept | null> {
  const values = options.values ?? (await recordOf(db, t, id));
  if (!values) return null;
  const kept = await keptOnAll(db, t, [{ id, values }], now, {
    ...(options.change ? { change: options.change } : {}),
  });
  return kept.get(id) ?? null;
}

/** The id of the claim that holds what is kept back on a record: one a record. */
const claimId = (object: string, record: string) => `${KEPT_FOR}:${object}:${record}`;

/**
 * The statements that make what is kept back on a record `hold`, or as much of it as fits beside
 * the places people have. The counter's row is locked first, so that two settling at once each see
 * what the other left. `told`: places it lets go are free from now, so whoever wants to hear of
 * one is told (a claim given back is what `waitlist-offers.ts` looks for).
 */
export function keepStatements(
  object: string,
  record: string,
  hold: number,
  now: string,
  options: { told?: boolean } = {},
): CompiledQuery[] {
  const id = claimId(object, record);
  const at = "CAST(? AS timestamptz)";
  return [
    CompiledQuery.raw(
      "UPDATE core_capacity SET updated_at = ? WHERE object_type = ? AND record_id = ?",
      [now, object, record],
    ),
    CompiledQuery.raw(
      `WITH c AS (
        SELECT k.places, k.held, k.taken, coalesce((SELECT l.quantity FROM core_capacity_claim l WHERE l.id = ? AND l.state = 'held'), 0) AS was
        FROM core_capacity k WHERE k.object_type = ? AND k.record_id = ? AND k.places IS NOT NULL
      ), n AS (
        SELECT was, greatest(0, least(CAST(? AS bigint), places - (held + taken - was))) AS want FROM c
      ), counted AS (
        UPDATE core_capacity SET held = held - n.was + n.want FROM n
        WHERE object_type = ? AND record_id = ? AND n.want <> n.was
      ), freed AS (
        INSERT INTO core_capacity_claim (id, object_type, record_id, quantity, state, for_type, for_id, created_at, updated_at, released_at)
        SELECT ?, ?, ?, n.was - n.want, 'released', '${KEPT_FOR}', 'let_go', ${at}, ${at}, ${at} FROM n WHERE n.want < n.was AND CAST(? AS boolean)
      )
      INSERT INTO core_capacity_claim (id, object_type, record_id, quantity, state, for_type, for_id, created_at, updated_at)
      SELECT ?, ?, ?, greatest(n.want, 1), CASE WHEN n.want > 0 THEN 'held' ELSE 'released' END, '${KEPT_FOR}', 'now', ${at}, ${at} FROM n WHERE n.want <> n.was
      ON CONFLICT (id) DO UPDATE SET quantity = excluded.quantity, state = excluded.state, updated_at = excluded.updated_at`,
      [
        id,
        object,
        record,
        Math.max(0, Math.trunc(hold)),
        object,
        record,
        newId("capacityClaim"),
        object,
        record,
        now,
        now,
        now,
        options.told === true,
        id,
        object,
        record,
        now,
        now,
      ],
    ),
  ];
}

/** What the claim on a record holds now, and whether one was ever made. */
export async function keptNow(
  db: Db,
  object: string,
  records: readonly string[],
): Promise<Map<string, number>> {
  const rows = await db
    .selectFrom("core_capacity_claim")
    .select(["record_id", "quantity"])
    .where("id", "in", jsonList(records.map((record) => claimId(object, record))))
    .where("state", "=", "held")
    .execute();
  return new Map(rows.map((row) => [row.record_id, Number(row.quantity)]));
}

/** Places held on a counter that are nobody's: what is kept back, in whoever reads the counter. */
export async function keptBack(db: Db, object: string, record: string): Promise<number> {
  if (!getObject(object)?.capacity?.keeps) return 0;
  return (await keptNow(db, object, [record])).get(record) ?? 0;
}

/**
 * Settles what is kept back as a claimant's move leaves it: before its claim is made (`in`), or
 * after its place is given back, before that place is handed on. Refused where the young ones'
 * number leaves no room for this one, though there is some for somebody older.
 */
export async function settleOnClaim(
  ctx: HandlerContext,
  claimant: ObjectDefinition,
  id: string,
  values: Values,
  entering: boolean,
): Promise<void> {
  const claims = claimant.claims;
  const on = claims ? values[claims.on] : null;
  const t = claims ? keepsOf(getObject(claims.object)) : null;
  if (!claims || !t || typeof on !== "string" || !on) return;
  // Before the places: one taken between the two reads is then in the places and not in the number,
  // so the guard below fails, and this is tried again with everybody's age counted.
  const read = entering ? await readCounter(ctx.db, t.object.name, on) : null;
  const kept = await keptOn(ctx.db, t, on, ctx.now, {
    change: { claimant: { id, values, in: entering } },
  });
  const was = await keptBack(ctx.db, t.object.name, on);
  if (!kept) {
    // Nothing is kept any more: what still is goes back to everyone.
    if (was) ctx.write(...keepStatements(t.object.name, on, 0, ctx.now));
    return;
  }
  if (entering && kept.young && kept.used > kept.people + CLOSE) {
    throw new ValidationError("No place is left for someone their age", {
      rule: "capacity",
      reason: "young",
      object: t.object.name,
      record: on,
      asked: 1,
      available: 0,
    });
  }
  if (ctx.simulation) {
    // The dry run judges the counter as it is: say what this would let go, or keep.
    const counter = await readCounter(ctx.db, t.object.name, on);
    const others = counter ? counter.held + counter.taken - was : 0;
    const will = Math.max(0, Math.min(kept.hold, kept.places - others));
    creditSimulatedClaim(ctx, t.object.name, on, was - will);
    return;
  }
  if (entering && kept.young) {
    // Whose ages they are was read before the lock: as many must still have a place as were read.
    ctx.write(
      CompiledQuery.raw(
        "UPDATE core_capacity SET updated_at = ? WHERE object_type = ? AND record_id = ?",
        [ctx.now, t.object.name, on],
      ),
      CompiledQuery.raw(
        "INSERT INTO core_write_guard (kind, object_type, record_id, expected) VALUES ('claimed', ?, ?, ?)",
        [t.object.name, on, read ? read.held + read.taken : 0],
      ),
    );
  }
  ctx.write(...keepStatements(t.object.name, on, kept.hold, ctx.now));
}

/** Settles the records of `keeps.each.also` a move of one of its records is about: a coach added. */
export async function settleOnPerson(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  after: Values,
): Promise<void> {
  for (const t of keepers()) {
    const also = t.keeps.each?.also;
    if (also?.object !== object.name) continue;
    const on = after[also.on];
    if (typeof on !== "string" || !on) continue;
    const state = String(after[object.states?.field ?? ""] ?? "");
    const kept = await keptOn(ctx.db, t, on, ctx.now, {
      change: { person: { id, in: also.in.includes(state) } },
    });
    if (kept) {
      ctx.write(
        ...keepStatements(t.object.name, on, kept.hold, ctx.now, { told: true }),
        ...(await handOnFree(ctx, t.claimant, on)),
      );
    }
  }
}

/** The fields of a record itself that say what is kept back on it. */
function readsOwn(t: KeepsTarget): Set<string> {
  const { each, staff } = t.keeps;
  const until = staff && (typeof staff.until === "string" ? staff.until : staff.until.at);
  const paths = [t.capacity.places, each?.first, each?.number.field, staff?.number.field, until];
  return new Set(paths.flatMap((path) => path?.split(".")[0] ?? []));
}

/**
 * The statements around a write of a record's own places: what is kept back let go before the
 * counter takes the new number (or lowering it would be refused for places nobody has), and settled
 * as the write leaves the record after it.
 */
export async function settleOnWrite(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  after: Values,
  changed: readonly string[] | "create",
): Promise<{ before: CompiledQuery[]; after: CompiledQuery[] }> {
  const t = keepsOf(object);
  const own = t && changed !== "create" ? readsOwn(t) : null;
  if (!t || (own && changed !== "create" && !changed.some((name) => own.has(name)))) {
    return { before: [], after: [] };
  }
  const [kept, was] = await Promise.all([
    keptOn(ctx.db, t, id, ctx.now, { values: after }),
    keptBack(ctx.db, object.name, id),
  ]);
  return {
    before: was ? keepStatements(object.name, id, 0, ctx.now) : [],
    after: kept
      ? [
          ...keepStatements(object.name, id, kept.hold, ctx.now, { told: true }),
          ...(changed === "create" ? [] : await handOnFree(ctx, t.claimant, id)),
        ]
      : [],
  };
}
