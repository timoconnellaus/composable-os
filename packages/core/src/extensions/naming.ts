// Physical names for extension schema (ADR 0024): tables, views and columns, built from names the
// manifest check has already validated (`[a-z][a-z0-9]*` ids and objects, camelCase fields).
// Each is re-checked by `ident`, as are the names built elsewhere from them (the reconciler's
// index names, `liveViewOf` in schema.ts).
import { EXTENSION_ID_RE, FIELD_NAME_RE, OBJECT_NAME_RE } from "@composable-os/sdk";

const IDENT_RE = /^[a-z][a-z0-9_]{0,120}$/;

/** Fails unless `name` is a plain lowercase SQL identifier. Defence in depth. */
export function ident(name: string): string {
  if (!IDENT_RE.test(name)) throw new Error(`Unsafe SQL identifier: ${JSON.stringify(name)}`);
  return name;
}

/** The longest identifier `ident` takes. */
export const IDENT_MAX = 121;

/**
 * A name built from table names (a trigger on one table about another), fitted to `ident`: kept
 * as it is when it fits, so every name already in a database stays the same, else cut and ended
 * with eight hex digits of a hash of the whole name (FNV-1a), stable and distinct per name.
 */
export function fitName(name: string): string {
  if (name.length <= IDENT_MAX) return name;
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${name.slice(0, IDENT_MAX - 9)}_${hash.toString(16).padStart(8, "0")}`;
}

/** Core objects that extension fields can extend, with their base and read views. */
export const CORE_TARGETS = {
  person: { base: "core_base_people", view: "rec_person" },
  organisation: { base: "core_base_organisations", view: "rec_organisation" },
  activity: { base: "core_base_activities", view: "rec_activity" },
  task: { base: "core_base_tasks", view: "rec_task" },
} as const;
export type CoreTarget = keyof typeof CORE_TARGETS;

export function isCoreTarget(object: string): object is CoreTarget {
  return Object.hasOwn(CORE_TARGETS, object);
}

export function assertExtensionId(id: string): string {
  if (!EXTENSION_ID_RE.test(id)) throw new Error(`Invalid extension id ${JSON.stringify(id)}`);
  return id;
}

/** `example.project` → { extension: "example", object: "project" }. */
export function splitObjectName(name: string): { extension: string; object: string } | null {
  const [extension, object, ...rest] = name.split(".");
  if (!extension || !object || rest.length) return null;
  if (!EXTENSION_ID_RE.test(extension) || !OBJECT_NAME_RE.test(object)) return null;
  return { extension, object };
}

/** Table holding an extension object's records: `x_<ext>_<object>`. */
export function objectTable(extension: string, object: string): string {
  return ident(`x_${assertExtensionId(extension)}_${object}`);
}

/** Read view of an extension object: `rec_x_<ext>_<object>`. */
export function objectView(extension: string, object: string): string {
  return ident(`rec_x_${assertExtensionId(extension)}_${object}`);
}

/** The read view of any object (core or extension). */
export function viewOf(objectName: string): string {
  if (isCoreTarget(objectName)) return CORE_TARGETS[objectName].view;
  const parts = splitObjectName(objectName);
  if (!parts) throw new Error(`Unknown object ${objectName}`);
  return objectView(parts.extension, parts.object);
}

/**
 * 1:1 side table holding extension `extension`'s fields on another object (ADR 0015):
 * `x_<ext>_<object>` for core objects, `x_<ext>_<otherext>_<object>` for extension objects.
 */
export function sideTable(extension: string, target: string): string {
  return ident(`x_${assertExtensionId(extension)}_${target.replace(".", "_")}`);
}

/**
 * The words SQLite (D1) will not take as a bare column name somewhere the platform writes one:
 * in a CREATE TABLE, an ADD COLUMN, or a bare SELECT, WHERE or ORDER BY on a view.
 * test/sql-keywords.test.ts probes every keyword against the database and fails when this list and it
 * disagree.
 */
export const SQLITE_RESERVED_COLUMN_WORDS: ReadonlySet<string> = new Set([
  "add",
  "all",
  "alter",
  "and",
  "as",
  "autoincrement",
  "between",
  "case",
  "cast",
  "check",
  "collate",
  "commit",
  "constraint",
  "create",
  "current_date",
  "current_time",
  "current_timestamp",
  "default",
  "deferrable",
  "delete",
  "distinct",
  "drop",
  "else",
  "escape",
  "except",
  "exists",
  "false",
  "foreign",
  "from",
  "group",
  "having",
  "in",
  "index",
  "insert",
  "intersect",
  "into",
  "is",
  "isnull",
  "join",
  "limit",
  "not",
  "nothing",
  "notnull",
  "null",
  "on",
  "or",
  "order",
  "primary",
  "raise",
  "references",
  "returning",
  "select",
  "set",
  "table",
  "then",
  "to",
  "transaction",
  "true",
  "union",
  "unique",
  "update",
  "using",
  "values",
  "when",
  "where",
]);

/**
 * The words Postgres will not take bare in the same places (stage 67 step 7): its reserved
 * keywords and those reserved but for a function or a type (`pg_get_keywords()`, catcodes R and
 * T). test/sql-keywords.test.ts probes every Postgres keyword in the Postgres run.
 */
export const POSTGRES_RESERVED_COLUMN_WORDS: ReadonlySet<string> = new Set([
  "all",
  "analyse",
  "analyze",
  "and",
  "any",
  "array",
  "as",
  "asc",
  "asymmetric",
  "authorization",
  "binary",
  "both",
  "case",
  "cast",
  "check",
  "collate",
  "collation",
  "column",
  "concurrently",
  "constraint",
  "create",
  "cross",
  "current_catalog",
  "current_date",
  "current_role",
  "current_schema",
  "current_time",
  "current_timestamp",
  "current_user",
  "default",
  "deferrable",
  "desc",
  "distinct",
  "do",
  "else",
  "end",
  "except",
  "false",
  "fetch",
  "for",
  "foreign",
  "freeze",
  "from",
  "full",
  "grant",
  "group",
  "having",
  "ilike",
  "in",
  "initially",
  "inner",
  "intersect",
  "into",
  "is",
  "isnull",
  "join",
  "lateral",
  "leading",
  "left",
  "like",
  "limit",
  "localtime",
  "localtimestamp",
  "natural",
  "not",
  "notnull",
  "null",
  "offset",
  "on",
  "only",
  "or",
  "order",
  "outer",
  "overlaps",
  "placing",
  "primary",
  "references",
  "returning",
  "right",
  "select",
  "session_user",
  "similar",
  "some",
  "symmetric",
  "system_user",
  "table",
  "tablesample",
  "then",
  "to",
  "trailing",
  "true",
  "union",
  "unique",
  "user",
  "using",
  "variadic",
  "verbose",
  "when",
  "where",
  "window",
  "with",
]);

/**
 * The words either database will not take bare. A field whose column would be one of them
 * (`order`, `group`, `select`, `currentDate`, `user`, `end`) gets the column `<word>_` instead,
 * which no field name can produce (a camelCase name never makes a trailing underscore). Every
 * identifier is still spliced bare, so the fix is here, at the one place columns are named (stage
 * 27). A field named so before a word joined the list keeps its column: the reconciler reads a
 * field's column from its state, never from its name again.
 */
export const RESERVED_COLUMN_WORDS: ReadonlySet<string> = new Set([
  ...SQLITE_RESERVED_COLUMN_WORDS,
  ...POSTGRES_RESERVED_COLUMN_WORDS,
]);

/** camelCase field name → snake_case column name (`<word>_` for a reserved word). */
export function columnName(field: string): string {
  if (!FIELD_NAME_RE.test(field)) throw new Error(`Invalid field name ${JSON.stringify(field)}`);
  const snake = field.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
  return ident(RESERVED_COLUMN_WORDS.has(snake) ? `${snake}_` : snake);
}

/** Registry name of a field: the local name on the extension's own objects, else `<ext>.<name>`. */
export function registryFieldName(extension: string, target: string, local: string): string {
  return target.startsWith(`${extension}.`) ? local : `${extension}.${local}`;
}

/** Column of a field in its object's rec_* view: own fields keep theirs, others get `<ext>__`. */
export function viewColumnName(extension: string, target: string, local: string): string {
  const column = columnName(local);
  return target.startsWith(`${extension}.`) ? column : ident(`${extension}__${column}`);
}
