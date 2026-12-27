// The `repeats` behaviour (stage 166, ADR 2260): what the host reads to book someone's place at one
// weekday and local time every week. The steps that write are operations/repeats.ts.
//
// - **Local time is the rule.** A class matches when it starts at the repeat's weekday and minute in
//   the class's own zone, so 5:30 pm is 5:30 pm on both sides of a clock change.
// - **When it is due** is when booking opens for that Person (the claimant's own create window, with
//   what their plan gives them, ADR 2130), less a few minutes' lead, so a repeat is in before anyone
//   can press Book. Someone whose plan opens earlier is booked earlier, as their own press would be.
// - **Each class once.** `through` is the start of the last class dealt with, and a class the Person
//   has any booking on, in any state, is theirs already: one they cancelled is never booked again.
// - **One location** (stage 168, ADR 2281). A repeat that is at a location is for the classes there,
//   and for its own weekly class wherever that goes: the same class at the same time at another
//   location is somebody else's.
import type { CoreDatabase } from "@composable-os/db";
import { CompiledQuery, type Kysely } from "kysely";
import { documentIn } from "../bring/gear.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition, RepeatsDefinition } from "../fields/types.ts";
import {
  boundMoment,
  pathReader,
  type ReadCache,
  readCache,
  staffOnlySet,
} from "../records/windows.ts";
import { isoWeekday, localDay, localParts, wallClockOf, wallClockToIso } from "../time/local.ts";
import { orgReader } from "../visibility/index.ts";

type Values = Record<string, unknown>;

/** Booked this long before booking opens. Longer than a few ticks of the minute cron. */
export const REPEAT_LEAD_MINUTES = 15;
/** A repeat with nothing due is read again within this long: a plan or a class may have changed. */
export const REPEAT_LOOK_MINUTES = 60;
/** The most coming classes of one kind read for a tick. */
const COMING_MAX = 500;
/** The most dates a repeat leaves out. */
export const REPEAT_SKIPS_MAX = 60;

/** An object's repeats, with the objects they are about. */
export interface RepeatTarget {
  object: ObjectDefinition;
  def: RepeatsDefinition;
  /** What is made each week (the booking) and what it takes a place on (the class). */
  makes: ObjectDefinition;
  claimed: ObjectDefinition;
  /** The relation from the one to the other (`class`). */
  on: string;
}

export function repeatsOf(object: ObjectDefinition | undefined): RepeatTarget | null {
  const def = object?.repeats;
  if (!object || !def || !object.extension) return null;
  const makes = getObject(`${object.extension}.${def.makes}`);
  const claimed = makes?.claims ? getObject(makes.claims.object) : undefined;
  if (!makes?.claims || !claimed) return null;
  return { object, def, makes, claimed, on: makes.claims.on };
}

export const repeatTargets = (): RepeatTarget[] =>
  listObjects()
    .map(repeatsOf)
    .filter((t) => t !== null);

const ident = (name: string) => `"${name.replaceAll('"', '""')}"`;

function columnOf(object: ObjectDefinition, name: string): string {
  const column = object.fields.find((f) => f.name === name)?.column;
  if (!column) throw new Error(`${object.name}.${name} has no column`);
  return ident(column);
}

function valuesFrom(object: ObjectDefinition, row: Values): Values {
  const out: Values = {};
  for (const field of object.fields) {
    if (field.column && Object.hasOwn(row, field.column)) out[field.name] = row[field.column];
  }
  return out;
}

export const textOf = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;
const isOn = (value: unknown) => value === true || value === 1 || value === "1" || value === "true";
const iso = (value: unknown): string | null => {
  const at = value instanceof Date ? value.getTime() : Date.parse(String(value ?? ""));
  return Number.isNaN(at) ? null : new Date(at).toISOString();
};

/** The local days a repeat leaves out, as its text field keeps them. */
export const skipsOf = (value: unknown): string[] =>
  typeof value === "string"
    ? value.split(/[\s,]+/).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    : [];

/** The location a record of `object` names itself; null where it names none. */
const placeOf = (object: ObjectDefinition, values: Values): string | null =>
  object.located && !object.located.via ? textOf(values[object.located.field]) : null;

/** One Person's repeat. */
export interface Repeat {
  id: string;
  values: Values;
  person: string;
  of: string;
  weekday: number;
  minute: number;
  series: string | null;
  /** Where it is, when its object is at a location; null: anywhere. */
  location: string | null;
  from: string | null;
  until: string | null;
  skips: ReadonlySet<string>;
  waits: boolean;
  through: string | null;
}

export function repeatFrom(t: RepeatTarget, id: string, values: Values): Repeat | null {
  const { def } = t;
  const person = textOf(values[def.person]);
  const of = textOf(values[def.of]);
  const weekday = Number(values[def.weekday] ?? Number.NaN);
  const minute = Number(values[def.minute] ?? Number.NaN);
  if (!person || !of || !Number.isInteger(weekday) || !Number.isInteger(minute)) return null;
  const day = (name: string | undefined) =>
    name ? (textOf(values[name])?.slice(0, 10) ?? null) : null;
  return {
    id,
    values,
    person,
    of,
    weekday,
    minute,
    series: textOf(values[def.series]),
    location: placeOf(t.object, values),
    from: day(def.from),
    until: day(def.until),
    skips: new Set(def.skips ? skipsOf(values[def.skips]) : []),
    waits: def.waits !== undefined && isOn(values[def.waits]),
    through: iso(values[def.through]),
  };
}

/** The live repeats the host is to look at now, in the order they were set. */
export async function repeatsToLookAt(
  db: Kysely<CoreDatabase>,
  t: RepeatTarget,
  now: string,
  limit: number,
): Promise<Repeat[]> {
  const { object, def } = t;
  const at = (name: string) => `CAST(r.${columnOf(object, name)} AS timestamptz)`;
  const { rows } = await db.executeQuery<Values>(
    CompiledQuery.raw(
      `SELECT r.* FROM ${ident(object.source)} r WHERE r.${columnOf(object, object.states?.field as string)} = ? ` +
        `AND (r.${columnOf(object, def.nextAt)} IS NULL OR ${at(def.nextAt)} <= CAST(? AS timestamptz)) ` +
        `ORDER BY ${at(def.setAt)} NULLS LAST, r.created_at, r.id LIMIT ?`,
      [def.state, now, limit],
    ),
  );
  return rows
    .map((row) => repeatFrom(t, String(row.id), valuesFrom(object, row)))
    .filter((r) => r !== null);
}

/** A coming class, with when it is where it is. */
export interface Coming {
  id: string;
  values: Values;
  startsAt: string;
  /** Its local day (YYYY-MM-DD), ISO weekday and minutes after midnight. */
  date: string;
  weekday: number;
  minute: number;
  zone: string;
  series: string | null;
  location: string | null;
  /** Its time or state was changed by hand: its series no longer writes it. */
  changed: boolean;
}

/** The coming classes of one kind (`of`), first first: closed ones too, which are weeks to skip. */
export async function comingOf(
  db: Kysely<CoreDatabase>,
  t: RepeatTarget,
  of: string,
  now: string,
): Promise<Coming[]> {
  const { claimed, def } = t;
  const starts = `CAST(c.${columnOf(claimed, def.on.starts)} AS timestamptz)`;
  const { rows } = await db.executeQuery<Values>(
    CompiledQuery.raw(
      `SELECT c.* FROM ${ident(claimed.source)} c WHERE c.${columnOf(claimed, def.on.of)} = ? AND ${starts} > CAST(? AS timestamptz) ORDER BY ${starts}, c.id LIMIT ${COMING_MAX}`,
      [of, now],
    ),
  );
  const changed = listObjects().find((o) => o.recurring?.generates === claimed.name)?.recurring
    ?.into.changed;
  const out: Coming[] = [];
  let zone: string | null = null;
  for (const row of rows) {
    const values = valuesFrom(claimed, row);
    const startsAt = iso(values[def.on.starts]);
    if (!startsAt) continue;
    zone = textOf(values[def.on.zone]) ?? zone ?? (await organisationZone(db));
    const local = localParts(startsAt, zone);
    out.push({
      id: String(row.id),
      values,
      startsAt,
      date: local.date,
      weekday: isoWeekday(local.date),
      minute: local.hour * 60 + local.minute,
      zone,
      series: textOf(values[def.on.series]),
      location: placeOf(claimed, values),
      changed: changed !== undefined && isOn(values[changed]),
    });
  }
  return out;
}

async function organisationZone(db: Kysely<CoreDatabase>): Promise<string> {
  const { loadGeneralSettings } = await import("../settings.ts");
  return (await loadGeneralSettings(db)).timezone;
}

const sameSlot = (r: Pick<Repeat, "weekday" | "minute">, c: Pick<Coming, "weekday" | "minute">) =>
  c.weekday === r.weekday && c.minute === r.minute;

/** Whether a class is one a repeat may be for: at its location, or its own weekly class's. */
const isHere = (r: Pick<Repeat, "location" | "series">, c: Pick<Coming, "location" | "series">) =>
  r.location === null ||
  c.location === null ||
  c.location === r.location ||
  (c.series !== null && c.series === r.series);

/**
 * The classes a repeat is for: one a day at its weekday and time, where it is. With two at that
 * moment (two rooms), the one of the weekly class it was set on, else the first.
 */
export function matchesOf(repeat: Repeat, coming: readonly Coming[]): Coming[] {
  const byDate = new Map<string, Coming>();
  for (const c of coming) {
    if (!sameSlot(repeat, c) || !isHere(repeat, c)) continue;
    const had = byDate.get(c.date);
    if (!had || (c.series !== null && c.series === repeat.series && had.series !== repeat.series)) {
      byDate.set(c.date, c);
    }
  }
  return [...byDate.values()];
}

/** Whether a repeat wants the class on this local day: inside its dates and not skipped. */
export const wantsDay = (repeat: Repeat, date: string): boolean =>
  (repeat.from === null || date >= repeat.from) &&
  (repeat.until === null || date <= repeat.until) &&
  !repeat.skips.has(date);

/** The classes among `ids` the Person has a booking on, in any state. */
export async function alreadyOn(
  db: Kysely<CoreDatabase>,
  t: RepeatTarget,
  person: string,
  ids: readonly string[],
): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const on = columnOf(t.makes, t.on);
  const { rows } = await db.executeQuery<{ on_id: string }>(
    CompiledQuery.raw(
      `SELECT DISTINCT b.${on} AS on_id FROM ${ident(t.makes.source)} b WHERE b.${columnOf(t.makes, t.def.person)} = ? AND b.${on} IN (${ids.map(() => "?").join(", ")})`,
      [person, ...ids],
    ),
  );
  return new Set(rows.map((r) => r.on_id));
}

/** The ids of the Person's records on one class, the newest first. */
export async function madeOn(
  db: Kysely<CoreDatabase>,
  t: RepeatTarget,
  person: string,
  on: string,
): Promise<string[]> {
  const { rows } = await db.executeQuery<{ id: string }>(
    CompiledQuery.raw(
      `SELECT b.id FROM ${ident(t.makes.source)} b WHERE b.${columnOf(t.makes, t.def.person)} = ? AND b.${columnOf(t.makes, t.on)} = ? ORDER BY b.id DESC`,
      [person, on],
    ),
  );
  return rows.map((row) => row.id);
}

/** Whether a repeat has made one already, in any state it is in now. */
export async function hasMade(
  db: Kysely<CoreDatabase>,
  t: RepeatTarget,
  repeatId: string,
): Promise<boolean> {
  const { rows } = await db.executeQuery(
    CompiledQuery.raw(
      `SELECT 1 FROM ${ident(t.makes.source)} b WHERE b.${columnOf(t.makes, t.def.link)} = ? LIMIT 1`,
      [repeatId],
    ),
  );
  return rows.length > 0;
}

/** The record a repeat makes on a class: what the host writes, and what its window is judged by. */
export function madeValues(t: RepeatTarget, repeat: Repeat, on: string, state?: string): Values {
  const { def, makes } = t;
  const madeBy = def.madeBy ? textOf(repeat.values[def.madeBy]) : null;
  const madeByField = makes.customer?.guardians?.madeBy;
  // What they said they need when they set it, kept for each week (ADR 2390).
  const gear = def.gear ? documentIn(repeat.values[def.gear]) : null;
  return {
    [t.on]: on,
    [def.person]: repeat.person,
    [def.link]: repeat.id,
    [makes.states?.field as string]: state ?? makes.states?.initial,
    ...(madeBy && madeByField ? { [madeByField]: madeBy } : {}),
    ...Object.fromEntries(
      (def.copies ?? [])
        .filter((name) => (repeat.values[name] ?? null) !== null)
        .map((name) => [name, repeat.values[name]]),
    ),
    ...(gear && makes.bringOf ? { [makes.bringOf.choices]: gear } : {}),
  };
}

/** The host's own reader, judging what someone holds as at `now`. */
const readerAt = (db: Kysely<CoreDatabase>, now: string) => ({ ...orgReader(db), now });

/** When booking opens and closes for the Person on one class; null where it cannot be told. */
export async function bookingTimes(
  db: Kysely<CoreDatabase>,
  t: RepeatTarget,
  values: Values,
  now: string,
  cache: ReadCache,
): Promise<{ opens: number | null; closes: number | null }> {
  const window = t.makes.states?.create?.window;
  const reader = pathReader(readerAt(db, now), t.makes, values, cache);
  return {
    opens: window?.from ? await boundMoment({ db }, reader, window.from, "from") : 0,
    closes: window?.until
      ? await boundMoment({ db }, reader, window.until, "until")
      : Number.POSITIVE_INFINITY,
  };
}

/** The time a weekly class seems to have moved to, and where it is. */
export interface Suggested {
  weekday: number;
  minute: number;
  location: string | null;
}

/** What is to be done about one repeat now. */
export interface RepeatPlan {
  /**
   * Classes to deal with, in order: one to book, or (`movedFrom`) one staff moved to another time
   * this week, which is told and never followed. `movedFrom` is how far telling it deals with: never
   * past the time it was made for, so the next regular one is still booked.
   */
  steps: { on: Coming; movedFrom?: string }[];
  /** Its weekly class has no class at this time any more; the time it may have moved to. */
  gone: { suggests: Suggested | null } | null;
  /** When to look again. */
  nextAt: string;
}

/** Whether a weekly class (series) still makes classes. */
async function seriesLives(
  db: Kysely<CoreDatabase>,
  t: RepeatTarget,
  id: string,
): Promise<boolean> {
  const to = t.object.fields.find((f) => f.name === t.def.series)?.options?.to;
  const series = to ? getObject(to) : undefined;
  if (!series) return false;
  const { rows } = await db.executeQuery<Values>(
    CompiledQuery.raw(`SELECT s.* FROM ${ident(series.source)} s WHERE s.id = ?`, [id]),
  );
  if (!rows[0]) return false;
  const ended = series.recurring?.ended;
  return !ended?.in.includes(String(valuesFrom(series, rows[0])[ended.field] ?? ""));
}

/** The days classes were made for, before anyone moved them (core_recurrence_occurrence). */
async function madeFor(
  db: Kysely<CoreDatabase>,
  t: RepeatTarget,
  ids: readonly string[],
): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const { rows } = await db.executeQuery<{ record_id: string; day: string }>(
    CompiledQuery.raw(
      `SELECT record_id, CAST(local_date AS text) AS day FROM core_recurrence_occurrence WHERE object_type = ? AND record_id IN (${ids.map(() => "?").join(", ")})`,
      [t.claimed.name, ...ids],
    ),
  );
  return new Map(rows.map((r) => [r.record_id, r.day.slice(0, 10)]));
}

/**
 * The time a repeat whose own time has gone may follow: its weekly class's, on the same weekday if
 * it still has that day, else the nearest one on the same weekday; null when there is no telling.
 */
function suggestionFor(repeat: Repeat, coming: readonly Coming[]): Suggested | null {
  const near = (list: readonly Coming[]) =>
    [...list].sort(
      (a, b) =>
        Math.abs(a.minute - repeat.minute) - Math.abs(b.minute - repeat.minute) ||
        a.startsAt.localeCompare(b.startsAt),
    )[0];
  const own = coming.filter((c) => c.series === repeat.series && !c.changed);
  const pick =
    near(own.filter((c) => c.weekday === repeat.weekday)) ??
    // The weekly class moved to one other day: that is where it went. Several: no telling.
    (new Set(own.map((c) => c.weekday)).size === 1 ? near(own) : undefined) ??
    near(coming.filter((c) => c.weekday === repeat.weekday && !c.changed));
  return pick ? { weekday: pick.weekday, minute: pick.minute, location: pick.location } : null;
}

/** Works out what one repeat needs now. Reads only. */
export async function planRepeat(
  db: Kysely<CoreDatabase>,
  t: RepeatTarget,
  repeat: Repeat,
  all: readonly Coming[],
  now: string,
  cache: ReadCache = readCache(),
): Promise<RepeatPlan> {
  const coming = all.filter((c) => isHere(repeat, c));
  const at = Date.parse(now);
  const lead = REPEAT_LEAD_MINUTES * 60_000;
  let next = at + REPEAT_LOOK_MINUTES * 60_000;
  const plan: RepeatPlan = { steps: [], gone: null, nextAt: "" };
  const bookingOf = (c: Coming) => ({ ...madeValues(t, repeat, c.id), [t.def.link]: null });
  const isClosed = (c: Coming) =>
    staffOnlySet(
      pathReader(readerAt(db, now), t.makes, bookingOf(c), cache),
      t.makes.states?.create?.closed,
    );
  const later = (c: Coming) => repeat.through === null || c.startsAt > repeat.through;
  const matches = matchesOf(repeat, coming);
  const wanted = matches.filter((c) => later(c) && wantsDay(repeat, c.date));
  // This week's class moved by hand, whose own day and time a repeat wanted: told of, once.
  const strayed = coming.filter(
    (c) => c.changed && c.series !== null && c.series === repeat.series && !sameSlot(repeat, c),
  );
  const days = await madeFor(
    db,
    t,
    strayed.map((c) => c.id),
  );
  // Its place in the order: the time it was made for, or its own when that is sooner.
  const moved = new Map<string, { on: Coming; movedFrom: string }>();
  for (const c of strayed) {
    const day = days.get(c.id);
    if (!day || isoWeekday(day) !== repeat.weekday || !wantsDay(repeat, day)) continue;
    const was = wallClockToIso(wallClockOf(day, repeat.minute), c.zone);
    const movedFrom = was < c.startsAt ? was : c.startsAt;
    if (repeat.through === null || movedFrom > repeat.through) {
      moved.set(c.id, { on: c, movedFrom });
    }
  }
  const theirs = await alreadyOn(db, t, repeat.person, [
    ...wanted.map((c) => c.id),
    ...moved.keys(),
  ]);
  const inOrder = [
    ...wanted.map((on) => ({ on, at: on.startsAt })),
    ...[...moved.values()].map(({ on, movedFrom }) => ({ on, at: movedFrom })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  // Moved later and not open yet: told when it opens, or before a regular one after it is booked.
  let toTell: RepeatPlan["steps"] = [];
  for (const { on: c } of inOrder) {
    if (theirs.has(c.id)) continue;
    const values = bookingOf(c);
    // A class called off, or a holiday: a week skipped, with nothing to say.
    if (await isClosed(c)) continue;
    const { opens, closes } = await bookingTimes(db, t, values, now, cache);
    // When it opens cannot be told (a class type in the Trash): looked at again within the hour.
    if (opens === null || closes === null || closes <= at) continue;
    const stray = moved.get(c.id);
    if (opens - lead > at) {
      if (stray) toTell.push(stray);
      next = Math.min(next, opens - lead);
      // Times are in order, but a clock-time opening can put a later class first: read them all.
      continue;
    }
    plan.steps.push(...toTell, stray ?? { on: c });
    toTell = [];
  }
  const zone = coming[0]?.zone ?? (await organisationZone(db));
  const ended = repeat.until !== null && repeat.until < localDay(now, zone).date;
  let running = false;
  for (const c of matches) {
    if (running || ended) break;
    running = !(await isClosed(c));
  }
  if (!running && !ended && repeat.series !== null) {
    const lives = await seriesLives(db, t, repeat.series);
    if (!lives || coming.some((c) => !c.changed)) {
      plan.gone = { suggests: suggestionFor(repeat, coming) };
    }
  }
  plan.nextAt = new Date(next).toISOString();
  return plan;
}

/**
 * Whether a repeat being made follows one that asks: the host stopped booking theirs because its
 * class moved, and this is the time, and the location, it suggested.
 */
export async function followsAsked(
  db: Kysely<CoreDatabase>,
  t: RepeatTarget,
  repeat: Repeat,
): Promise<boolean> {
  const { object, def } = t;
  const here = object.located && !object.located.via && repeat.location && object.located.field;
  const { rows } = await db.executeQuery(
    CompiledQuery.raw(
      `SELECT 1 FROM ${ident(object.source)} r WHERE r.${columnOf(object, object.states?.field as string)} = ? ` +
        `AND r.${columnOf(object, def.person)} = ? AND r.${columnOf(object, def.of)} = ? ` +
        `AND r.${columnOf(object, def.suggests.weekday)} = ? AND r.${columnOf(object, def.suggests.minute)} = ? ` +
        `${here ? `AND r.${columnOf(object, here)} = ? ` : ""}LIMIT 1`,
      [
        def.asks,
        repeat.person,
        repeat.of,
        repeat.weekday,
        repeat.minute,
        ...(here ? [repeat.location] : []),
      ],
    ),
  );
  return rows.length > 0;
}

/** Notes when the host looks at a repeat again: its own bookkeeping, not a change anyone made. */
export function lookAgainStatement(t: RepeatTarget, id: string, nextAt: string): CompiledQuery {
  const table = objectTableOf(t.object.name) as string;
  return CompiledQuery.raw(
    `UPDATE ${table} SET ${columnOf(t.object, t.def.nextAt)} = ? WHERE id = ?`,
    [nextAt, id],
  );
}

/** How many places of a class repeats hold now, for the setting that keeps the rest for others. */
export async function repeatsOn(
  db: Kysely<CoreDatabase>,
  t: RepeatTarget,
  on: string,
): Promise<number> {
  const claims = t.makes.claims;
  const states = [...(claims?.held ?? []), ...(claims?.confirmed ?? [])];
  const { rows } = await db.executeQuery<{ n: number | string }>(
    CompiledQuery.raw(
      `SELECT count(*) AS n FROM ${ident(t.makes.source)} b WHERE b.${columnOf(t.makes, t.on)} = ? AND b.${columnOf(t.makes, t.def.link)} IS NOT NULL AND b.${columnOf(t.makes, t.makes.states?.field as string)} IN (${states.map(() => "?").join(", ")})`,
      [on, ...states],
    ),
  );
  return Number(rows[0]?.n ?? 0);
}
