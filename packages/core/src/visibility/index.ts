// The visibility seam (ADR 0244, ADR 0402, ADR 0410): the one place that decides which records a
// caller may read. Every read of a record takes its source from here, so a rule added here holds
// for every list, get, count, export and lookup at once.
//
// This is the seam's first door. Staff have the scope `all`: the plain view, no predicate, the
// same SQL and the same `rows_read` as before the seam (test/visibility-staff-unchanged.test.ts).
// A customer has the rows whose declared customer field is their own Person, and of those only
// the fields the object lists (customer.ts). The public has the rows an object's `public`
// declaration lets them read, and of those only the fields it lists (public.ts, ADR 0438); so
// does a customer on an object that declares no customer. A practitioner (ADR 0581) has nothing
// yet, on every object. Anyone else, on any other object, has nothing: for them the object does
// not exist.
// Stage 14a adds staff scopes (own, own team), the rewrite of user SQL and search hydration to
// this module. It must extend this seam and not add a second one.
//
// test/visibility-one-seam.test.ts fails when code outside this folder reads a rec_* view or a
// core record table and is not on its list of reads still to be moved.
import type { CoreDatabase } from "@composable-os/db";
import { type AliasedRawBuilder, type Kysely, type RawBuilder, sql } from "kysely";
import { ident } from "../extensions/naming.ts";
import { objectTableOf, privateViewOf } from "../extensions/schema.ts";
import { BASE_TABLES, type CoreObjectName, getObject, isCoreObject } from "../fields/index.ts";
import type { FieldDefinition, ObjectDefinition } from "../fields/types.ts";
import { type Principal, type StaffPrincipal, staffPrincipal } from "../principals.ts";
import {
  type CircleStanding,
  circleColumns,
  circleFields,
  circleWhere,
  standingOf,
} from "./circle.ts";
import {
  type CustomerScope,
  customerObject,
  customerScope,
  shownObject,
  unknownObject,
} from "./customer.ts";
import { ownersWhere } from "./guardians.ts";
import { type NoteViewer, noteScopeWhere } from "./notes.ts";
import { keepsPrivate, privateStaffRows, privateTableWhere } from "./private.ts";
import {
  type Condition,
  type PublicScope,
  publicObject,
  publicScope,
  resolveCondition,
  signedInScope,
} from "./public.ts";
import { customerViaScope, type ViaScope, viaObject } from "./via.ts";

export { type CircleStanding, readyCircle } from "./circle.ts";
export { type CustomerScope, customerProblems } from "./customer.ts";
export {
  dependantFirstNames,
  type Family,
  type FamilyMember,
  familyOf,
  guardianProblems,
  recordsMadeFor,
  sharedEmailWarning,
} from "./guardians.ts";
export {
  hiddenNoteIds,
  NOTE_LEVELS,
  type NoteLevel,
  type NoteRights,
  type NoteViewer,
  noteLevelGuard,
  noteRights,
  noteScopeWhere,
  readsEveryNote,
} from "./notes.ts";
export {
  assertPrivateWriter,
  everyLiveRow,
  isPrivateRecord,
  keepsPrivate,
  writesAsCarer,
} from "./private.ts";
export { type PublicScope, publicProblems, signedInProblems } from "./public.ts";
export { customerViaProblems, type ViaScope } from "./via.ts";

/**
 * Who is reading. A handler's context is one. A staff handler's context also carries its actor
 * and grants, which the note scope reads (`NoteViewer`, stage 56): a viewer without them reads
 * `staff` notes only.
 */
export interface Viewer {
  readonly principal: Principal;
}

/** A viewer with a database to read from: what helpers that load records take. */
export interface Reader extends Viewer {
  readonly db: Kysely<CoreDatabase>;
}

/**
 * What a caller may see of one object.
 * - `all`: every row and every field. Staff, until stage 14a restricts an object.
 * - `customer`: the rows whose customer field is the caller's Person (or a live dependant's, on
 *   an object that opens to guardians, ADR 0540), the listed fields only.
 * - `public`: the rows the object's `public` declaration covers, its listed fields only.
 * - `via`: for a customer, the rows one of their own records points to, the fields the object's
 *   `customerVia` lists, and what the public may read of it too (ADR 0439).
 * - `circle`: for a customer, the groups of a circle they are in or can join, the fields the
 *   object's `circle` lists (ADR 2090). A circle's other objects are `customer` scopes with
 *   others' records beside the caller's own.
 * - `none`: nothing. The object does not exist for this caller.
 */
export type Scope =
  | { readonly kind: "all" }
  | CustomerScope
  | PublicScope
  | ViaScope
  | CircleScope
  | { readonly kind: "none" };

/** A circle's group, for a customer: which rows is `circleWhere`'s to say. */
export interface CircleScope {
  readonly kind: "circle";
  readonly fields: readonly FieldDefinition[];
  readonly columns: readonly string[];
}

const NONE: Scope = Object.freeze({ kind: "none" });

/**
 * The caller's scope for `object`. Pure: it reads nothing. `throughOwnRecords: false` leaves out
 * what a customer reads only through their own records (ADR 0439): what they may buy is what
 * they may read as their own or as the public, never a ticket type they hold a ticket of.
 */
export function scopeOf(
  principal: Principal,
  given: ObjectDefinition,
  throughOwnRecords = true,
): Scope {
  // Always the registry's own definition: a narrowed copy (visibleObject) names the same object.
  const object = getObject(given.name) ?? given;
  switch (principal.kind) {
    case "staff":
      return { kind: "all" };
    case "customer":
      // Their own records (with any shared beside them); else, through their own records, the
      // ones those point to (ADR 0439, with what every signed-in customer or the public may read
      // of the object beside them); else what every signed-in customer may read (ADR 0447); else
      // at least what the public may.
      return (
        customerScope(object, principal.personId) ??
        (throughOwnRecords ? circleScope(object) : null) ??
        (throughOwnRecords ? customerViaScope(object, principal.personId) : null) ??
        signedInScope(object) ??
        publicScope(object, true) ??
        NONE
      );
    case "public":
      return publicScope(object) ?? NONE;
    case "practitioner":
      // The empty scope (stage 43 step 3, ADR 0581): a practitioner reads no record of any
      // object, not even what the public may read, and the object does not exist for them.
      // Step 5 gives the practitioner scope here: their live clients' rows they wrote.
      return NONE;
    default:
      // A principal this code does not know sees nothing.
      return NONE;
  }
}

function circleScope(object: ObjectDefinition): CircleScope | null {
  if (object.circle?.role !== "group") return null;
  return { kind: "circle", fields: circleFields(object), columns: [...circleColumns(object)] };
}

/**
 * The object as the caller may see it: for staff the definition itself; for a customer only `id`
 * and the fields the object lists as readable, so a filter or sort on any other field fails as
 * it does for a field that does not exist. Throws the unknown-object error when the caller may
 * see nothing of it, or when there is no such object: the two are one answer.
 */
export function visibleObject(ctx: Viewer, object: string | ObjectDefinition): ObjectDefinition {
  const definition = typeof object === "string" ? getObject(object) : object;
  if (!definition) throw unknownObject(String(object));
  const scope = scopeOf(ctx.principal, definition);
  switch (scope.kind) {
    case "all":
      return definition;
    case "customer":
      return customerObject(definition, scope);
    case "public":
      return publicObject(definition, scope);
    case "via":
      return viaObject(definition, scope);
    case "circle":
      return shownObject(definition, scope.fields);
    case "none":
      throw unknownObject(definition.name);
  }
}

/** The read views of the core objects, and the tables behind them. */
const CORE_SOURCES = {
  person: { view: "rec_person", table: "core_person" },
  organisation: { view: "rec_organisation", table: "core_organisation" },
  activity: { view: "rec_activity", table: "core_activity" },
  task: { view: "rec_task", table: "core_task" },
} as const satisfies Record<
  CoreObjectName,
  { view: keyof CoreDatabase; table: keyof CoreDatabase }
>;

type CoreView<N extends CoreObjectName> = (typeof CORE_SOURCES)[N]["view"];
type CoreTable<N extends CoreObjectName> = (typeof CORE_SOURCES)[N]["table"];

/** A source for `selectFrom(...)`, or to interpolate after FROM or JOIN in a `sql` template. */
export type VisibleSource<Row, Alias extends string> = AliasedRawBuilder<Row, Alias>;

/** Rows of an object the registry knows only at run time (extension objects). */
export type AnyRow = Record<string, unknown>;

function resolve(object: CoreObjectName | ObjectDefinition): ObjectDefinition {
  if (typeof object !== "string") return object;
  const definition = getObject(object);
  if (!definition) throw new Error(`Unknown object ${object}`);
  return definition;
}

/**
 * Door 1: the object's `rec_*` view (live records), filtered for the caller. Use it wherever a
 * record is read: `ctx.db.selectFrom(visibleSource(ctx, "person"))`, or
 * sql`SELECT … FROM ${visibleSource(ctx, object)}`. The source is aliased as the view's own name
 * unless `alias` is given, so column references such as `rec_person.id` keep working.
 *
 * A core object named by a string is typed as its view; an `ObjectDefinition` (any object,
 * including extension objects) gives untyped rows.
 */
export function visibleSource<N extends CoreObjectName>(
  ctx: Viewer,
  object: N,
): VisibleSource<CoreDatabase[CoreView<N>], CoreView<N>>;
export function visibleSource<N extends CoreObjectName, A extends string>(
  ctx: Viewer,
  object: N,
  alias: A,
): VisibleSource<CoreDatabase[CoreView<N>], A>;
export function visibleSource(
  ctx: Viewer,
  object: ObjectDefinition,
  alias?: string,
): VisibleSource<AnyRow, string>;
export function visibleSource(
  ctx: Viewer,
  object: CoreObjectName | ObjectDefinition,
  alias?: string,
): VisibleSource<AnyRow, string> {
  const definition = resolve(object);
  return sourceOf(
    ctx.principal,
    scopeOf(ctx.principal, definition),
    definition,
    alias ?? definition.source,
    standingOf(ctx, definition),
  );
}

/**
 * The records of `object` a customer or the public may buy: what they may read as their own or
 * as the public, and not what they read only through their own records (ADR 0439). A holder
 * still reads the ticket type of their ticket once its event is no longer on sale; they cannot
 * buy another. Staff: every record, as `visibleSource`.
 */
export function buyableSource(
  ctx: Viewer,
  object: ObjectDefinition,
): VisibleSource<AnyRow, string> {
  const definition = resolve(object);
  return sourceOf(
    ctx.principal,
    scopeOf(ctx.principal, definition, false),
    definition,
    definition.source,
  );
}

/**
 * The predicate of a `via` scope: the records one of the caller's own records points to
 * (ADR 0439). Their own records are the `from` object's rows whose customer column is their
 * Person, exactly as that object's customer scope has them; the person id is a bound parameter.
 */
function reachedWhere(scope: ViaScope): RawBuilder<unknown> {
  const { link } = scope;
  // Their own records, and a live dependant's where the `from` object opens to guardians
  // (ADR 0540): a child's booking's class.
  const owners = ownersWhere(
    link.owner,
    scope.personId,
    link.dependants,
    onlyWhen(link.dependantsWhen),
  );
  return sql`id IN (SELECT ${sql.ref(link.pointer)} FROM ${sql.table(link.source)} WHERE ${owners} AND ${sql.ref(link.pointer)} IS NOT NULL)`;
}

/**
 * A customer's own private records (ADR 2030), added to their rows of the view, which has none:
 * what is shared with every member is read from the view alone, so never another member's.
 */
function ownPrivate(
  definition: ObjectDefinition,
  columns: RawBuilder<unknown>,
  own: RawBuilder<unknown>,
): RawBuilder<unknown> {
  if (!keepsPrivate(getObject(definition.name) ?? definition)) return sql``;
  return sql` UNION ALL SELECT ${columns} FROM ${sql.table(privateViewOf(definition.name))} WHERE ${own}`;
}

function sourceOf(
  principal: Principal,
  scope: Scope,
  definition: ObjectDefinition,
  name: string,
  /** Whether the caller takes part in the object's circle, once asked (ADR 2090). */
  standing: CircleStanding | null = null,
): VisibleSource<AnyRow, string> {
  switch (scope.kind) {
    case "all": {
      // An object that keeps some records private (ADR 2030): those of the People this account
      // looks after are read beside the view, which has none of them.
      const rows = privateStaffRows(principal, definition);
      if (rows) return sql<AnyRow>`(${rows})`.as(name);
      return sql<AnyRow>`${sql.table(definition.source)}`.as(name);
    }
    case "customer": {
      // Only the caller's rows, and only the listed columns: a column that is not listed is not
      // in the source at all, so no filter, sort or select can reach it. Registry columns are
      // trusted identifiers (fields/types.ts); the person id is a bound parameter. On an object
      // that opens to guardians, a live dependant's rows are the caller's too (ADR 0540).
      const own = ownersWhere(
        scope.column,
        scope.personId,
        scope.dependants,
        onlyWhen(scope.dependantsWhen),
      );
      const others = scope.circle ? circleWhere(definition, standing) : null;
      if (others) {
        // With records people make for each other (ADR 2090): others' too, showing only what the
        // circle lists. The column that says whose a record is stays empty on every one of theirs.
        const read = circleColumns(definition);
        const columns = sql.join(
          scope.columns.map((column) =>
            read.has(column)
              ? sql.ref(column)
              : sql`CASE WHEN ${own} THEN ${sql.ref(column)} END AS ${sql.ref(column)}`,
          ),
        );
        return sql<AnyRow>`(SELECT ${columns} FROM ${sql.table(definition.source)} WHERE ${own} OR ${others})`.as(
          name,
        );
      }
      if (!scope.shared) {
        const columns = sql.join(scope.columns.map((column) => sql.ref(column)));
        return sql<AnyRow>`(SELECT ${columns} FROM ${sql.table(definition.source)} WHERE ${own}${ownPrivate(definition, columns, own)})`.as(
          name,
        );
      }
      // With records shared with every signed-in customer (ADR 0447): those too, showing only
      // the columns `signedIn.read` lists unless the row is also the caller's own.
      const { shared } = scope;
      const columns = sql.join(
        scope.columns.map((column) =>
          shared.columns.has(column)
            ? sql.ref(column)
            : sql`CASE WHEN ${own} THEN ${sql.ref(column)} END AS ${sql.ref(column)}`,
        ),
      );
      return sql<AnyRow>`(SELECT ${columns} FROM ${sql.table(definition.source)} WHERE ${own} OR ${conditionSql(shared.condition)}${ownPrivate(definition, sql.join(scope.columns.map((column) => sql.ref(column))), own)})`.as(
        name,
      );
    }
    case "public": {
      // Only the records meeting `when`, and only the listed columns (ADR 0438). On a
      // publishable object, only its published versions (ADR 0442): the scope's source is the
      // live view.
      const columns = sql.join(scope.columns.map((column) => sql.ref(column)));
      return sql<AnyRow>`(SELECT ${columns} FROM ${sql.table(scope.source)} WHERE ${conditionSql(scope.condition)})`.as(
        name,
      );
    }
    case "via": {
      // The records the caller's own records point to, with the fields `customerVia` lists; and,
      // on an object that is public too, the public records with the public's fields. A column
      // only one of the two lists carries its value only on the records that one covers: a
      // column that neither lists is not in the source at all (ADR 0439).
      const reached = reachedWhere(scope);
      const shared = scope.public ? conditionSql(scope.public.condition) : null;
      const columns = sql.join(
        scope.columns.map(({ column, shownOn }) =>
          shownOn === "both" || !shared
            ? sql.ref(column)
            : sql`CASE WHEN ${shownOn === "reached" ? reached : shared} THEN ${sql.ref(column)} END AS ${sql.ref(column)}`,
        ),
      );
      const where = shared ? sql`(${reached}) OR (${shared})` : reached;
      return sql<AnyRow>`(SELECT ${columns} FROM ${sql.table(definition.source)} WHERE ${where})`.as(
        name,
      );
    }
    case "circle": {
      const columns = sql.join(scope.columns.map((column) => sql.ref(column)));
      return sql<AnyRow>`(SELECT ${columns} FROM ${sql.table(definition.source)} WHERE ${circleWhere(definition, standing)})`.as(
        name,
      );
    }
    case "none":
      throw unknownObject(definition.name);
  }
}

/**
 * A preview of one record's working copy (stage 28, ADR 0443): the fields the public may read of
 * the object, from the record as staff are editing it, whatever its state. Only for a record a
 * preview link names, which the caller has already checked (operations/content.ts); `id` is
 * bound. An object the public reads nothing of has no preview.
 */
export function previewSource(object: ObjectDefinition, id: string): VisibleSource<AnyRow, string> {
  const definition = getObject(object.name) ?? object;
  const scope = publicScope(definition);
  if (!scope || !definition.publishable) throw unknownObject(definition.name);
  const columns = sql.join(scope.columns.map((column) => sql.ref(column)));
  return sql<AnyRow>`(SELECT ${columns} FROM ${sql.table(definition.source)} WHERE id = ${id})`.as(
    definition.source,
  );
}

/**
 * A `when` as SQL over the object's view, every condition holding (ADR 0689): values bound,
 * columns trusted.
 */
function conditionSql(conditions: readonly Condition[] | null): RawBuilder<unknown> {
  if (!conditions?.length) return sql`1 = 1`;
  return sql`(${sql.join(conditions.map(oneConditionSql), sql` AND `)})`;
}

/** `guardians.when` as SQL (ADR 2072), or null when every dependant's record is read. */
function onlyWhen(conditions: readonly Condition[] | null): RawBuilder<unknown> | null {
  return conditions?.length ? conditionSql(conditions) : null;
}

function oneConditionSql(condition: Condition): RawBuilder<unknown> {
  // `via` alone: the record pointed to is in its object's public source and meets its own `when`.
  if (condition.public) {
    return sql`${sql.ref(condition.column)} IN (SELECT id FROM ${sql.table(condition.public.source)} WHERE ${conditionSql(condition.public.conditions)})`;
  }
  // What the business chose in the extension's settings, else the setting's default.
  if (condition.setting) {
    const { extension, name } = condition.setting;
    const stored = sql`(SELECT s.value ->> ${name} FROM core_extension_settings s WHERE s.extension_id = ${extension})`;
    const declared = sql`(SELECT e.manifest -> 'settings' -> ${name} ->> 'default' FROM core_extensions e WHERE e.id = ${extension})`;
    return sql`coalesce(nullif(${stored}, ''), ${declared}) IN (${sql.join(condition.values.map((value) => sql`${value}`))})`;
  }
  // A tick box of the record pointed to. Not ticked: also when it points to none.
  if (condition.is !== undefined && condition.via) {
    const ticked = sql`${sql.ref(condition.column)} IN (SELECT id FROM ${sql.table(condition.via.source)} WHERE ${sql.ref(condition.via.column)} IS TRUE)`;
    return condition.is ? ticked : sql`(${ticked}) IS NOT TRUE`;
  }
  // A tick box: ticked, or not ticked, which an empty one is too.
  if (condition.is !== undefined) {
    const box = sql.ref(condition.via?.column ?? condition.column);
    const ticked = condition.is ? sql`${box} IS TRUE` : sql`${box} IS NOT TRUE`;
    return condition.via
      ? sql`${sql.ref(condition.column)} IN (SELECT id FROM ${sql.table(condition.via.source)} WHERE ${ticked})`
      : ticked;
  }
  const values = sql.join(condition.values.map((value) => sql`${value}`));
  return condition.via
    ? sql`${sql.ref(condition.column)} IN (SELECT id FROM ${sql.table(condition.via.source)} WHERE ${sql.ref(condition.via.column)} IN (${values}))`
    : sql`${sql.ref(condition.column)} IN (${values})`;
}

/**
 * The ids of the records of `object` that are the caller's own: for a customer, the rows whose
 * customer field is their Person, or a live dependant's where the object lets guardians write
 * them (ADR 0540), without what is shared with them (ADR 0447); for staff, every live row. What a
 * customer may change is read from here, never from what they may only read. Anyone else has
 * none. A customer's rows also carry `owner`: whose Person's record it is.
 */
export function ownedSource(
  ctx: Viewer,
  object: ObjectDefinition,
  alias?: string,
): VisibleSource<AnyRow, string> {
  const scope = scopeOf(ctx.principal, object);
  const name = alias ?? object.source;
  switch (scope.kind) {
    case "all":
      return visibleSource(ctx, object, name);
    case "customer":
      return ownRows(object, scope, scope.dependantsWrite, null, name);
    default:
      throw unknownObject(object.name);
  }
}

/**
 * The ids of a customer's own records of `object` as they read them, with `owner` (whose Person's
 * record it is): their Person's, and a live dependant's where the object opens to guardians
 * (ADR 0540), never what is only shared with them (ADR 0447). For reads that show a customer their
 * own records and say whose each is (the calendar feed, ADR 0890): join it to `visibleSource` by
 * id. Anyone but a customer, or an object without a customer, has none.
 */
export function ownReadSource(
  ctx: Viewer,
  object: ObjectDefinition,
  alias: string,
): VisibleSource<AnyRow, string> {
  const scope = scopeOf(ctx.principal, object);
  if (scope.kind !== "customer") throw unknownObject(object.name);
  return ownRows(object, scope, scope.dependants, onlyWhen(scope.dependantsWhen), alias);
}

/** A customer's own rows, private ones included: `id` and `owner`, whose record it is. */
function ownRows(
  object: ObjectDefinition,
  scope: CustomerScope,
  dependants: boolean,
  when: RawBuilder<unknown> | null,
  name: string,
): VisibleSource<AnyRow, string> {
  const columns = sql`id, ${sql.ref(scope.column)} AS owner`;
  const own = ownersWhere(scope.column, scope.personId, dependants, when);
  return sql<AnyRow>`(SELECT ${columns} FROM ${sql.table(object.source)} WHERE ${own}${ownPrivate(object, columns, own)})`.as(
    name,
  );
}

/**
 * Whether the guardians of this record's Person may read it (ADR 0540): the object opens to
 * guardians, and the record meets its `guardians.when` where it has one (ADR 2072). For work that
 * tells a guardian about a record without them asking (routine mail): what they may not read is
 * not sent to them either. Whose guardian someone is, is asked apart.
 */
export async function opensToGuardians(
  db: Kysely<CoreDatabase>,
  object: ObjectDefinition,
  id: string,
): Promise<boolean> {
  const declared = object.customer?.guardians;
  if (!declared) return false;
  const when = resolveCondition(object, declared, "customer.guardians");
  if (typeof when === "string") throw new Error(`${object.name}: ${when}`);
  if (!when?.length) return true;
  const { rows } =
    await sql`SELECT 1 FROM ${sql.table(object.source)} WHERE id = ${id} AND ${conditionSql(when)}`.execute(
      db,
    );
  return rows.length > 0;
}

/**
 * The table behind an object, with its soft-deleted rows: for the loads that need them (a get
 * that may include the Trash, the snapshot before a write). Staff only: a customer and the
 * public are refused. Prefer `visibleSource` for anything that only reads live records.
 */
export function visibleTable<N extends CoreObjectName>(
  ctx: Viewer,
  object: N,
): VisibleSource<CoreDatabase[CoreTable<N>], CoreTable<N>>;
export function visibleTable<N extends CoreObjectName, A extends string>(
  ctx: Viewer,
  object: N,
  alias: A,
): VisibleSource<CoreDatabase[CoreTable<N>], A>;
export function visibleTable(
  ctx: Viewer,
  object: ObjectDefinition,
  alias?: string,
): VisibleSource<AnyRow, string>;
export function visibleTable(
  ctx: Viewer,
  object: CoreObjectName | ObjectDefinition,
  alias?: string,
): VisibleSource<AnyRow, string> {
  const definition = resolve(object);
  const table = isCoreObject(definition.name)
    ? CORE_SOURCES[definition.name].table
    : Object.hasOwn(BASE_TABLES, definition.name)
      ? BASE_TABLES[definition.name as keyof typeof BASE_TABLES]
      : objectTableOf(definition.name);
  if (!table) throw new Error(`${definition.name} has no record table`);
  const scope = scopeOf(ctx.principal, definition);
  switch (scope.kind) {
    case "all": {
      // Activities: the notes kept from the whole staff that this caller may not read are not
      // in the source (stage 56, ADR 0830). For a person who reads every level, the plain table.
      const notes = definition.name === "activity" ? noteScopeWhere(ctx as NoteViewer, "n") : null;
      if (notes) {
        return sql<AnyRow>`(SELECT * FROM ${sql.table(ident(table))} n WHERE ${notes})`.as(
          alias ?? table,
        );
      }
      // Private records (ADR 2030), in the Trash too: only for who may read them.
      const kept = privateTableWhere(ctx.principal, definition, "p");
      if (kept) {
        return sql<AnyRow>`(SELECT * FROM ${sql.table(ident(table))} p WHERE ${kept})`.as(
          alias ?? table,
        );
      }
      return sql<AnyRow>`${sql.table(ident(table))}`.as(alias ?? table);
    }
    default:
      // Tables hold the Trash and every column. Only staff read them.
      throw unknownObject(definition.name);
  }
}

/**
 * The reader for work that acts for the whole org and has no caller: scheduled jobs, the
 * automation runner, embedding and digests (ADR 0244: automations act org-wide). Never use it in
 * an operation handler, which always has a caller: pass the handler's context.
 */
export function orgReader(db: Kysely<CoreDatabase>): Reader {
  return { db, principal: ORG_PRINCIPAL };
}

/**
 * The same reader while the host writes for one customer (pipeline/outside.ts): the org's, and
 * that Person's own private records (ADR 2030), so it finds the record it is changing.
 */
export function orgReaderFor(db: Kysely<CoreDatabase>, personId: string): Reader {
  return { db, principal: Object.freeze({ ...ORG_PRINCIPAL, privateOf: personId }) };
}

const ORG_PRINCIPAL: StaffPrincipal = staffPrincipal({ id: "system", role: "admin" });
