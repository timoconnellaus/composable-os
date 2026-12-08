import { Kysely } from "kysely";
import { D1Dialect } from "./dialect.ts";
import { reaches } from "./handle.ts";
import type { CoreDatabase } from "./schema.ts";

export { type CatalogueEntry, type CatalogueKind, catalogue, tableColumns } from "./catalogue.ts";
export { D1Dialect } from "./dialect.ts";
export {
  type CrmDb,
  createCrmDb,
  databaseOf,
  isReadOnlySql,
  ReadOnlyDatabaseError,
} from "./handle.ts";
export {
  applyMigrations,
  CORE_SCHEMA_VERSION,
  expectedSchemaVersion,
  getMigrationLevel,
  highestMigration,
  MIGRATIONS_TABLE,
  type Migration,
  type MigrationLevel,
  migrationNumber,
  POSTGRES_SCHEMA_VERSION,
} from "./migrate.ts";
export {
  type CastType,
  type Dialect,
  dialectOf,
  dialectSql,
  dialectValue,
  flag,
  jsonColumn,
  jsonColumnOf,
  jsonList,
  jsonRows,
  numberPlaceholders,
  onPostgres,
  rawQuery,
  typed,
} from "./overlap.ts";
export type * from "./schema.ts";

/** Prefix every core table name carries. Extension tables use `x_<extension>_` instead. */
export const CORE_TABLE_PREFIX = "core_";

/**
 * Prefix of the read views (`rec_person`, ...). They stand in for the `crm.*` schema of ADR 0010:
 * D1/SQLite has no schemas (see the ADR 0015 amendment).
 */
export const RECORD_VIEW_PREFIX = "rec_";

/** Typed Kysely access to the core tables of a deployment's D1 database. */
export function createDb(d1: D1Database): Kysely<CoreDatabase> {
  return reaches(new Kysely<CoreDatabase>({ dialect: new D1Dialect(d1) }), d1);
}
