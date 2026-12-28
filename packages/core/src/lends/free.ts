// What is free to lend (stage 185, ADR 2453): the units of a hire that nobody has, or will have,
// for a time. Read here to offer and to pick one; the claims `occupies` keeps decide any race, in
// the database (migrations 1095 and 2380).
import { LENT_UNTIL_GIVEN_UP, type LentEach } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition, OccupiesDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import {
  addLocalDays,
  instantSeconds,
  localParts,
  wallClockToInstant,
  wallClockToIso,
} from "../time/local.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";

// biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema; names come from the registry.
type AnyDb = Kysely<any>;
export type Values = Record<string, unknown>;

/** One late is taken as not coming back for whatever starts within this long. */
const LATE_BLOCKS_MS = 24 * 60 * 60_000;

/** An object that lends, with the declarations it always has. */
export interface Lender {
  object: ObjectDefinition;
  lends: NonNullable<ObjectDefinition["lends"]>;
  occupies: OccupiesDefinition;
  /** What is lent (Lockers), and one of them (Locker 12). */
  hire: ObjectDefinition;
  unit: ObjectDefinition;
}

export function lenderOf(object: ObjectDefinition | undefined): Lender | null {
  const { lends, occupies } = object ?? {};
  const to = object?.fields.find((f) => f.name === lends?.of)?.options?.to;
  const hire = to ? getObject(to) : undefined;
  const unit = getObject(occupies?.thingObject ?? "");
  return object && lends && occupies && hire && unit
    ? { object, lends, occupies, hire, unit }
    : null;
}

export const lenders = (): Lender[] => listObjects().flatMap((o) => lenderOf(o) ?? []);

/** The object whose records lend a record of `hire`. */
export const lenderFor = (hire: string | undefined): Lender | null =>
  lenders().find((l) => l.hire.name === hire) ?? null;

export const columnOn = (object: ObjectDefinition, name: string | undefined): string | null => {
  const field = object.fields.find((f) => f.name === name);
  return field ? viewColumnOf(field) : null;
};

/** One unit that can be lent. */
export interface FreeUnit {
  id: string;
  title: string;
  location: string | null;
  /** How many of it are free: 1 for a numbered one. */
  left: number;
  /** One of a pile, not a numbered thing. */
  pooled: boolean;
}

export interface FreeQuery {
  hire: string;
  /** When it would be out, as instants. */
  from: string;
  to: string;
  /** A record's location: a unit somewhere else is not offered. */
  location?: string | null | undefined;
  /** Loans that are not in the way: the ones a booking being changed has already. */
  not?: ReadonlySet<string> | undefined;
  /** One unit only. */
  unit?: string | undefined;
}

/**
 * What this call has given out and taken back so far. Its batch has not committed, so the claims in
 * the database don't show it, and the next one picked would be the same one. Keyed by the call's
 * `write`, as occupies/index.ts keeps what a run of a series has planned.
 */
interface Given {
  /** Loans that no longer hold what their claim says. */
  left: Set<string>;
  held: { unit: string; from: string; to: string }[];
}
const batches = new WeakMap<object, Given>();
type InBatch = Pick<HandlerContext, "write">;
function givenIn(ctx: InBatch): Given {
  let given = batches.get(ctx.write);
  if (!given) {
    given = { left: new Set(), held: [] };
    batches.set(ctx.write, given);
  }
  return given;
}

/** A loan let go, or about to be given a new time, by this call. */
export function noteLeft(ctx: InBatch, loan: string): void {
  givenIn(ctx).left.add(loan);
}

/** One given out by this call. */
export function noteGiven(ctx: InBatch, unit: string, from: string, to: string): void {
  givenIn(ctx).held.push({ unit, from, to });
}

/** The most people at once between `from` and `to`, among what overlaps it. */
function peak(times: readonly { starts: number; ends: number; people: number }[], from: number) {
  let most = 0;
  for (const at of [from, ...times.map((t) => Math.max(t.starts, from))]) {
    let n = 0;
    for (const t of times) if (t.starts <= at && t.ends > at) n += t.people;
    most = Math.max(most, n);
  }
  return most;
}

/**
 * The units of a hire with one free for the whole of a time, in the order of their names: after
 * what this call itself has given out and let go.
 */
export async function freeUnits(
  ctx: Pick<HandlerContext, "db" | "now" | "write">,
  { object, lends, occupies, unit }: Lender,
  query: FreeQuery,
): Promise<FreeUnit[]> {
  const db = ctx.db as AnyDb;
  const reader = orgReader(ctx.db);
  const col = (name: string | undefined) => columnOn(unit, name);
  const [of, state] = [col(lends.unit.of), col(unit.states?.field)];
  if (!of || !state) return [];
  const optional = {
    title: col(unit.titleField),
    location: col(lends.unit.location),
    most: col(occupies.people?.most),
    shared: col(occupies.people?.shared),
  };
  const units = (await db
    .selectFrom(visibleSource(reader, unit))
    .select(["id", ...Object.entries(optional).flatMap(([as, c]) => (c ? [`${c} as ${as}`] : []))])
    .where(of, "=", query.hire)
    .where(state, "in", [...lends.unit.live])
    .$if(query.unit !== undefined, (q) => q.where("id", "=", query.unit as string))
    .limit(1_000)
    .execute()) as Record<string, unknown>[];
  // A thing with no location is wherever it is needed.
  const here = units.filter((u) => !query.location || !u.location || u.location === query.location);
  const [from, to] = [instantSeconds(query.from), instantSeconds(query.to)];
  if (!here.length || from === null || to === null || to <= from) return [];
  const ids = here.map((u) => String(u.id));
  const given = givenIn(ctx);
  const gone = (loan: string) => given.left.has(loan) || query.not?.has(loan) === true;
  const claims = async (table: "core_thing_time" | "core_thing_share") =>
    (
      (await db
        .selectFrom(table)
        .selectAll()
        .where("thing_object", "=", unit.name)
        .where("thing_record", "in", ids)
        .where("starts", "<", to)
        .where("ends", ">", from)
        .execute()) as Record<string, unknown>[]
    ).filter((c) => !(c.object_type === object.name && gone(String(c.record_id))));
  const [whole, shares] = await Promise.all([
    claims("core_thing_time"),
    claims("core_thing_share"),
  ]);
  // Late, so its time is over and it claims nothing now, but it is not on the shelf either.
  const late = new Map<string, number>();
  const at = {
    unit: columnOn(object, occupies.thing),
    state: columnOn(object, object.states?.field),
    ends: columnOn(object, occupies.ends),
  };
  if (Date.parse(query.from) < Date.parse(ctx.now) + LATE_BLOCKS_MS && at.unit && at.state) {
    const rows = (await db
      .selectFrom(visibleSource(reader, object))
      .select(["id", `${at.unit} as unit`])
      .where(at.unit, "in", ids)
      .where(at.state, "in", [lends.states.out, lends.states.late])
      .where(at.ends as string, "<=", query.from)
      .execute()) as { id: string; unit: string }[];
    for (const row of rows) {
      if (!gone(row.id)) late.set(row.unit, (late.get(row.unit) ?? 0) + 1);
    }
  }
  const held = given.held.flatMap(({ unit: id, ...h }) => {
    const [starts, ends] = [instantSeconds(h.from), instantSeconds(h.to)];
    return starts !== null && ends !== null && starts < to && ends > from
      ? [{ id, starts, ends, people: 1 }]
      : [];
  });
  return here
    .map((u) => {
      const id = String(u.id);
      const pooled = u.shared === true;
      const taken = whole.some((c) => c.thing_record === id);
      const mine = shares
        .filter((c) => c.thing_record === id)
        .map((c) => ({ starts: Number(c.starts), ends: Number(c.ends), people: Number(c.people) }))
        .concat(held.filter((h) => h.id === id));
      const places = pooled ? Math.max(1, Math.trunc(Number(u.most ?? 1))) : 1;
      return {
        id,
        title: String(u.title ?? unit.label),
        location: typeof u.location === "string" ? u.location : null,
        left: taken ? 0 : Math.max(0, places - peak(mine, from) - (late.get(id) ?? 0)),
        pooled,
      };
    })
    .filter((u) => u.left > 0)
    .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
}

// --- How long, and for how much ------------------------------------------------------------------

const amount = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
};

/** When something lent once at `starts` is due back. `until`: when what it is for ends. */
export function dueBack(
  { lends }: Lender,
  hire: Values,
  starts: string,
  zone: string,
  until: string | null = null,
): string {
  const n = Math.max(1, Math.trunc(Number(hire[lends.terms.length] ?? 1) || 1));
  const unit = hire[lends.terms.lengthUnit];
  const at = localParts(starts, zone);
  const later = (days: number) => wallClockToIso({ ...at, ...addLocalDays(at, days) }, zone);
  let due: string;
  if (unit === "hours") due = new Date(Date.parse(starts) + n * 3_600_000).toISOString();
  else if (unit === "days") due = later(n);
  else if (unit === "weeks") due = later(n * 7);
  else {
    // A visit: until what it is for ends, else the end of the day.
    if (until && until > starts) return until;
    const day = wallClockToInstant({ ...at, hour: 23, minute: 59, second: 0 }, zone);
    due = new Date(Math.max(day, Date.parse(starts) + 60_000)).toISOString();
  }
  return until && until > due ? until : due;
}

/** When the week or month being paid at `after` ends, counted from the day it was taken. */
export function paidUntil(starts: string, each: LentEach, after: string, zone: string): string {
  const at = localParts(starts, zone);
  for (let n = 1; ; n += 1) {
    let date = addLocalDays(at, n * 7);
    if (each === "month") {
      const first = addLocalDays({ year: at.year, month: at.month + n, day: 1 }, 0);
      const last = addLocalDays({ year: first.year, month: first.month + 1, day: 1 }, -1).day;
      date = { ...first, day: Math.min(at.day, last) };
    }
    const end = wallClockToIso({ ...at, ...date }, zone);
    if (end > after) return end;
  }
}

/** What it costs one way, before a plan makes it less; null when it is not lent that way. */
export function fullPrice({ lends }: Lender, hire: Values, each: LentEach): number | null {
  const { terms } = lends;
  const once = amount(hire[terms.price]);
  const week = amount(hire[terms.weekPrice]);
  const month = amount(hire[terms.monthPrice]);
  if (each === "week") return week;
  if (each === "month") return month;
  return once ?? (week === null && month === null ? 0 : null);
}

/** The price for whoever holds one of its plans, one way; null when they have none. */
export function memberPrice({ lends }: Lender, hire: Values, each: LentEach): number | null {
  const price = amount(hire[lends.terms.memberPrice ?? ""]);
  if (price === null) return null;
  // The member price is for once. Free is free however long.
  return each === "once" || price === 0 ? price : null;
}

export const endless = (ends: unknown): boolean => ends === LENT_UNTIL_GIVEN_UP;
