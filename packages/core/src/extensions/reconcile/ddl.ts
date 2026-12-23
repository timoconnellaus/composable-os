// Small helpers the schema reconciler (`../reconciler.ts`, ADR 0024) builds its statements
// with: column types and definitions, and how two field definitions compare.

import {
  type FieldManifest,
  type FieldTypeName,
  isRestrictedField,
  type ObjectManifest,
} from "@composable-os/sdk";
import { CompiledQuery } from "kysely";
import { FIELD_TYPE_REGISTRY } from "../../fields/field-types.ts";
import { ident } from "../naming.ts";
import type { SchemaState } from "../schema.ts";

export function clone(state: SchemaState): SchemaState {
  return structuredClone(state);
}

/**
 * A field's column type on Postgres (stage 67, decision 9): a flag `boolean`, a date `date`, a
 * date and time `timestamptz`, JSON (a document, a list of choices, a relation to many) `jsonb`,
 * a number `double precision` as SQLite's REAL, and text compared by bytes (`COLLATE "C"`), as on
 * SQLite.
 */
export function postgresColumnType(type: FieldTypeName, many = false): string {
  const storage = FIELD_TYPE_REGISTRY[type].storage;
  if (!storage) throw new Error(`${type} fields have no column`);
  if (type === "boolean") return "boolean";
  if (type === "date") return "date";
  if (type === "datetime") return "timestamptz";
  if (FIELD_TYPE_REGISTRY[type].filterType({ type } as FieldManifest) === "json") return "jsonb";
  if (type === "multiSelect" || (type === "relation" && many)) return "jsonb";
  if (storage === "REAL") return "double precision";
  if (storage === "INTEGER") return "bigint";
  return 'text COLLATE "C"';
}

export function columnDdl(name: string, spec: FieldManifest): string {
  const storage = FIELD_TYPE_REGISTRY[spec.type].storage;
  if (!storage) throw new Error(`${spec.type} fields have no column`);
  return `${ident(name)} ${postgresColumnType(spec.type, spec.many === true)}`;
}

/** The columns every extension object's table starts with (ADR 0024), for SQLite or Postgres. */
export function objectTableColumns(): string {
  return 'id text COLLATE "C" PRIMARY KEY NOT NULL, created_at timestamptz NOT NULL, updated_at timestamptz NOT NULL, created_by text COLLATE "C", updated_by text COLLATE "C", deleted_at timestamptz, deleted_by text COLLATE "C"';
}

/**
 * A state field's column defaults to the initial state (ADR 0425), so a column added to an object
 * that already has records is never empty. Other columns have no default.
 */
export function stateDefault(object: ObjectManifest | undefined, field: string): string {
  const states = object?.states;
  return states?.field === field ? ` DEFAULT '${states.initial.replace(/'/g, "''")}'` : "";
}

/**
 * The sequence a numbered field's column takes its numbers from (ADR 1870). Within Postgres's 63
 * characters, so its name is never cut.
 */
export function sequenceName(table: string, column: string): string {
  const name = `${table}_${column}_seq`;
  if (name.length <= 63) return ident(name);
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i += 1) {
    hash = Math.imul(hash ^ name.charCodeAt(i), 0x01000193) >>> 0;
  }
  return ident(`${name.slice(0, 50)}_${hash.toString(16).padStart(8, "0")}_seq`);
}

/** The first number of a numbered field that names none. */
const FIRST_NUMBER = 1001;

/** `CREATE SEQUENCE …` for each numbered field of a table, before the column that uses it. */
export function numberingDdl(table: string, column: string, spec: FieldManifest): string[] {
  if (!spec.numbered) return [];
  const from = Math.trunc(spec.numbered.from ?? FIRST_NUMBER);
  return [`CREATE SEQUENCE ${sequenceName(table, column)} START WITH ${from}`];
}

/** The sequence goes with its column: dropped with it, or with the table. */
export function numberingOwner(table: string, column: string, spec: FieldManifest): string[] {
  if (!spec.numbered) return [];
  return [`ALTER SEQUENCE ${sequenceName(table, column)} OWNED BY ${table}.${ident(column)}`];
}

/** The sequence is named after its table and column, so it is renamed with either. */
export function numberingRename(
  from: readonly [table: string, column: string],
  to: readonly [table: string, column: string],
  spec: FieldManifest,
): string[] {
  if (!spec.numbered) return [];
  return [`ALTER SEQUENCE ${sequenceName(...from)} RENAME TO ${sequenceName(...to)}`];
}

/**
 * A numbered field's column fills itself (ADR 1870), so a record made by any path has its number,
 * and adding the column numbers the records already there.
 */
export function numberingDefault(table: string, column: string, spec: FieldManifest): string {
  if (!spec.numbered) return "";
  const prefix = sqlString(spec.numbered.prefix ?? "");
  return ` DEFAULT (${prefix} || nextval('${sequenceName(table, column)}'))`;
}

/** The definition stored for a field (without volatile keys). */
export function storedDefinition(field: FieldManifest): FieldManifest {
  const { renamedFrom: _renamed, ...rest } = field;
  return rest;
}

export function sameDefinition(a: FieldManifest, b: FieldManifest): boolean {
  const { resultType: _a, ...left } = a as FieldManifest & { resultType?: string };
  const { resultType: _b, ...right } = b as FieldManifest & { resultType?: string };
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * Whether a field has a column of its own: not a formula (computed in the view) and not a
 * restricted field, whose value the host keeps in core_restricted_value (ADR 0811).
 */
export function hasColumn(field: FieldManifest): boolean {
  return field.type !== "formula" && !isRestrictedField(field);
}

export function sameStorage(a: FieldTypeName, b: FieldTypeName): boolean {
  return FIELD_TYPE_REGISTRY[a].storage === FIELD_TYPE_REGISTRY[b].storage;
}

export const raw = (text: string) => CompiledQuery.raw(text);

/**
 * `(…)` of the text values of a JSON array bound as one `?` (the statement is raw: the handle
 * numbers its `?`), for an `IN`: SQLite's `json_each`, Postgres's `jsonb_array_elements_text`.
 */
export const jsonIds = () => "(SELECT v FROM jsonb_array_elements_text(CAST(? AS jsonb)) AS v)";

/** A SQL string literal (a declared state value in an index's WHERE clause). */
export function sqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}
