export { type CatalogueEntry, type CatalogueKind, catalogue, tableColumns } from "./catalogue.ts";
export {
  type CrmDb,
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
} from "./migrate.ts";
export {
  type CastType,
  flag,
  jsonColumn,
  jsonColumnOf,
  jsonColumnOr,
  jsonList,
  jsonRows,
  numberPlaceholders,
  placeholdersOf,
  rawQuery,
  typed,
} from "./postgres-forms.ts";
export type * from "./schema.ts";

/** Prefix every core table name carries. Extension tables use `x_<extension>_` instead. */
export const CORE_TABLE_PREFIX = "core_";

/**
 * Prefix of the read views (`rec_person`, ...). They stand in for the `crm.*` schema of ADR 0010
 * (see the ADR 0015 amendment).
 */
export const RECORD_VIEW_PREFIX = "rec_";
