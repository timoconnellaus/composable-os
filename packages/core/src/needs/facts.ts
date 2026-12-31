// What is needed and who has it (stage 157, ADR 2170), read as the host for a page of records and
// people at once. A need names a record of another pack's object that declares `needed`; that
// object names the records that say a person has it. An object that is not here (its pack was taken
// off) asks for nothing; a record that is not here (it was put in the Trash another way) cannot be
// had, so what needs it stays shut until staff change it.
import type { CoreDatabase } from "@composable-os/db";
import { type NeedItem, type Needs, needName, needsIn } from "@composable-os/sdk";
import { type Kysely, sql } from "kysely";
import { OperationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { viewColumnOf } from "../records/columns.ts";
import { textIn } from "../records/entry-asked.ts";
import { orgReader, type Viewer, visibleSource } from "../visibility/index.ts";

type Db = Kysely<CoreDatabase>;

/** A place somebody gets it: a class type, a one to one. */
export interface NeedFrom {
  object: string;
  id: string;
  title: string;
}

/** A record that can be needed. */
export interface NeededRecord {
  object: string;
  id: string;
  title: string;
  group: string | null;
  groupTitle: string | null;
  order: number | null;
  from: { object: string; id: string }[];
}

/** That a person has one: the record that says so, and whether it has run out. */
interface Has {
  personId: string;
  neededId: string;
  recordId: string;
  ranOut: boolean;
}

export interface NeedFacts {
  records: ReadonlyMap<string, NeededRecord>;
  has: ReadonlyMap<string, readonly Has[]>;
}

const key = (object: string, id: string) => `${object}:${id}`;

export const columnOf = (object: ObjectDefinition, name: string | undefined): string | null => {
  const field = object.fields.find((f) => f.name === name);
  return field ? viewColumnOf(field) : null;
};

const numberIn = (value: unknown): number | null =>
  value === null || value === undefined || value === "" ? null : Number(value);

/** The objects a record of which staff may choose as needed: not those a pack asks for itself. */
export const neededObjects = () =>
  listObjects().filter((object) => object.needed && !object.needed.called);

/** Records by id, as `viewer` sees them (the host by default), whole rows. */
async function rowsOf(
  db: Db,
  object: ObjectDefinition,
  column: string,
  ids: readonly string[] | null,
  viewer: Viewer = orgReader(db),
): Promise<Record<string, unknown>[]> {
  if (ids && !ids.length) return [];
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  let query = (db as Kysely<any>).selectFrom(visibleSource(viewer, object)).selectAll();
  if (ids) query = query.where(sql.ref(column), "in", [...new Set(ids)]);
  return (await query.execute()) as Record<string, unknown>[];
}

/** Titles of some records of one object, by id, as `viewer` sees them. */
async function titlesOf(
  db: Db,
  object: ObjectDefinition,
  ids: readonly string[],
  viewer?: Viewer,
): Promise<Map<string, string>> {
  const title = columnOf(object, object.titleField);
  const rows = await rowsOf(db, object, "id", ids, viewer);
  return new Map(
    rows.map((row) => [String(row.id), textIn(title ? row[title] : null) ?? object.label]),
  );
}

/** Every live record of an object that can be needed, or those of some groups or ids. */
export async function neededRecords(
  db: Db,
  object: ObjectDefinition,
  only?: { by: "id" | "group"; ids: readonly string[] },
): Promise<NeededRecord[]> {
  const spec = object.needed;
  if (!spec) return [];
  const group = columnOf(object, spec.in);
  if (only?.by === "group" && !group) return [];
  const rows = await rowsOf(
    db,
    object,
    only?.by === "group" && group ? group : "id",
    only ? only.ids : null,
  );
  const title = columnOf(object, object.titleField);
  const order = columnOf(object, spec.order);
  const groupTo = object.fields.find((f) => f.name === spec.in)?.options?.to;
  const groupObject = groupTo ? getObject(groupTo) : undefined;
  const groups =
    group && groupObject
      ? await titlesOf(
          db,
          groupObject,
          rows.flatMap((row) => textIn(row[group]) ?? []),
        )
      : new Map<string, string>();
  const from = (spec.from ?? []).flatMap((name) => {
    const to = object.fields.find((f) => f.name === name)?.options?.to;
    const column = columnOf(object, name);
    return to && column && getObject(to) ? [{ to, column }] : [];
  });
  return rows.map((row) => {
    const groupId = group ? textIn(row[group]) : null;
    return {
      object: object.name,
      id: String(row.id),
      title: textIn(title ? row[title] : null) ?? object.label,
      group: groupId,
      groupTitle: groupId ? (groups.get(groupId) ?? null) : null,
      order: order ? numberIn(row[order]) : null,
      from: from.flatMap(({ to, column }) => {
        const id = textIn(row[column]);
        return id ? [{ object: to, id }] : [];
      }),
    };
  });
}

/**
 * What `needs` name, and which of `people` have what. In an ordered group every level is read, so
 * the highest one a person has can be told.
 */
export async function needFacts(
  db: Db,
  needs: readonly Needs[],
  people: readonly string[],
  today: string,
): Promise<NeedFacts> {
  const records = new Map<string, NeededRecord>();
  const has = new Map<string, Has[]>();
  const items = needs.flatMap((need) => need.items);
  for (const name of new Set(items.map((item) => item.of))) {
    const object = getObject(name);
    const spec = object?.needed;
    if (!object || !spec) continue;
    const ids = items
      .filter((item) => item.of === name)
      .flatMap((item) => [item.id, ...(item.upTo ? [item.upTo] : [])]);
    let found = await neededRecords(db, object, { by: "id", ids });
    if (spec.order) {
      const groups = found.flatMap((record) => record.group ?? []);
      found = await neededRecords(db, object, { by: "group", ids: groups });
    }
    for (const record of found) records.set(key(name, record.id), record);
    const by = getObject(spec.by);
    const [person, as] = by ? [columnOf(by, spec.person), columnOf(by, spec.as)] : [null, null];
    const state = by?.states ? columnOf(by, by.states.field) : null;
    if (!by || !person || !as || !state || !people.length || !found.length) continue;
    const until = columnOf(by, spec.until);
    // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
    const rows = (await (db as Kysely<any>)
      .selectFrom(visibleSource(orgReader(db), by))
      .select(["id", sql.ref(person).as("person"), sql.ref(as).as("needed")])
      .$if(until !== null, (q) => q.select(sql.ref(until ?? "id").as("until")))
      .where(sql.ref(person), "in", [...new Set(people)])
      .where(
        sql.ref(as),
        "in",
        found.map((record) => record.id),
      )
      .where(sql.ref(state), "in", [...spec.states])
      .execute()) as Record<string, unknown>[];
    for (const row of rows) {
      const personId = String(row.person);
      const at = key(name, personId);
      const ends = textIn(row.until)?.slice(0, 10) ?? null;
      const list = has.get(at) ?? [];
      list.push({
        personId,
        neededId: String(row.needed),
        recordId: String(row.id),
        ranOut: ends !== null && ends <= today,
      });
      has.set(at, list);
    }
  }
  return { records, has };
}

/** One thing asked for, and how somebody stands to it. */
export interface NeedAnswer {
  item: NeedItem;
  /** "Green belt", "White belt to Orange belt"; null when it is no longer here. */
  name: string | null;
  why: "has" | "none" | "below" | "above" | "ranOut" | "gone";
  /** The highest level they are at in the group, when they are at one. */
  at: { title: string; by: string; recordId: string } | null;
  /** For one that ran out: the record that said they had it. */
  ran: { by: string; recordId: string } | null;
  record: NeededRecord | null;
}

/** The items that are asked at all: those of a pack that is here. */
export const askedItems = (needs: Needs): NeedItem[] =>
  needs.items.filter((item) => getObject(item.of)?.needed);

/** What each item is called, for words with nobody in them. */
export const itemName = (facts: NeedFacts, item: NeedItem): string | null => {
  const from = facts.records.get(key(item.of, item.id));
  const called = getObject(item.of)?.needed?.called;
  if (from && called) return called;
  const to = item.upTo ? facts.records.get(key(item.of, item.upTo)) : null;
  return from ? needName(from.title, to?.title) : null;
};

export function answerItem(facts: NeedFacts, item: NeedItem, personId: string | null): NeedAnswer {
  const record = facts.records.get(key(item.of, item.id)) ?? null;
  const answer = { item, record, name: itemName(facts, item), at: null, ran: null };
  const upTo = item.upTo ? facts.records.get(key(item.of, item.upTo)) : null;
  if (!record || (item.upTo && !upTo)) return { ...answer, name: null, why: "gone" };
  const spec = getObject(item.of)?.needed;
  const by = spec?.by ?? "";
  const held = personId ? (facts.has.get(key(item.of, personId)) ?? []) : [];
  if (record.order === null || !spec?.order) {
    const own = held.filter((one) => one.neededId === record.id);
    const live = own.find((one) => !one.ranOut);
    if (live) return { ...answer, why: "has" };
    const ran = own[0];
    return ran
      ? { ...answer, why: "ranOut", ran: { by, recordId: ran.recordId } }
      : { ...answer, why: "none" };
  }
  // In an ordered group a person is at the highest level they hold (stage 147).
  let best: { record: NeededRecord; order: number; recordId: string } | null = null;
  for (const one of held) {
    const level = facts.records.get(key(item.of, one.neededId));
    if (one.ranOut || !level || level.group !== record.group || level.order === null) continue;
    if (!best || level.order > best.order) {
      best = { record: level, order: level.order, recordId: one.recordId };
    }
  }
  if (!best) return { ...answer, why: "none" };
  const at = { title: best.record.title, by, recordId: best.recordId };
  if (best.order < record.order) return { ...answer, at, why: "below" };
  if (upTo && upTo.order !== null && best.order > upTo.order) {
    return { ...answer, at, why: "above" };
  }
  return { ...answer, at, why: "has" };
}

/** Whether the answers together are enough. */
export const enough = (needs: Needs, answers: readonly NeedAnswer[]) =>
  !answers.length ||
  (needs.match === "any"
    ? answers.some((answer) => answer.why === "has")
    : answers.every((answer) => answer.why === "has"));

/** An object the caller has nothing to do with is not there for them: `none`, and any other error. */
const unseen =
  <T>(none: T) =>
  (error: unknown): T => {
    if (error instanceof OperationError) return none;
    throw error;
  };

/** Where they get what they are missing, as the caller may open it. */
export async function whereFrom(
  db: Db,
  viewer: Viewer,
  answers: readonly NeedAnswer[],
): Promise<NeedFrom[]> {
  const places = answers.flatMap((answer) =>
    answer.why === "none" || answer.why === "ranOut" || answer.why === "below"
      ? (answer.record?.from ?? [])
      : [],
  );
  const out: NeedFrom[] = [];
  for (const name of new Set(places.map((place) => place.object))) {
    const object = getObject(name);
    if (!object) continue;
    const ids = [...new Set(places.filter((p) => p.object === name).map((p) => p.id))];
    const titles = await titlesOf(db, object, ids, viewer).catch(unseen(new Map<string, string>()));
    for (const id of ids) {
      const title = titles.get(id);
      if (title) out.push({ object: name, id, title });
    }
  }
  return out;
}

/** Whether the caller may read the record that says where someone is: their level, by name. */
export async function mayRead(
  db: Db,
  viewer: Viewer,
  object: string,
  id: string,
): Promise<boolean> {
  const by = getObject(object);
  if (!by) return false;
  return (await rowsOf(db, by, "id", [id], viewer).catch(unseen([]))).length > 0;
}

/** What records of an object with `needs` need, with their titles, as `viewer` sees them. */
export async function needsOfRecords(
  db: Db,
  object: ObjectDefinition,
  ids: readonly string[],
  viewer: Viewer = orgReader(db),
): Promise<Map<string, { title: string; needs: Needs | null }>> {
  const column = columnOf(object, object.needs?.field);
  const title = columnOf(object, object.titleField);
  if (!column) return new Map();
  // The field itself is read as the host: what a class needs is said to whoever may see the class.
  const seen = new Set((await rowsOf(db, object, "id", ids, viewer)).map((row) => String(row.id)));
  return new Map(
    (await rowsOf(db, object, "id", [...seen])).map((row) => [
      String(row.id),
      {
        title: textIn(title ? row[title] : null) ?? object.label,
        needs: needsIn(row[column]),
      },
    ]),
  );
}

/** Something asked for, and what asks for it: "Autumn grading". */
export interface NeedsAsked {
  title: string;
  needs: Needs;
}

/**
 * Everything asked of whoever books or buys these records, as `viewer` sees them: what each needs
 * itself, then what the record it belongs to does (`needs.via`, ADR 2350: a ticket type's event).
 * A record that asks for nothing is there with none.
 */
export async function needsAskedOf(
  db: Db,
  object: ObjectDefinition,
  ids: readonly string[],
  viewer: Viewer = orgReader(db),
): Promise<Map<string, NeedsAsked[]>> {
  const own = await needsOfRecords(db, object, ids, viewer);
  const out = new Map<string, NeedsAsked[]>(
    [...own].map(([id, { title, needs }]) => [id, needs ? [{ title, needs }] : []]),
  );
  const via = object.fields.find((f) => f.name === object.needs?.via);
  const target = via?.options?.to ? getObject(via.options.to) : undefined;
  const column = columnOf(object, via?.name);
  if (!target?.needs || !column) return out;
  const belongs = new Map(
    (await rowsOf(db, object, "id", [...out.keys()])).flatMap((row): [string, string][] => {
      const to = textIn(row[column]);
      return to ? [[String(row.id), to]] : [];
    }),
  );
  // Read as the host: who may see the ticket type is told what it takes to have one.
  const theirs = await needsOfRecords(db, target, [...new Set(belongs.values())]);
  for (const [id, to] of belongs) {
    const found = theirs.get(to);
    if (found?.needs) out.get(id)?.push({ title: found.title, needs: found.needs });
  }
  return out;
}
