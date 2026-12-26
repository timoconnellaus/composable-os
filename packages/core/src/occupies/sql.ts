// The claim on a thing's SQL (stage 49 step 2, ADR 0765): what the schema reconciler builds on an
// occupying object's own table, on the thing's table and on the table its margins are read from,
// so every statement that writes an occupant writes its claims in core_thing_time in that same
// statement (migration 1095), whichever code path or statement shape wrote it. It follows the
// time claim's (staffing/sql.ts, ADR 0621).
//
// An occupant's claims are derived from its stored row alone: one per thing its relation names
// (in or out of the Trash) that is claimed (its `only` flag set, when declared), with the row's
// start less its margin before and end plus its margin after, as whole unix seconds. A record in
// the Trash, in a state that is not live, or with no valid time claims nothing.
//
// The triggers re-derive the claims of every row a statement touches: AFTER INSERT (a REPLACE and
// an upsert are inserts first), AFTER UPDATE OF every column the claim reads plus the id, AFTER
// DELETE. On the thing's table, a thing inserted, deleted, given another id or its flag changed
// re-derives its claims (marking a room "one booking at a time" claims it for everything in it);
// on the margins' table, a changed margin re-derives the claims of the records naming it.
//
// A thing may be taken by the place (ADR 2180): while its `shared` flag is on, what an object that
// brings people claims of it is a share (core_thing_share, migration 2380) instead: how many people,
// of how many places. Shares may overlap each other up to the places, and never a whole claim. The
// same triggers write both, so turning the flag moves an object's claims from one to the other.
//
// A claim that has ended (by the database's clock) is written only when it overlaps nothing: what
// happened before the room was claimed is history, never a reason to refuse an edit of it. Every
// claim that has not ended meets core_thing_time's own triggers, which refuse an overlap for every
// statement shape.
import { CompiledQuery } from "kysely";
import { fitName, ident } from "../extensions/naming.ts";
import {
  createTrigger,
  dropTrigger,
  nowSeconds,
  type TriggerStep,
  unixSeconds,
} from "../extensions/triggers.ts";
import { literal } from "../staffing/sql.ts";

/** A margin's column: the occupant's own, or a column of the record its `via` relation names. */
export interface MarginColumn {
  column: string;
  via?: { column: string; table: string } | undefined;
}

/** The columns and tables one occupying object's claims are derived from. */
export interface OccupiesTables {
  /** The object's registry name (core_thing_time.object_type). */
  object: string;
  /** Its x_* table. */
  table: string;
  /** The thing's relation column, and whether it holds many (a JSON list of ids). */
  thing: string;
  many: boolean;
  /** The thing's object, its table and the columns of its `only` flags (any of them set). */
  holder: { object: string; table: string; only?: readonly string[] | undefined };
  /** How many people a record brings, and the thing's columns for the most and for sharing. */
  people?: { column: string; most: string; shared: string } | undefined;
  starts: string;
  ends: string;
  /** The states column and the live states. */
  state: string;
  live: readonly string[];
  before?: MarginColumn | undefined;
  after?: MarginColumn | undefined;
  /**
   * Written for Postgres (stage 67 step 7): times are `timestamptz`, a thing's flag `boolean`, a
   * list of things `jsonb`, the triggers PL/pgSQL. The reconciler always sets it since the switch.
   */
  pg?: boolean | undefined;
}

const seconds = (column: string) => unixSeconds(`r.${ident(column)}`);

/** A margin in whole seconds, as SQL over the row `r` (never negative; empty is none). */
function marginExpr(m: MarginColumn | undefined): string {
  if (!m) return "0";
  const value = m.via
    ? `(SELECT m.${ident(m.column)} FROM ${ident(m.via.table)} m WHERE m.id = r.${ident(m.via.column)})`
    : `r.${ident(m.column)}`;
  return `CAST(trunc(greatest(0, coalesce(${value}, 0)) * 60) AS bigint)`;
}

/** One of the thing's `only` flags set, over its row `h`. */
const onlyFlag = (t: OccupiesTables) =>
  t.holder.only?.length ? ` AND (${t.holder.only.map((c) => `h.${ident(c)}`).join(" OR ")})` : "";

/** Whether the thing is taken whole by this object's records, or by the place. */
const takenAs = (t: OccupiesTables, as: "whole" | "shared") =>
  t.people
    ? ` AND ${as === "whole" ? "NOT " : ""}coalesce(h.${ident(t.people.shared)}, false)`
    : "";

/** The relation columns a margin is read through (each gets its own triggers and index). */
export function marginVias(
  t: OccupiesTables,
): { column: string; table: string; fields: string[] }[] {
  const out = new Map<string, { column: string; table: string; fields: string[] }>();
  for (const m of [t.before, t.after]) {
    if (!m?.via) continue;
    const key = `${m.via.table}\u0000${m.via.column}`;
    const entry = out.get(key) ?? { column: m.via.column, table: m.via.table, fields: [] };
    if (!entry.fields.includes(m.column)) entry.fields.push(m.column);
    out.set(key, entry);
  }
  return [...out.values()];
}

/** The thing ids a row names, joined as `h` (one record, or each of many). */
function thingsJoin(t: OccupiesTables): string {
  const holder = ident(t.holder.table);
  const column = `r.${ident(t.thing)}`;
  return t.many
    ? ` CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(${column}) = 'array' THEN ${column} ELSE CAST('[]' AS jsonb) END) AS j(value) JOIN ${holder} h ON h.id = j.value`
    : ` JOIN ${holder} h ON h.id = ${column}`;
}

/**
 * The claims the rows of `t` meeting `where` (over the row `r` and its thing `h`) give, as a
 * SELECT of object_type, record_id, thing_object, thing_record, starts, ends; the shares (`as`)
 * with people and places after them.
 */
export function selectClaims(
  t: OccupiesTables,
  where: string,
  as: "whole" | "shared" = "whole",
): string {
  const only = onlyFlag(t);
  const s = (column: string) => seconds(column);
  return (
    `SELECT DISTINCT ${literal(t.object)} AS object_type, r.id AS record_id, ` +
    `${literal(t.holder.object)} AS thing_object, h.id AS thing_record, ` +
    `${s(t.starts)} - ${marginExpr(t.before)} AS starts, ` +
    `${s(t.ends)} + ${marginExpr(t.after)} AS ends ` +
    (t.people && as === "shared"
      ? `, CAST(greatest(1, coalesce(trunc(r.${ident(t.people.column)}), 1)) AS bigint) AS people, ` +
        `CAST(greatest(1, coalesce(trunc(h.${ident(t.people.most)}), 1)) AS bigint) AS places `
      : "") +
    `FROM ${ident(t.table)} r${thingsJoin(t)} ` +
    `WHERE (${where}) AND r.deleted_at IS NULL${only}${takenAs(t, as)} ` +
    `AND r.${ident(t.state)} IN (${t.live.map(literal).join(", ")}) ` +
    `AND ${s(t.starts)} IS NOT NULL AND ${s(t.ends)} IS NOT NULL ` +
    `AND ${s(t.ends)} > ${s(t.starts)}`
  );
}

/** A window over a derivation's claims of one thing, in order of start. */
const BY_THING = "PARTITION BY thing_object, thing_record ORDER BY starts, object_type, record_id";
const BEFORE = `${BY_THING} ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING`;
const AFTER = `${BY_THING} ROWS BETWEEN 1 FOLLOWING AND UNBOUNDED FOLLOWING`;

/**
 * The end of the claim already held on the row `w`'s thing that starts last before `w` ends
 * (another record's), or NULL. Claims on one thing never overlap (the triggers keep it so), so
 * they end in the order they start: this one claim is the only one that can overlap `w`, and it
 * has the latest end of those that do. One row read through the index by thing and start.
 */
const HELD_END =
  "(SELECT c.ends FROM core_thing_time c WHERE c.thing_object = w.thing_object " +
  "AND c.thing_record = w.thing_record " +
  "AND NOT (c.object_type = w.object_type AND c.record_id = w.record_id) " +
  "AND c.starts < w.ends ORDER BY c.starts DESC LIMIT 1)";

/**
 * The claims of the rows of `t` meeting `where`, written (INSERT … SELECT) in order of start.
 * Every claim that has not ended by `now` (SQL, unix seconds) is written and meets
 * core_thing_time's triggers. A claim that has ended is history: it is left out when it overlaps
 * only claims that have ended too (of this derivation or already held), and written otherwise, so
 * a clash with anything still to come is refused whichever of the two started first (as the
 * reconcile's clashQuery refuses it). Used inside triggers, so no WITH clause (SQLite allows none
 * there).
 */
export function deriveClaims(t: OccupiesTables, where: string, now = nowSeconds()): string {
  const live = `CASE WHEN ends > ${now} THEN`;
  const no = "false";
  return (
    "INSERT INTO core_thing_time (object_type, record_id, thing_object, thing_record, starts, ends) " +
    "SELECT object_type, record_id, thing_object, thing_record, starts, ends FROM " +
    `(SELECT w.*, ${HELD_END} AS held_end FROM (SELECT d.*, ` +
    `MAX(ends) OVER (${BEFORE}) AS prev_end, ` +
    `MAX(${live} ends END) OVER (${BEFORE}) AS prev_live_end, ` +
    `MIN(${live} starts END) OVER (${AFTER}) AS next_live_start ` +
    `FROM (${selectClaims(t, where)}) d) w) x ` +
    `WHERE x.ends > ${now} OR x.prev_live_end > x.starts OR x.next_live_start < x.ends ` +
    `OR (x.held_end > x.starts AND x.held_end > ${now}) ` +
    `OR NOT (coalesce(x.prev_end > x.starts, ${no}) OR coalesce(x.held_end > x.starts, ${no})) ` +
    "ORDER BY starts"
  );
}

/**
 * The shares of the rows of `t` meeting `where`, written in order of start (ADR 2180), or nothing
 * for an object that brings no people. Those that have ended are written too, for the calendar:
 * the database counts and refuses only what is still to come.
 */
export function deriveShares(t: OccupiesTables, where: string): string[] {
  if (!t.people) return [];
  return [
    "INSERT INTO core_thing_share (object_type, record_id, thing_object, thing_record, starts, ends, people, places) " +
      `SELECT * FROM (${selectClaims(t, where, "shared")}) d ORDER BY starts`,
  ];
}

/** The trigger names one occupying object owns: on its table, its thing's and its margins'. */
function occupiesTriggerNamesUnfitted(t: OccupiesTables): string[] {
  return [
    `${t.table}__occupies_ins`,
    `${t.table}__occupies_upd`,
    `${t.table}__occupies_del`,
    `${t.holder.table}__occupied_${t.table}_ins`,
    `${t.holder.table}__occupied_${t.table}_upd`,
    `${t.holder.table}__occupied_${t.table}_del`,
    ...marginVias(t).flatMap((v) => [
      `${v.table}__margins_${t.table}_${v.column}_ins`,
      `${v.table}__margins_${t.table}_${v.column}_upd`,
      `${v.table}__margins_${t.table}_${v.column}_del`,
    ]),
  ];
}

/** occupiesTriggerNames with each name fitted to an identifier (naming.ts `fitName`). */
export function occupiesTriggerNames(t: OccupiesTables): string[] {
  return occupiesTriggerNamesUnfitted(t).map(fitName);
}

/** DROP statements for an object's triggers (safe when they do not exist). */
export function dropOccupiesTriggers(t: OccupiesTables): string[] {
  return occupiesTriggerNames(t).map((name) => dropTrigger(name));
}

/** The columns of the occupant's table an index helps the triggers find it by. */
export function occupiesIndexColumns(t: OccupiesTables): string[] {
  return [...(t.many ? [] : [t.thing]), ...marginVias(t).map((v) => v.column)];
}

/** CREATE TRIGGER statements keeping an object's claims (run after its columns exist). */
export function createOccupiesTriggers(t: OccupiesTables): string[] {
  const object = literal(t.object);
  const table = ident(t.table);
  const names = occupiesTriggerNames(t);
  const [ins, upd, del, holderIns, holderUpd, holderDel] = names as [
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  // Only an object that brings people has shares to clear.
  const tables = t.people ? ["core_thing_time", "core_thing_share"] : ["core_thing_time"];
  const clear = (keys: string) =>
    tables.map(
      (from) => `DELETE FROM ${from} WHERE object_type = ${object} AND record_id IN (${keys})`,
    );
  const derive = (where: string) => [deriveClaims(t, where), ...deriveShares(t, where)];
  const vias = marginVias(t);
  // Every column the claims read, and the id (an id update moves them).
  const columns = [
    ...new Set([
      "id",
      "deleted_at",
      t.thing,
      t.starts,
      t.ends,
      t.state,
      ...[t.before, t.after].flatMap((m) => (m ? [m.via?.column ?? m.column] : [])),
      ...(t.people ? [t.people.column] : []),
    ]),
  ].map(ident);
  const s = (column: string) => seconds(column);
  // A live record in a claimed thing whose time would claim nothing is refused, whoever writes
  // it, or it could sit inside another's time in the room: an end at or before its start, or a
  // start or end missing or not a time the database can read (`T99:00` passes a pattern check).
  const claimedFrom = `${table} r${thingsJoin(t)}`;
  const inClaimedThing =
    `r.id = NEW.id AND r.deleted_at IS NULL${onlyFlag(t)} ` +
    `AND r.${ident(t.state)} IN (${t.live.map(literal).join(", ")})`;
  const backwards: TriggerStep[] = [
    {
      raise: "core_thing_time_unreadable",
      from: claimedFrom,
      where: `${inClaimedThing} AND (${s(t.starts)} IS NULL OR ${s(t.ends)} IS NULL)`,
    },
    {
      raise: "core_thing_time_backwards",
      from: claimedFrom,
      where: `${inClaimedThing} AND ${s(t.ends)} <= ${s(t.starts)}`,
    },
  ];
  const out = [
    createTrigger({
      name: ins,
      timing: "AFTER",
      event: "INSERT",
      table: t.table,
      steps: [...backwards, ...clear("NEW.id"), ...derive("r.id = NEW.id")],
    }),
    createTrigger({
      name: upd,
      timing: "AFTER",
      event: "UPDATE",
      of: columns,
      table: t.table,
      steps: [...backwards, ...clear("OLD.id, NEW.id"), ...derive("r.id = NEW.id")],
    }),
    createTrigger({
      name: del,
      timing: "AFTER",
      event: "DELETE",
      table: t.table,
      steps: clear("OLD.id"),
    }),
  ];
  // The thing: its claims derived again when it comes, goes, changes id or its flag changes.
  const thingObject = literal(t.holder.object);
  const naming = (ids: string) => (t.many ? `h.id IN (${ids})` : `r.${ident(t.thing)} IN (${ids})`);
  const rederiveThing = (ids: string) => [
    ...tables.map(
      (from) =>
        `DELETE FROM ${from} WHERE object_type = ${object} AND thing_object = ${thingObject} AND thing_record IN (${ids})`,
    ),
    ...derive(naming(ids)),
  ];
  // The margins read from the thing itself (a room's minutes kept free) are watched below.
  const holderColumns = [
    ...new Set([
      "id",
      ...(t.holder.only ?? []),
      ...(t.people ? [t.people.shared, t.people.most] : []),
    ]),
  ].map(ident);
  const holder = t.holder.table;
  out.push(
    createTrigger({
      name: holderIns,
      timing: "AFTER",
      event: "INSERT",
      table: holder,
      steps: rederiveThing("NEW.id"),
    }),
    createTrigger({
      name: holderUpd,
      timing: "AFTER",
      event: "UPDATE",
      of: holderColumns,
      table: holder,
      steps: rederiveThing("OLD.id, NEW.id"),
    }),
    createTrigger({
      name: holderDel,
      timing: "AFTER",
      event: "DELETE",
      table: holder,
      steps: rederiveThing("OLD.id"),
    }),
  );
  // The margins' records (a service): a changed margin re-derives the records naming it.
  vias.forEach((v, i) => {
    const [vIns, vUpd, vDel] = names.slice(6 + i * 3, 9 + i * 3) as [string, string, string];
    const via = `r.${ident(v.column)}`;
    // A record in the Trash holds no claim, so the clear reads only the others, through the
    // partial index on the relation (`… WHERE deleted_at IS NULL`), never the whole table.
    const rederive = (ids: string) => [
      ...clear(`SELECT r.id FROM ${table} r WHERE ${via} IN (${ids}) AND r.deleted_at IS NULL`),
      ...derive(`${via} IN (${ids})`),
    ];
    const watched = ["id", ...v.fields].map(ident);
    out.push(
      createTrigger({
        name: vIns,
        timing: "AFTER",
        event: "INSERT",
        table: v.table,
        steps: rederive("NEW.id"),
      }),
      createTrigger({
        name: vUpd,
        timing: "AFTER",
        event: "UPDATE",
        of: watched,
        table: v.table,
        steps: rederive("OLD.id, NEW.id"),
      }),
      createTrigger({
        name: vDel,
        timing: "AFTER",
        event: "DELETE",
        table: v.table,
        steps: rederive("OLD.id"),
      }),
    );
  });
  return out.flat();
}

/**
 * Every claim of an object derived again from its rows (installing, an upgrade, a changed
 * declaration), in order of start. This also heals a claim a raw REPLACE left behind (its row is
 * gone, so it is not derived again). A claim that has ended by `now` and overlaps only ended ones
 * is left out (the reconcile reported it); the rest meet the triggers (the reconcile refused the
 * plan first, so only a race reaches them).
 */
export function resyncClaims(t: OccupiesTables, now: number): CompiledQuery[] {
  return [
    ...dropClaims(t.object),
    CompiledQuery.raw(deriveClaims(t, "1 = 1", String(Math.floor(now)))),
    ...deriveShares(t, "1 = 1").map((statement) => CompiledQuery.raw(statement)),
  ];
}

/** An object's claims dropped (its declaration removed, or the object hidden or renamed). */
export function dropClaims(object: string): CompiledQuery[] {
  return ["core_thing_time", "core_thing_share"].map((from) =>
    CompiledQuery.raw(`DELETE FROM ${from} WHERE object_type = ?`, [object]),
  );
}

/** A record that would share a thing with an earlier one once `t`'s claims are derived. */
export interface ThingClashRow {
  object_type: string;
  record_id: string;
  starts: number;
  ends: number;
  other_object: string;
  other: string;
  other_starts: number;
  other_ends: number;
  /** How many records clash in all. */
  total: number;
}

/**
 * The records that would share a thing at once when `t`'s claims are derived (ADR 0765): with an
 * earlier one among its own rows, or with another object's claim on the thing already held. One
 * pass per thing in order of start (a running latest end); each clash is named with the earliest
 * record it overlaps. Clashes involving a record that has not ended (by `now`, unix seconds) come
 * first. Read before the triggers are built.
 */
export function clashQuery(t: OccupiesTables, now: number, limit = 5): string {
  const object = literal(t.object);
  const thingObject = literal(t.holder.object);
  return (
    `WITH d AS MATERIALIZED (${selectClaims(t, "1 = 1")}), ` +
    "o AS MATERIALIZED (SELECT object_type, record_id, thing_record, starts, ends FROM d " +
    "UNION ALL SELECT object_type, record_id, thing_record, starts, ends FROM core_thing_time " +
    `WHERE object_type != ${object} AND thing_object = ${thingObject} ` +
    "AND thing_record IN (SELECT thing_record FROM d)), " +
    "w AS (SELECT o.*, MAX(ends) OVER (PARTITION BY thing_record ORDER BY starts, object_type, " +
    "record_id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS prev_end FROM o), " +
    "f AS (SELECT * FROM w WHERE prev_end > starts), " +
    "p AS (SELECT f.object_type, f.record_id, f.starts, f.ends, b.object_type AS other_object, " +
    "b.record_id AS other, b.starts AS other_starts, b.ends AS other_ends, " +
    "ROW_NUMBER() OVER (PARTITION BY f.object_type, f.record_id, f.thing_record ORDER BY b.starts, b.record_id) AS n " +
    "FROM f JOIN o b ON b.thing_record = f.thing_record AND b.ends > f.starts AND b.starts < f.ends " +
    "AND NOT (b.object_type = f.object_type AND b.record_id = f.record_id) " +
    "AND (b.starts < f.starts OR (b.starts = f.starts AND (b.object_type, b.record_id) < (f.object_type, f.record_id)))) " +
    "SELECT object_type, record_id, starts, ends, other_object, other, other_starts, other_ends, " +
    `count(*) OVER () AS total FROM p WHERE n = 1 AND (object_type = ${object} OR other_object = ${object}) ` +
    `ORDER BY ${"greatest"}(ends, other_ends) > ${Math.floor(now)} DESC, starts LIMIT ${limit}`
  );
}
