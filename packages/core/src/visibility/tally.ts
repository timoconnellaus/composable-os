// Counting towards something, and who is shown whose count (stage 184, ADRs 2440 and 2441): "14 of
// 30 classes", a challenge's board. A place in a challenge declares `tally`; what it counts are the
// records other extensions declare `counted` on, and the visits. Neither names the other: they are
// joined here.
//
// A count is worked out each time it is asked for and kept nowhere, so a class ticked late or
// unticked, a session put right or a visit taken away changes it at once, and nothing can disagree
// with it. It is told:
//   - to a customer, their own, for whatever they may read, whether or not they are in it yet;
//   - to a customer who is in it, the others' in it who said yes to boards (the circle's
//     `shows.boards`) while its board is on. A child is on no board and is shown none, two people
//     where either blocked the other are never shown to each other, and a Person's id is told to
//     nobody. Everything is read when it is asked for: whoever changes their mind is gone at once;
//   - to staff, everybody's in it.
//
// A workout a member keeps to themselves (`customer.private`, ADR 2030) counts for them. Others learn
// a number, staff also the day of the last one, and neither anything of the workout.
import type { CoreDatabase } from "@composable-os/db";
import type { CountedManifest, TallyManifest } from "@composable-os/sdk";
import { type Kysely, type RawBuilder, sql } from "kysely";
import { isMinor, personFacts } from "../agreements/due.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import { loadGeneralSettings } from "../settings.ts";
import { addLocalDays, localDateStart, parseLocalDate } from "../time/local.ts";
import { col, holdsPlan, idOf, mine, ownerOf, shortName, table } from "./circle.ts";
import { unknownObject } from "./customer.ts";
import { orgReader, type Reader, visibleSource } from "./index.ts";
import { apart, customerOf, grown, listing, pictureOf, saidYes } from "./may-show.ts";
import { everyLiveRow } from "./private.ts";

type Db = Kysely<CoreDatabase>;
type Values = Record<string, unknown>;

/** The most rows of a board one answer has, and the most of a person's last ones. */
export const BOARD_SHOWN = 100;
export const LAST_SHOWN = 10;

/** An object that puts people in something counted, with what they are in. */
interface Tallied {
  readonly object: ObjectDefinition;
  readonly spec: TallyManifest;
  readonly target: ObjectDefinition;
}

export function talliedOf(name: string): Tallied {
  const object = getObject(name);
  const spec = object?.tally;
  const to = object?.fields.find((f) => f.name === spec?.of)?.options?.to;
  const target = to ? getObject(to) : undefined;
  if (!object || !spec || !target) throw unknownObject(name);
  return { object, spec, target };
}

/** The objects of the installed extensions whose records are one `as`. */
const countedAs = (as: string) => listObjects().filter((o) => o.counted?.as === as);

/** The choices of `tally.by` this business can count now: what it has a pack for. */
export function waysOf({ object, spec }: Pick<Tallied, "object" | "spec">): string[] {
  const has = (field: string | undefined) =>
    field === undefined ||
    talliedOf(object.name).target.fields.some((candidate) => candidate.name === field);
  return Object.entries(spec.ways).flatMap(([choice, way]) => {
    if (!("counted" in way)) return [choice];
    return countedAs(way.counted).length && (!way.must || has(way.among)) ? [choice] : [];
  });
}

// --- One target ----------------------------------------------------------------------------------

/** What one target counts, from its record. */
interface Count {
  readonly id: string;
  readonly way: TallyManifest["ways"][string] | null;
  /** The records named by the way's `among`; null: it names none, so all. */
  readonly among: readonly string[] | null;
  readonly from: string;
  readonly until: string;
  /** The first moment that counts, and the first that no longer does. */
  readonly starts: string;
  readonly ends: string;
  readonly target: number | null;
  readonly board: boolean;
  readonly bands: boolean;
  /** For a best result: whether a lower one is better. Null: it is added up. */
  readonly lower: boolean | null;
}

/** A stored list of ids: JSON as text or as read, or one id. */
function idsIn(value: unknown): string[] {
  if (value === null || value === undefined || value === "") return [];
  if (typeof value === "string" && value.startsWith("[")) {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  }
  return Array.isArray(value) ? value.map(String) : [String(value)];
}

const numberIn = (value: unknown): number | null => {
  const read = value === null || value === undefined || value === "" ? Number.NaN : Number(value);
  return Number.isFinite(read) ? read : null;
};

/** Records of `object` by id, their values by field name, read as the host. */
async function valuesOf(db: Db, object: ObjectDefinition, ids: readonly string[]) {
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const rows = (await (db as Kysely<any>)
    .selectFrom(visibleSource(orgReader(db), object))
    .selectAll()
    .where("id", "in", [...new Set(ids)])
    .execute()) as Values[];
  return new Map(
    rows.map((row) => {
      const values: Values = {};
      for (const field of object.fields) {
        const column = viewColumnOf(field);
        if (column && Object.hasOwn(row, column)) values[field.name] = row[column];
      }
      return [String(row.id), values] as const;
    }),
  );
}

/** What each of these targets counts. One with no dates, or a choice nothing counts, counts nothing. */
async function countsOf(db: Db, t: Tallied, ids: readonly string[]): Promise<Count[]> {
  if (!ids.length) return [];
  const { spec } = t;
  const [found, { timezone }] = await Promise.all([
    valuesOf(db, t.target, ids),
    loadGeneralSettings(db),
  ]);
  return Promise.all(
    [...found].map(async ([id, values]): Promise<Count> => {
      const from = String(values[spec.from] ?? "");
      const until = String(values[spec.until] ?? "");
      const first = parseLocalDate(from);
      const last = parseLocalDate(until);
      const way = spec.ways[String(values[spec.by] ?? "")] ?? null;
      const named = way && "counted" in way && way.among ? idsIn(values[way.among]) : [];
      const bands = spec.board?.bands;
      // Nothing named where one must be: it counts nothing, never everything.
      const counts =
        first && last && way && !("counted" in way && way.must && !named.length) ? way : null;
      return {
        id,
        way: counts,
        among: named.length ? named : null,
        from,
        until,
        starts: first ? new Date(localDateStart(first, timezone)).toISOString() : "",
        ends: last ? new Date(localDateStart(addLocalDays(last, 1), timezone)).toISOString() : "",
        target: spec.target ? numberIn(values[spec.target]) : null,
        board: spec.board !== undefined && isTrue(values[spec.board.on]),
        bands: bands !== undefined && bands.in.includes(String(values[bands.field] ?? "")),
        lower: counts ? await lowerIsBetter(db, counts, named) : null,
      };
    }),
  );
}

const isTrue = (value: unknown) => value === true || value === 1 || value === "true";

/** Whether a way keeps the best result and a lower one is better; null: it adds up. */
async function lowerIsBetter(
  db: Db,
  way: NonNullable<Count["way"]>,
  named: readonly string[],
): Promise<boolean | null> {
  if (!("counted" in way)) return null;
  for (const object of countedAs(way.counted)) {
    const better = object.counted?.better;
    if (!better) continue;
    const [relation = "", field = ""] = better.split(".");
    // On the record itself each could say otherwise: the best is of one thing, so it is that thing's.
    const to = object.fields.find((f) => f.name === relation)?.options?.to;
    const on = to ? getObject(to) : undefined;
    if (!on || !named.length) return false;
    return [...(await valuesOf(db, on, named.slice(0, 1))).values()][0]?.[field] === "lower";
  }
  return null;
}

// --- What people did -----------------------------------------------------------------------------

/**
 * A path of an object's record aliased `r`, at most one relation away, as SQL. What it is one
 * relation away from is read from its live records: a class in the Trash is nobody's.
 */
function pathOf(object: ObjectDefinition, path: string): RawBuilder<unknown> {
  const [first = "", second] = path.split(".");
  const field = object.fields.find((f) => f.name === first);
  const column = field ? viewColumnOf(field) : null;
  if (!field || !column) throw new Error(`${object.name}.${first} has no column`);
  const own = sql.ref(`r.${column}`);
  if (second === undefined) return own;
  const to = field.options?.to ? getObject(field.options.to) : undefined;
  const end = to?.fields.find((f) => f.name === second);
  const there = end ? viewColumnOf(end) : null;
  if (!to || !there) return sql`NULL`;
  return sql`(SELECT ${sql.ref(`o.${there}`)} FROM ${sql.table(to.source)} o WHERE o.id = ${own})`;
}

const typeOf = (object: ObjectDefinition, path: string): string | undefined => {
  const [first = "", second] = path.split(".");
  const field = object.fields.find((f) => f.name === first);
  if (second === undefined) return field?.fieldType;
  const to = field?.options?.to ? getObject(field.options.to) : undefined;
  return to?.fields.find((f) => f.name === second)?.fieldType;
};

/** Whether what `at` holds is in the count's days: a date by the day, a moment by the zone's. */
function within(count: Count, at: RawBuilder<unknown>, type: string | undefined) {
  return type === "date"
    ? sql`${at} >= ${count.from} AND ${at} <= ${count.until}`
    : sql`CAST(${at} AS timestamptz) >= CAST(${count.starts} AS timestamptz) AND CAST(${at} AS timestamptz) < CAST(${count.ends} AS timestamptz)`;
}

/**
 * Everything that counts, one row each: `person`, `one` (what it is one of, so a class counts
 * once), `amount`, `at`, `title` and
 * whether somebody put it in (`added`), for the People `who` holds.
 */
function rowsOf(t: Tallied, count: Count, who: RawBuilder<unknown>): RawBuilder<unknown> | null {
  const { way } = count;
  if (!way) return null;
  const parts: RawBuilder<unknown>[] = [];
  if ("visits" in way) {
    parts.push(sql`SELECT v.person_id AS person, v.id AS one, CAST(1 AS numeric) AS amount,
        CAST(v.at AS text) AS at, CAST(NULL AS text) AS title, false AS added FROM core_visit v
      WHERE v.person_id IN (${who}) AND v.at >= CAST(${count.starts} AS timestamptz)
        AND v.at < CAST(${count.ends} AS timestamptz)`);
  } else if ("counted" in way) {
    for (const object of countedAs(way.counted)) parts.push(did(object, count, who));
  }
  // A correction to a best result is the result put right, not a number added to it.
  if (t.spec.added && count.lower === null) parts.push(added(t.spec.added, t, count, who));
  return parts.length ? sql.join(parts, sql` UNION ALL `) : null;
}

function did(object: ObjectDefinition, count: Count, who: RawBuilder<unknown>) {
  const spec = object.counted as CountedManifest;
  const person = pathOf(object, object.customer?.field as string);
  const at = pathOf(object, spec.at);
  const conditions = [
    sql`${person} IN (${who})`,
    within(count, at, typeOf(object, spec.at)),
    ...(spec.when
      ? [
          sql`${pathOf(object, spec.when.field)} IN (${sql.join(spec.when.in.map((v) => sql`${v}`))})`,
        ]
      : []),
    ...(count.among
      ? [
          spec.kind
            ? sql`${pathOf(object, spec.kind)} IN ${jsonList([...count.among])}`
            : sql`1 = 0`,
        ]
      : []),
  ];
  const one = spec.once ? sql`coalesce(${pathOf(object, spec.once)}, r.id)` : sql`r.id`;
  return sql`SELECT ${person} AS person, ${one} AS one,
      ${spec.amount ? sql`CAST(${pathOf(object, spec.amount)} AS numeric)` : sql`CAST(1 AS numeric)`} AS amount,
      CAST(${at} AS text) AS at,
      ${spec.title ? sql`CAST(${pathOf(object, spec.title)} AS text)` : sql`CAST(NULL AS text)`} AS title, false AS added
    FROM ${sql.raw(everyLiveRow(object, "r"))} WHERE ${sql.join(conditions, sql` AND `)}`;
}

function added(
  spec: NonNullable<TallyManifest["added"]>,
  t: Tallied,
  count: Count,
  who: RawBuilder<unknown>,
) {
  const object = getObject(`${t.object.extension}.${spec.object}`);
  if (!object) throw unknownObject(spec.object);
  const person = pathOf(object, object.customer?.field as string);
  const date = pathOf(object, spec.date);
  return sql`SELECT ${person} AS person, r.id AS one, CAST(${pathOf(object, spec.amount)} AS numeric) AS amount,
      CAST(${date} AS text) AS at, CAST(NULL AS text) AS title, true AS added
    FROM ${sql.table(object.source)} r
    WHERE ${person} IN (${who}) AND ${pathOf(object, spec.of)} = ${count.id}
      AND ${within(count, date, "date")}`;
}

interface Value {
  person: string;
  value: number;
  /** When the last one that counted was: a moment, or a date. */
  last: string | null;
}

/** How each of these People is doing. Whoever has nothing that counts is left out. */
async function valuesFor(
  db: Db,
  t: Tallied,
  count: Count,
  who: RawBuilder<unknown>,
): Promise<Map<string, Value>> {
  const rows = rowsOf(t, count, who);
  if (!rows) return new Map();
  // One class counts once, however many bookings of it there were.
  const whole =
    count.lower === null ? sql`sum(amount)` : count.lower ? sql`min(amount)` : sql`max(amount)`;
  const { rows: found } = await sql<{
    person: string;
    value: string | number;
    last: string | null;
  }>`
    SELECT person, ${whole} AS value, max(at) AS last
    FROM (SELECT DISTINCT ON (person, one) * FROM (${rows}) AS every ORDER BY person, one) AS once
    GROUP BY person`.execute(db);
  return new Map(
    found.map((row) => [
      row.person,
      {
        person: row.person,
        // Never less than none, whatever was taken off, and no more than two decimals.
        value: Math.max(0, Math.round(Number(row.value) * 100) / 100),
        last: row.last,
      },
    ]),
  );
}

// --- Who is in -----------------------------------------------------------------------------------

const isIn = ({ object, spec }: Tallied) =>
  sql`${col(object, spec.in.field)} IN (${sql.join(spec.in.in.map((v) => sql`${v}`))})`;

/** The People in one target. */
const inIt = (t: Tallied, id: string) =>
  sql`SELECT ${ownerOf(t.object)} FROM ${table(t.object)} WHERE ${col(t.object, t.spec.of)} = ${id} AND ${isIn(t)}`;

/** Of `ids`, the targets the caller may read. */
async function readable(reader: Reader, t: Tallied, ids: readonly string[]): Promise<string[]> {
  if (!ids.length) return [];
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const rows = (await (reader.db as Kysely<any>)
    .selectFrom(visibleSource(reader, t.target, "t"))
    .select("t.id")
    .where("t.id", "in", [...new Set(ids)])
    .execute()) as { id: string }[];
  return rows.map((row) => row.id);
}

// --- One's own -----------------------------------------------------------------------------------

export interface OwnTally {
  id: string;
  /** Whether they are in it. */
  in: boolean;
  /** They hold a live plan or pass: what a member pays, not what anybody else does. */
  member: boolean;
  /** How many people are. */
  people: number;
  value: number;
  /** Whether anything counted: with a best result, nought would be one. */
  has: boolean;
  /** The first moment that no longer counts. */
  ends: string | null;
  last: { title: string | null; at: string; amount: number; added: boolean }[];
}

/** How the caller is doing in each of these: also before they join, as what they did counts then. */
export async function ownTallies(
  reader: Reader,
  name: string,
  ids: readonly string[],
  last: number,
): Promise<OwnTally[]> {
  const t = talliedOf(name);
  const me = customerOf(reader);
  if (!me) return [];
  const [counts, member] = await Promise.all([
    readable(reader, t, ids).then((found) => countsOf(reader.db, t, found)),
    holdsPlan(reader.db, me),
  ]);
  return Promise.all(
    counts.map(async (count) => {
      const self = sql`${me}`;
      const rows = rowsOf(t, count, self);
      const [values, people, latest] = await Promise.all([
        valuesFor(reader.db, t, count, self),
        sql<{ n: string | number; me: boolean | null }>`
          SELECT count(*) AS n, bool_or(${mine(t.object, me)}) AS me FROM ${table(t.object)}
          WHERE ${col(t.object, t.spec.of)} = ${count.id} AND ${isIn(t)}`.execute(reader.db),
        rows && last > 0
          ? sql<{
              title: string | null;
              at: string;
              amount: string | number;
              added: boolean;
            }>`SELECT title, at, amount, added FROM (SELECT DISTINCT ON (one) * FROM (${rows}) AS every ORDER BY one) AS once
              ORDER BY at DESC LIMIT ${Math.min(last, LAST_SHOWN)}`.execute(reader.db)
          : null,
      ]);
      const value = values.get(me);
      return {
        id: count.id,
        in: people.rows[0]?.me === true,
        member,
        people: Number(people.rows[0]?.n ?? 0),
        value: value?.value ?? 0,
        has: value !== undefined,
        ends: count.ends || null,
        last: (latest?.rows ?? []).map((row) => ({ ...row, amount: Number(row.amount) })),
      };
    }),
  );
}

// --- The board -----------------------------------------------------------------------------------

export interface BoardRow {
  name: string;
  picture: string | null;
  you: boolean;
  /** Equal ones share a place; null in bands. */
  place: number | null;
  value: number | null;
  /** In bands: they have at least this many. */
  band: number | null;
}

export interface Board {
  rows: BoardRow[];
  /** How many are on it. */
  count: number;
  /** Whether the caller is one who may be shown on it. */
  you: boolean;
}

/**
 * The band a value is in: the target, half of it, or under that (0). With no target, the steps 1, 2,
 * 5, 10, 20, 50 and so on.
 */
export function bandOf(value: number, target: number | null): number {
  if (target !== null && target > 0) {
    if (value >= target) return target;
    const half = Math.ceil(target / 2);
    return value >= half ? half : 0;
  }
  let band = 0;
  for (let ten = 1; ten <= value; ten *= 10) {
    for (const step of [1, 2, 5]) if (value >= ten * step) band = ten * step;
  }
  return band;
}

/** Whoever is on one target's board to `me`: in it, no child, said yes, and neither blocked the other. */
function onBoard(
  t: Tallied,
  id: string,
  me: string,
  list: NonNullable<ReturnType<typeof listing>>,
) {
  return sql`p.id IN (${inIt(t, id)}) AND ${grown(sql`p`)} AND ${saidYes(list, sql`p.id`)}
    AND NOT ${apart(list.circle, me, sql`p.id`)}`;
}

/**
 * The board of one target: null for whoever is not in it, a child, one that has none, or where
 * nothing lets people choose to be shown.
 */
export async function readBoard(reader: Reader, name: string, id: string): Promise<Board | null> {
  const t = talliedOf(name);
  const me = customerOf(reader);
  const list = listing("boards");
  if (!me || !list || !(await readable(reader, t, [id])).length) return null;
  const count = (await countsOf(reader.db, t, [id]))[0];
  if (!count?.board || !(await takesPart(reader.db, t, id, me))) return null;
  const { rows: people } = await sql<{
    id: string;
    given_name: string | null;
    family_name: string | null;
    display_name: string | null;
    picture: string | null;
  }>`SELECT p.id, p.given_name, p.family_name, p.display_name, ${pictureOf(sql`p.id`)} AS picture
    FROM core_person p WHERE ${onBoard(t, id, me, list)}`.execute(reader.db);
  const values = await valuesFor(
    reader.db,
    t,
    count,
    sql`SELECT p.id FROM core_person p WHERE ${onBoard(t, id, me, list)}`,
  );
  const all = people.flatMap((row) => {
    const value = values.get(row.id)?.value;
    // Nobody is shown with nothing: the board is who has done some.
    if (value === undefined || (value === 0 && count.lower === null)) return [];
    const shown = shortName(row.given_name, row.family_name, row.display_name);
    return [{ name: shown, picture: row.picture, you: row.id === me, value }];
  });
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  let rows: BoardRow[];
  if (count.bands) {
    // In a band people are in the order of their names: their order would tell who has more. Where a
    // lower result is better there is no "20 or more", so nothing is said but who takes part.
    rows = all
      .map((row) => ({
        ...row,
        place: null,
        value: null,
        band: count.lower ? null : bandOf(row.value, count.target),
      }))
      .sort((a, b) => (b.band ?? 0) - (a.band ?? 0) || byName(a, b));
  } else {
    const way = count.lower ? 1 : -1;
    all.sort((a, b) => way * (a.value - b.value) || byName(a, b));
    rows = all.map((row) => ({
      ...row,
      place: all.findIndex((other) => other.value === row.value) + 1,
      band: null,
    }));
  }
  const first = rows.slice(0, BOARD_SHOWN);
  const own = rows.find((row) => row.you);
  return {
    rows: own && !first.includes(own) ? [...first, own] : first,
    count: rows.length,
    you: people.some((row) => row.id === me),
  };
}

/** Whether this Person is in it and is no child, so is shown others. */
async function takesPart(db: Db, t: Tallied, id: string, me: string): Promise<boolean> {
  if (isMinor(await personFacts(db, me))) return false;
  const { rows } =
    await sql`SELECT 1 FROM ${table(t.object)} WHERE ${mine(t.object, me)} AND ${col(t.object, t.spec.of)} = ${id} AND ${isIn(t)} LIMIT 1`.execute(
      db,
    );
  return rows.length > 0;
}

/** Whether the caller sees this Person on a board now, so may open their picture. */
export async function sharesBoard(reader: Reader, personId: string): Promise<boolean> {
  const me = customerOf(reader);
  const list = listing("boards");
  if (!me || !list) return false;
  for (const object of listObjects().filter((o) => o.tally?.board)) {
    const t = talliedOf(object.name);
    const on = t.spec.board?.on as string;
    const other = sql.table(t.object.source);
    const theirs = sql`SELECT ${col(t.object, t.spec.of)} FROM ${other} WHERE ${mine(t.object, personId)} AND ${isIn(t)}`;
    const { rows } = await sql<{ id: string }>`
      SELECT ${idOf(t.target)} AS id FROM ${table(t.target)}
      WHERE ${col(t.target, on)} AND ${idOf(t.target)} IN (${theirs})
        AND EXISTS (SELECT 1 FROM core_person p WHERE p.id = ${personId} AND ${grown(sql`p`)}
          AND ${saidYes(list, sql`p.id`)} AND NOT ${apart(list.circle, me, sql`p.id`)})`.execute(
      reader.db,
    );
    for (const id of await readable(
      reader,
      t,
      rows.map((row) => row.id),
    )) {
      if (await takesPart(reader.db, t, id, me)) return true;
    }
  }
  return false;
}

// --- Staff ---------------------------------------------------------------------------------------

export interface StaffTally {
  person: string;
  value: number;
  last: string | null;
  /** First name and last initial, for a shout-out: null for a child, and until they say yes to them. */
  shoutOut: string | null;
}

/** How everybody in one target is doing, for staff who read who is in it. */
export async function staffTallies(
  reader: Reader,
  name: string,
  id: string | null,
): Promise<{ people: StaffTally[]; ways: string[]; ends: string | null }> {
  const t = talliedOf(name);
  const ways = waysOf(t);
  if (reader.principal.kind !== "staff") throw unknownObject(name);
  const count = id ? (await countsOf(reader.db, t, await readable(reader, t, [id])))[0] : null;
  if (!id || !count) return { people: [], ways, ends: null };
  const list = listing("shoutOuts");
  // Those in it whose place the caller reads.
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const rows = (await (reader.db as Kysely<any>)
    .selectFrom(visibleSource(reader, t.object, "e"))
    .innerJoin("core_person as p", "p.id", ownColumn(t.object, "e"))
    .select(["p.id as person", "p.given_name", "p.family_name", "p.display_name"])
    .select(
      list
        ? sql<boolean>`${grown(sql`p`)} AND ${saidYes(list, sql`p.id`)}`.as("yes")
        : sql<boolean>`false`.as("yes"),
    )
    .where(sql<boolean>`p.id IN (${inIt(t, id)})`)
    .distinct()
    .execute()) as {
    person: string;
    given_name: string | null;
    family_name: string | null;
    display_name: string | null;
    yes: boolean;
  }[];
  const values = await valuesFor(reader.db, t, count, inIt(t, id));
  return {
    people: rows.map((row) => ({
      person: row.person,
      value: values.get(row.person)?.value ?? 0,
      last: values.get(row.person)?.last ?? null,
      shoutOut: row.yes ? shortName(row.given_name, row.family_name, row.display_name) : null,
    })),
    ways,
    ends: count.ends || null,
  };
}

function ownColumn(object: ObjectDefinition, alias: string): string {
  const field = object.fields.find((f) => f.name === object.customer?.field);
  const column = field ? viewColumnOf(field) : null;
  if (!column) throw new Error(`${object.name}: whose it is has no column`);
  return `${alias}.${column}`;
}
