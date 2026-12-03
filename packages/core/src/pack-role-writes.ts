// A pack role that makes or changes records itself (stage 79 step 12, ADR 1001): a role may
// declare, by object of its own pack, what it may create and which records it may change
// (`writes: { "programs.program": { where: { kind: ["client"] }, create: true, change: { made:
// true, through: { object: "programs.assignment", field: "program" } } } }`). Every other record a
// pack role reaches is read only, and it never deletes, archives or trashes one.
//
// While a call carries the limit (the account holds the role, or a tool run it started), on an
// object it names:
//   - record.create: refused unless `create`, and the new record's `where` fields hold one of
//     their values (forbidden, `rule: "role_writes"`);
//   - record.update, record.publish, record.restoreVersion: the stored record must be one it may
//     change (`where` holds, and `any`, or it made it, or a live record of `through` about a Person
//     it looks after points at it), else not found; an update setting a `where` field to another value is
//     refused;
//   - record.get, record.versions, record.version: when the role does not otherwise read the
//     object, the stored
//     record must be one it may change, else not found;
//   - record.list: when the role does not otherwise read the object, a predicate in the list's
//     own query (`writesWhere`): only the records it may change;
//   - any other operation naming the object is refused (a batch, a delete, a count, an import).
// Nobody else is limited, and nothing is cached: an assignment ended ends the reach.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, type RawBuilder, type SqlBool, sql } from "kysely";
import { ForbiddenError, NotFoundError } from "./errors.ts";
import { getObject } from "./fields/index.ts";
import { type LooksAfter, looksAfterPeople } from "./pack-role-looks-after.ts";
import { viewColumnOf } from "./records/columns.ts";

/** One object a role may make or change, as its manifest declares it. */
export interface WriteReach {
  readonly where?: Readonly<Record<string, readonly string[]>>;
  readonly create?: boolean;
  readonly change?: {
    /** Every record holding `where` (ADR 1001 as amended 2026-12-01: shared templates). */
    readonly any?: boolean;
    readonly made?: boolean;
    readonly through?: { readonly object: string; readonly field: string };
  };
}

/** The limit one call carries: whose writes, the objects, what the role reads, whom it looks after. */
export interface WritesLimit {
  readonly userId: string;
  readonly writes: Readonly<Record<string, WriteReach>>;
  /** Objects the role reads whole (its `read`): reads of them are not held here. */
  readonly read: readonly string[];
  readonly looksAfter?: LooksAfter;
}

/** The record operations the limit decides; every other operation naming the object is refused. */
const WRITES: ReadonlySet<string> = new Set([
  "record.create",
  "record.update",
  "record.publish",
  "record.restoreVersion",
  // A record's parties (ADR 1141): by its object and id, held as a change of the record.
  "party.add",
  "party.remove",
]);
const READS: ReadonlySet<string> = new Set([
  "record.get",
  "record.list",
  "record.versions",
  "record.version",
  "party.list",
]);

const columnOf = (objectName: string, fieldName: string): string | null => {
  const field = getObject(objectName)?.fields.find((f) => f.name === fieldName);
  return field ? viewColumnOf(field) : null;
};

/**
 * The records of `objectName` the limit may change, as a predicate over its source aliased
 * `alias`; undefined when the object is not one it writes.
 */
export function changeableWhere(
  limit: WritesLimit,
  objectName: string,
  alias: string,
): RawBuilder<SqlBool> | undefined {
  const reach = limit.writes[objectName];
  if (!reach) return undefined;
  const conditions: RawBuilder<unknown>[] = [];
  for (const [field, values] of Object.entries(reach.where ?? {})) {
    const column = columnOf(objectName, field);
    if (!column) return sql<SqlBool>`1 = 0`;
    conditions.push(
      sql`${sql.ref(`${alias}.${column}`)} IN (${sql.join(values.map((v) => sql`${v}`))})`,
    );
  }
  const ways: RawBuilder<unknown>[] = [];
  // Any record within `where`: the condition is `where` alone.
  if (reach.change?.any) ways.push(sql`1 = 1`);
  if (reach.change?.made) ways.push(sql`${sql.ref(`${alias}.created_by`)} = ${limit.userId}`);
  const through = reach.change?.through;
  if (through && limit.looksAfter) {
    const by = getObject(through.object);
    const link = columnOf(through.object, through.field);
    const relation = limit.looksAfter.reach[through.object];
    const person = relation ? columnOf(through.object, relation) : null;
    const people = looksAfterPeople({ ...limit.looksAfter, userId: limit.userId });
    if (by && link && person && people) {
      ways.push(
        sql`EXISTS (SELECT 1 FROM ${sql.table(by.source)} AS wt WHERE ${sql.ref(`wt.${link}`)} = ${sql.ref(`${alias}.id`)} AND ${sql.ref(`wt.${person}`)} IN (${people}))`,
      );
    }
  }
  if (!ways.length) return sql<SqlBool>`1 = 0`;
  conditions.push(sql`(${sql.join(ways, sql` OR `)})`);
  return sql<SqlBool>`(${sql.join(conditions, sql` AND `)})`;
}

/** The predicate a list holds under the limit; undefined when it reads the object whole or it is not limited. */
export function writesWhere(
  limit: WritesLimit | null | undefined,
  objectName: string,
  alias: string,
): RawBuilder<SqlBool> | undefined {
  if (!limit || limit.read.includes(objectName)) return undefined;
  return changeableWhere(limit, objectName, alias);
}

/** Whether the stored record `id` of the object is one the limit may change. */
export async function changeable(
  db: Kysely<CoreDatabase>,
  limit: WritesLimit,
  objectName: string,
  id: string,
): Promise<boolean> {
  const object = getObject(objectName);
  const where = changeableWhere(limit, objectName, "w");
  if (!object || !where || !id) return false;
  const { rows } = await sql<{ found: number }>`
    SELECT 1 AS found FROM ${sql.table(object.source)} AS w WHERE w.id = ${id} AND ${where}
  `.execute(db);
  return rows.length > 0;
}

const refuse = (object: string, operation: string, why: string) =>
  new ForbiddenError(`${operation} on ${object} is not open to this role: ${why}`, {
    rule: "role_writes",
    object,
    operation,
  });

/** The `where` values a write's input sets: each must be one the role may hold. */
function checkValues(
  reach: WriteReach,
  object: string,
  operation: string,
  values: Record<string, unknown>,
  creating: boolean,
): void {
  for (const [field, allowed] of Object.entries(reach.where ?? {})) {
    const has = Object.hasOwn(values, field);
    if (!has && !creating) continue;
    if (!allowed.includes(String(values[field] ?? ""))) {
      throw refuse(object, operation, `its ${field} must be ${allowed.join(" or ")}`);
    }
  }
}

/**
 * Holds the limit on one call before it runs. `operation` and `input` are the call's (parsed).
 */
export async function holdRoleWrites(
  db: Kysely<CoreDatabase>,
  limit: WritesLimit | null | undefined,
  operation: string,
  input: unknown,
): Promise<void> {
  if (!limit) return;
  const record = (input ?? {}) as Record<string, unknown>;
  const object = typeof record.object === "string" ? record.object : null;
  if (!object || !Object.hasOwn(limit.writes, object)) return;
  const reach = limit.writes[object] as WriteReach;
  const values = (record.values ?? {}) as Record<string, unknown>;
  const id = String(record.id ?? "");
  if (operation === "record.create") {
    if (!reach.create) throw refuse(object, operation, "it makes none");
    checkValues(reach, object, operation, values, true);
    return;
  }
  if (WRITES.has(operation)) {
    if (!(await changeable(db, limit, object, id))) throw new NotFoundError(object, id);
    checkValues(reach, object, operation, values, false);
    return;
  }
  if (READS.has(operation)) {
    // A list holds the predicate in its own query (record.list); a read of one is checked here.
    if (operation === "record.list" || limit.read.includes(object)) return;
    if (!(await changeable(db, limit, object, id))) throw new NotFoundError(object, id);
    return;
  }
  throw refuse(object, operation, "it makes and changes records one at a time only");
}
