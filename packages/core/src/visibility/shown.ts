// People shown to other people (stage 156, ADR 2160): the picture beside a post or a comment, and
// who is going to a class. A person is only ever shown by their picture and their short name
// ("Priya N"), and their Person's id is never told to anybody.
//
//   - beside what they posted or commented, to whoever reads that (circle.ts);
//   - among who is going to a class, once they said yes to it (the circle's `shows.classLists`),
//     to someone who holds a place on that class or holds a plan or pass to book with, while the
//     business has it on and the class is still to end (`capacity.going`). Who was at one that is
//     over or cancelled is told to nobody.
//
// A child is never shown and is shown nobody, whatever they or a parent chose. Two people where
// either blocked the other are never shown to each other. Everything is read when it is asked for,
// so a person who changes their mind is gone from everywhere at once.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, type RawBuilder, type SqlBool, sql } from "kysely";
import { isMinor, personFacts } from "../agreements/due.ts";
import { NotFoundError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { jsonList } from "../records/common.ts";
import { extensionSettingValues } from "../records/windows.ts";
import {
  type Circle,
  circleOf,
  circleWhere,
  col,
  holdsPlan,
  idOf,
  mine,
  ownerOf,
  readyCircle,
  shortName,
  table,
} from "./circle.ts";
import { unknownObject } from "./customer.ts";
import { ownReadSource, type Reader, visibleSource } from "./index.ts";

type Db = Kysely<CoreDatabase>;

/** The most people one answer shows by picture and name; the rest are in its count. */
export const GOING_SHOWN = 5;

/** The profile picture's file of the Person in `who`, null for none. */
const pictureOf = (who: RawBuilder<unknown>) =>
  sql<
    string | null
  >`(SELECT f.id FROM core_member_file f WHERE f.use = 'profile' AND f.person_id = ${who})`;

/** A Person who may be shown: there, and no child (`isMinor`, as SQL). */
const grown = (person: RawBuilder<unknown>) =>
  sql`${person}.deleted_at IS NULL AND NOT core_person_child(${person}.id, now()) AND NOT EXISTS (SELECT 1 FROM core_agreement_minor m WHERE m.person_id = ${person}.id)`;

/** Neither blocked the other, in this circle. */
function apart(circle: Circle, me: string, who: RawBuilder<unknown>): RawBuilder<unknown> {
  const { block } = circle;
  if (!block) return sql`false`;
  const by = ownerOf(block.object);
  const blocked = col(block.object, block.part.who);
  return sql`EXISTS (SELECT 1 FROM ${table(block.object)} WHERE (${by} = ${me} AND ${blocked} = ${who}) OR (${blocked} = ${me} AND ${by} = ${who}))`;
}

const customerOf = (reader: Reader): string | null =>
  reader.principal.kind === "customer" ? reader.principal.personId : null;

// --- Beside what they wrote ----------------------------------------------------------------------

/** The parts of a circle whose records say who made them. */
const written = (circle: Circle): ObjectDefinition[] => [
  circle.post.object,
  ...circle.replies.filter((r) => r.part.read).map((r) => r.object),
];

/**
 * The picture (a member's file id) of whoever made each of `ids`, for those the caller reads and
 * whose maker has one and is no child. Nothing else is said of anyone.
 */
export async function makersPictures(
  reader: Reader,
  object: ObjectDefinition,
  ids: readonly string[],
): Promise<Map<string, string>> {
  const me = customerOf(reader);
  const circle = circleOf(object);
  const standing = await readyCircle(reader, object);
  if (!me || !circle || !standing || standing.refusal === "age" || !ids.length) return new Map();
  if (!written(circle).some((o) => o.name === object.name)) throw unknownObject(object.name);
  const { rows } = await sql<{ id: string; picture: string | null }>`
    SELECT ${idOf(object)} AS id, ${pictureOf(sql`p.id`)} AS picture
    FROM ${table(object)} JOIN core_person p ON p.id = ${ownerOf(object)}
    WHERE ${idOf(object)} IN ${jsonList([...new Set(ids)])} AND ${grown(sql`p`)}
      AND (${mine(object, me)} OR ${circleWhere(object, standing)})`.execute(reader.db);
  return new Map(rows.flatMap((row) => (row.picture ? [[row.id, row.picture] as const] : [])));
}

// --- Who is going --------------------------------------------------------------------------------

/** What takes `target`'s places: whose a place is, on what, and the states that hold one. */
interface Places {
  readonly object: ObjectDefinition;
  readonly who: string;
  readonly on: string;
  readonly state: string;
  readonly confirmed: readonly string[];
}

function placesOn(target: ObjectDefinition): Places | null {
  const object = listObjects().find((o) => o.claims?.object === target.name);
  const claims = object?.claims;
  const field = object?.states?.field;
  const who = object?.customer?.field;
  if (!object || !claims || !field || !who) return null;
  return { object, who, on: claims.on, state: field, confirmed: claims.confirmed };
}

const confirmed = (p: Places) =>
  sql`${col(p.object, p.state)} IN (${sql.join(p.confirmed.map((s) => sql`${s}`))})`;

/** The circle where people say whether class lists show them, and the field that says so. */
function listing(): { circle: Circle; field: string } | null {
  for (const object of listObjects()) {
    if (object.circle?.role !== "pause") continue;
    const field = object.circle.shows?.classLists;
    const circle = field ? circleOf(object) : null;
    if (circle && field) return { circle, field };
  }
  return null;
}

/** Those among `who` who said yes to class lists. */
function saidYes(l: { circle: Circle; field: string }, who: RawBuilder<unknown>) {
  const { pause } = l.circle;
  if (!pause) return sql`false`;
  return sql`EXISTS (SELECT 1 FROM ${table(pause.object)} WHERE ${ownerOf(pause.object)} = ${who} AND ${col(pause.object, l.field)})`;
}

async function switchedOn(db: Db, target: ObjectDefinition): Promise<boolean> {
  const setting = target.capacity?.going?.setting;
  if (!setting || !target.extension) return false;
  return (await extensionSettingValues(db, target.extension))[setting] === true;
}

/**
 * The records of `target` people can still be going to: in a state that says so, and not yet over.
 * People said yes to "who is going", so who was there is told to nobody.
 */
function stillOn(target: ObjectDefinition): RawBuilder<unknown> {
  const going = target.capacity?.going;
  if (!going) return sql`false`;
  const states = sql.join(going.when.in.map((value) => sql`${value}`));
  return sql`${col(target, going.when.field)} IN (${states}) AND ${col(target, going.until)} > now()`;
}

/**
 * Of `ids`, the records whose list the caller may see: still to end, that they
 * read, and are on or could book.
 */
async function listsFor(
  reader: Reader,
  target: ObjectDefinition,
  places: Places,
  ids: readonly string[],
): Promise<string[]> {
  const me = customerOf(reader);
  if (!me || !ids.length || isMinor(await personFacts(reader.db, me))) return [];
  const plan = await holdsPlan(reader.db, me);
  // Their own place, or a child's of theirs: a parent sees who is in the class they booked for.
  const own = sql`EXISTS (SELECT 1 FROM ${ownReadSource(reader, places.object, "own")} JOIN ${table(places.object)} ON ${idOf(places.object)} = own.id WHERE ${col(places.object, places.on)} = t.id AND ${confirmed(places)})`;
  // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view, not a key of the typed schema.
  const rows = await (reader.db as any)
    .selectFrom(visibleSource(reader, target, "t"))
    .select("t.id")
    .where(sql<SqlBool>`t.id IN ${jsonList([...ids])}`)
    .where(
      sql<SqlBool>`t.id IN (SELECT ${idOf(target)} FROM ${table(target)} WHERE ${stillOn(target)})`,
    )
    .where(plan ? sql<SqlBool>`true` : sql<SqlBool>`${own}`)
    .execute();
  return (rows as { id: string }[]).map((row) => row.id);
}

export interface Going {
  /** How many of those going said they may be shown. Never how many are going. */
  count: number;
  people: { name: string; picture: string | null }[];
}

/**
 * Who is going to one record of an object with places (a class): those who hold one and chose to be
 * shown, their pictures first. Null when the caller may not be told, the record is over or cancelled,
 * the business has it off, or nothing here lets people choose.
 */
export async function readGoing(reader: Reader, name: string, id: string): Promise<Going | null> {
  const target = getObject(name);
  if (!target?.capacity) throw unknownObject(name);
  const places = placesOn(target);
  const list = listing();
  const me = customerOf(reader);
  if (!places || !list || !me || !(await switchedOn(reader.db, target))) return null;
  // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view, not a key of the typed schema.
  const there = await (reader.db as any)
    .selectFrom(visibleSource(reader, target, "t"))
    .select("t.id")
    .where("t.id", "=", id)
    .executeTakeFirst();
  if (!there) throw new NotFoundError(name, id);
  if (!(await listsFor(reader, target, places, [id])).length) return null;
  const { rows } = await sql<{
    id: string;
    given_name: string | null;
    family_name: string | null;
    display_name: string | null;
    picture: string | null;
    n: number | string;
  }>`SELECT p.id, p.given_name, p.family_name, p.display_name, ${pictureOf(sql`p.id`)} AS picture,
      count(*) OVER () AS n
    FROM core_person p
    WHERE p.id IN (SELECT ${ownerOf(places.object)} FROM ${table(places.object)}
        WHERE ${col(places.object, places.on)} = ${id} AND ${confirmed(places)})
      AND ${grown(sql`p`)} AND ${saidYes(list, sql`p.id`)}
      AND NOT ${apart(list.circle, me, sql`p.id`)}
    ORDER BY (p.id = ${me}) DESC, ${pictureOf(sql`p.id`)} IS NULL, p.given_name, p.id
    LIMIT ${GOING_SHOWN}`.execute(reader.db);
  return {
    count: Number(rows[0]?.n ?? 0),
    people: rows.map((row) => ({
      name: shortName(row.given_name, row.family_name, row.display_name),
      picture: row.picture,
    })),
  };
}

// --- Opening the picture -------------------------------------------------------------------------

/** The most of a person's classes still to come looked through for one the caller sees the list of. */
const CLASSES_LOOKED_AT = 200;

/**
 * Whether the caller is shown this Person somewhere now, so may open their picture: beside a post
 * or a comment they read, or among who is going to a class whose list they see.
 */
export async function isShownTo(reader: Reader, personId: string): Promise<boolean> {
  const me = customerOf(reader);
  if (!me) return false;
  const facts = await personFacts(reader.db, personId);
  if (!facts.exists || facts.inTrash || isMinor(facts)) return false;
  for (const object of listObjects().filter((o) => o.circle?.role === "post")) {
    const circle = circleOf(object);
    const standing = await readyCircle(reader, object);
    if (!circle || !standing) continue;
    for (const made of written(circle)) {
      const { rows } =
        await sql`SELECT 1 FROM ${table(made)} WHERE ${mine(made, personId)} AND ${circleWhere(made, standing)} LIMIT 1`.execute(
          reader.db,
        );
      if (rows.length) return true;
    }
  }
  const list = listing();
  if (!list) return false;
  const { rows: yes } = await sql<{ ok: boolean }>`
    SELECT ${saidYes(list, sql`${personId}`)} AND NOT ${apart(list.circle, me, sql`${personId}`)} AS ok`.execute(
    reader.db,
  );
  if (!yes[0]?.ok) return false;
  for (const target of listObjects().filter((o) => o.capacity?.going)) {
    const places = placesOn(target);
    if (!places || !(await switchedOn(reader.db, target))) continue;
    const { rows } = await sql<{ id: string }>`
      SELECT ${col(places.object, places.on)} AS id FROM ${table(places.object)}
      WHERE ${mine(places.object, personId)} AND ${confirmed(places)}
        AND ${col(places.object, places.on)} IN (SELECT ${idOf(target)} FROM ${table(target)} WHERE ${stillOn(target)})
      ORDER BY ${idOf(places.object)} DESC LIMIT ${CLASSES_LOOKED_AT}`.execute(reader.db);
    const ids = rows.map((row) => row.id);
    if ((await listsFor(reader, target, places, ids)).length) return true;
  }
  return false;
}
