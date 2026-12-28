// A pack role limited to today (stage 31a step 7, ADR 0553): a role may declare, by object, the
// moment its holder's reach is limited to (`today: { "bookings.class": { at: "startsAt", until:
// "endsAt", zone: "timezone" } }`). While a call carries the limit (the account holds the role,
// or a tool run it started, nested runs included), a record of such an object is reached only
// when it is on today: its start falls on today's date in its own zone (the organisation's when
// it has none), or it has started and not yet ended (a class running past midnight). The limit is
// held before the operation runs:
//   - record.list: a predicate in the list's own query (before its limit, count and cursor);
//   - record.get, record.update: the stored record is checked, else it is not found;
//   - capacity.kept, state.ahead: each record they name is checked the same way;
//   - a member's picture (photo.profile.get, photo.serve): the operation asks `onTodaysLists`;
//   - any other operation naming a limited object (count, create, batch, …): refused.
// With `only: "changes"` (stage 79) the limit holds record.update alone: reads and new records
// are open, and any other operation naming the object is still refused. Bookings' coach reads
// every day's classes and lists and books anyone in, and ticks names on today's classes only.
// Nobody but the role's holder is limited.
import { type CoreDatabase, jsonList } from "@composable-os/db";
import { CompiledQuery, type Kysely, sql } from "kysely";
import { healthListOf } from "./agreements/health-list.ts";
import { ForbiddenError, NotFoundError } from "./errors.ts";
import { getObject } from "./fields/index.ts";
import type { ObjectDefinition } from "./fields/types.ts";
import { viewColumnOf } from "./records/columns.ts";
import { loadGeneralSettings } from "./settings.ts";
import { localParts } from "./time/local.ts";

/** One limited object's moment: a datetime path, or with its end and zone (same relation). */
export type TodayLimit = string | { at: string; until?: string; zone?: string; only?: "changes" };
export type TodayLimits = Readonly<Record<string, TodayLimit>>;

/** Whether a limit holds changes only (`only: "changes"`): its reads are open. */
export function changesOnly(limit: TodayLimit | undefined): boolean {
  return typeof limit === "object" && limit.only === "changes";
}

/** The objects whose reads a role's limit holds to today (not those holding changes only). */
export function readLimited(limits: TodayLimits | null | undefined): string[] {
  return Object.entries(limits ?? {})
    .filter(([, limit]) => !changesOnly(limit))
    .map(([object]) => object);
}

/** What a limit holding changes only leaves open beside a change to a record on today. */
const OPEN_READS = [
  "record.get",
  "record.list",
  "record.create",
  "capacity.entry",
  "capacity.kept",
  "state.ahead",
  "bring.options",
];

/** Reads of a list a pack declares, by the list's own record (`value`): ADRs 0643, 2334 and 2383. */
const LIST_READS = [
  "agreement.listHealthNotes",
  "person.listMarks",
  "care.listMarks",
  "person.careOnList",
];

/** How far around now the candidates are read (local today in any zone, and running classes). */
const BEFORE_MS = 3 * 86_400_000;
const AFTER_MS = 2 * 86_400_000;

/** What a class takes now and whether it is about to be called off (stage 173), read by id. */
const READS_BY_IDS = new Set(["capacity.kept", "state.ahead"]);

const ident = (name: string) => `"${name.replaceAll('"', '""')}"`;

interface Plan {
  /** The limited object's relation field to the record holding the moment; null: itself. */
  relation: string | null;
  relationColumn: string | null;
  target: ObjectDefinition;
  atColumn: string;
  untilColumn: string | null;
  zoneColumn: string | null;
}

/** The registry's columns for a limit, or null when the limit names nothing it can read. */
function planOf(objectName: string, limit: TodayLimit): Plan | null {
  const object = getObject(objectName);
  if (!object) return null;
  const spec = typeof limit === "string" ? { at: limit } : limit;
  const split = (path: string) => {
    const parts = path.split(".");
    return parts.length === 2 ? { rel: parts[0] as string, field: parts[1] as string } : null;
  };
  const at = split(spec.at);
  const relation = at?.rel ?? null;
  let target: ObjectDefinition | undefined = object;
  let relationColumn: string | null = null;
  if (relation) {
    const rel = object.fields.find((f) => f.name === relation);
    target = rel?.options?.to ? getObject(rel.options.to) : undefined;
    relationColumn = rel ? viewColumnOf(rel) : null;
    if (!target || !relationColumn) return null;
  } else if (spec.at.includes(".")) {
    return null;
  }
  const columnOf = (path: string | undefined) => {
    if (path === undefined) return undefined;
    const p = split(path);
    if ((p?.rel ?? null) !== relation) return null;
    const name = p ? p.field : path;
    const field = (target as ObjectDefinition).fields.find((f) => f.name === name);
    return field ? viewColumnOf(field) : null;
  };
  const atColumn = columnOf(spec.at);
  const untilColumn = columnOf(spec.until);
  const zoneColumn = columnOf(spec.zone);
  if (!atColumn || untilColumn === null || zoneColumn === null) return null;
  return {
    relation,
    relationColumn,
    target,
    atColumn,
    untilColumn: untilColumn ?? null,
    zoneColumn: zoneColumn ?? null,
  };
}

const dayOf = (at: number | string, zone: string) => {
  const p = localParts(at, zone);
  return `${p.year}-${p.month}-${p.day}`;
};

/** Whether a moment row is on today: its start's local date is today's, or it is running. */
function onToday(row: Record<string, unknown>, plan: Plan, now: number, orgZone: string): boolean {
  const at = row[plan.atColumn];
  if (typeof at !== "string" || Number.isNaN(Date.parse(at))) return false;
  const zoneValue = plan.zoneColumn ? row[plan.zoneColumn] : null;
  const zone = typeof zoneValue === "string" && zoneValue ? zoneValue : orgZone;
  if (dayOf(at, zone) === dayOf(now, zone)) return true;
  const until = plan.untilColumn ? row[plan.untilColumn] : null;
  return (
    Date.parse(at) <= now &&
    typeof until === "string" &&
    !Number.isNaN(Date.parse(until)) &&
    Date.parse(until) > now
  );
}

/** The ids of the moment's records on today (read from the stored rows, org-wide). */
async function reachableIds(db: Kysely<CoreDatabase>, plan: Plan, now: number): Promise<string[]> {
  const orgZone = (await loadGeneralSettings(db)).timezone;
  const cols = [plan.atColumn, plan.untilColumn, plan.zoneColumn].filter(
    (c): c is string => c !== null,
  );
  const at = ident(plan.atColumn);
  // A datetime in any ISO-8601 form, offsets included, compared as an instant.
  const instant = (x: string) => `CAST(${x} AS timestamptz)`;
  const { rows } = await db.executeQuery<Record<string, unknown>>(
    CompiledQuery.raw(
      `SELECT id, ${cols.map(ident).join(", ")} FROM ${ident(plan.target.source)} WHERE ${at} IS NOT NULL AND ${instant(at)} >= ${instant("?")} AND ${instant(at)} <= ${instant("?")} LIMIT 2000`,
      [new Date(now - BEFORE_MS).toISOString(), new Date(now + AFTER_MS).toISOString()],
    ),
  );
  return rows.filter((r) => onToday(r, plan, now, orgZone)).map((r) => String(r.id));
}

/** Whether the stored record `id` of the limited object is on today. */
async function reachable(
  db: Kysely<CoreDatabase>,
  objectName: string,
  plan: Plan,
  id: string,
  now: number,
): Promise<boolean> {
  const object = getObject(objectName);
  if (!object) return false;
  let targetId = id;
  if (plan.relationColumn) {
    const { rows } = await db.executeQuery<Record<string, unknown>>(
      CompiledQuery.raw(
        `SELECT ${ident(plan.relationColumn)} AS rel FROM ${ident(object.source)} WHERE id = ?`,
        [id],
      ),
    );
    const rel = rows[0]?.rel;
    if (typeof rel !== "string" || !rel) return false;
    targetId = rel;
  }
  const cols = [plan.atColumn, plan.untilColumn, plan.zoneColumn].filter(
    (c): c is string => c !== null,
  );
  const { rows } = await db.executeQuery<Record<string, unknown>>(
    CompiledQuery.raw(
      `SELECT ${cols.map(ident).join(", ")} FROM ${ident(plan.target.source)} WHERE id = ?`,
      [targetId],
    ),
  );
  const row = rows[0];
  if (!row) return false;
  return onToday(row, plan, now, (await loadGeneralSettings(db)).timezone);
}

/** The limits that are on a list of People (a class's bookings), each with the list it is on. */
export function limitedLists(limits: TodayLimits | null | undefined) {
  return Object.entries(limits ?? {}).flatMap(([name, limit]) => {
    const list = healthListOf(name);
    return list ? [{ list, limit }] : [];
  });
}

/**
 * Which of these People are on a list the role ticks today (stage 173, ADR 2334): someone booked
 * on a class that starts today in its own zone or is running now, whatever else the limit leaves
 * open, and never someone who cancelled (the list's own `states`). Whose picture a role is shown: the faces it has to know on the day, and nobody else's.
 */
export async function onTodaysLists(
  db: Kysely<CoreDatabase>,
  limits: TodayLimits | null | undefined,
  people: readonly string[],
  now: number,
): Promise<Set<string>> {
  const found = new Set<string>();
  if (!people.length) return found;
  for (const { list, limit } of limitedLists(limits)) {
    const plan = planOf(list.object.name, limit);
    if (plan?.relationColumn !== list.listColumn) continue;
    const lists = await reachableIds(db, plan, now);
    if (!lists.length) continue;
    const still = list.on?.column
      ? sql`AND ${sql.ref(list.on.column)} IN ${jsonList([...list.on.in])}`
      : sql``;
    const { rows } = await sql<{ p: string }>`
      SELECT DISTINCT ${sql.ref(list.personColumn)} AS p FROM ${sql.table(list.object.source)}
      WHERE ${sql.ref(list.personColumn)} IN ${jsonList([...people])}
        AND ${sql.ref(list.listColumn)} IN ${jsonList(lists)} ${still}`.execute(db);
    for (const row of rows) found.add(row.p);
  }
  return found;
}

/**
 * Holds `limits` on one call, before it runs: returns the input to run (a list with the limit's
 * predicate added), or throws (not found for a record that is not today's; forbidden for an
 * operation on a limited object the limit cannot check, or a limit naming nothing readable).
 */
export async function holdRoleToday(
  db: Kysely<CoreDatabase>,
  limits: TodayLimits | null | undefined,
  operation: string,
  input: unknown,
  now = Date.now(),
): Promise<unknown> {
  if (!limits) return input;
  const record = (input ?? {}) as Record<string, unknown>;
  // A health-note list names its list's own record by `value` (stage 44, ADR 0643), and so does
  // what else is marked beside a name on it (stage 173): held to the role's limit on that
  // record's object, as a record.get of it would be.
  if (LIST_READS.includes(operation) && typeof record.records === "string") {
    const list = healthListOf(record.records);
    if (!list) return input;
    // A read: a limit holding changes only leaves it open. Not whom to call and a child's care
    // details: those are for whoever is on duty, so today's only (ADR 2383).
    const onDuty = operation === "person.careOnList";
    const limited = [list.parent.name, list.object.name].filter(
      (o) => Object.hasOwn(limits, o) && (onDuty || !changesOnly(limits[o])),
    );
    if (!limited.length) return input;
    const plan = limited.includes(list.parent.name)
      ? planOf(list.parent.name, limits[list.parent.name] as TodayLimit)
      : null;
    const id = String(record.value ?? "");
    if (!plan || !(await reachable(db, list.parent.name, plan, id, now))) {
      throw new NotFoundError(list.parent.name, id);
    }
    return input;
  }
  const object = record.object;
  if (typeof object !== "string" || !Object.hasOwn(limits, object)) return input;
  const plan = planOf(object, limits[object] as TodayLimit);
  const refuse = () =>
    new ForbiddenError(
      `${operation} on ${object} is not open to this role: it reaches today's records only`,
      { rule: "role_today", object, operation },
    );
  if (!plan) throw refuse();
  if (changesOnly(limits[object] as TodayLimit)) {
    // Reads and new records are open; a change only to a record on today. `capacity.entry` reads
    // when the person being booked in may take a place (ADR 2131); `bring.options`, what they need
    // to bring (ADR 2390).
    if (OPEN_READS.includes(operation)) return input;
    if (operation === "record.update") {
      const id = String(record.id ?? "");
      if (!(await reachable(db, object, plan, id, now))) {
        throw new ForbiddenError(
          `record.update on ${object} is not open to this role: it changes today's records only`,
          { rule: "role_today", object, operation },
        );
      }
      return input;
    }
    throw refuse();
  }
  if (operation === "record.list") {
    const ids = await reachableIds(db, plan, now);
    const condition = {
      field: plan.relation ?? "id",
      op: "in",
      // An empty list matches nothing; a value no record has keeps the predicate valid.
      value: ids.length ? ids : ["none"],
    };
    const filter = record.filter ? { and: [record.filter, condition] } : condition;
    return { ...record, filter };
  }
  if (operation === "record.get" || operation === "record.update") {
    const id = String(record.id ?? "");
    if (!(await reachable(db, object, plan, id, now))) throw new NotFoundError(object, id);
    return input;
  }
  if (READS_BY_IDS.has(operation) && Array.isArray(record.ids)) {
    for (const id of record.ids.map(String)) {
      if (!(await reachable(db, object, plan, id, now))) throw new NotFoundError(object, id);
    }
    return input;
  }
  throw refuse();
}
