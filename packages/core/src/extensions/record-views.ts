// The record views of a database, made again from the host's own definitions (stage 66 step 7,
// review of #526 N3): what an import runs once a client's database is in, because no view's text
// is taken from an export. The core views the migrations make come first (`coreViews`, the
// host's own migrations' text), then every `rec_…` and `pub_x_…` view the reconciler would make
// from the extensions the database records (`buildViews`), dropped and created again.
//
// The extension state the record views are built from (`core_extension_objects`,
// `core_extension_fields`) came with the import, so it is checked first (review of #530, R3):
// every object's table is the one its name derives and an imported extension table, every field's
// table is its own object's (or its side table) and its column a real column there, and every
// relation names an object that passes too. Anything else refuses the import and empties the
// database, so no view is ever made over a core table from imported rows.
//
// It takes the database's handle and runs on both databases (stage 67 step 9); on Postgres a view
// is dropped with what depends on it, and emptying drops the schema's tables and views.
import {
  type CrmDb,
  catalogue,
  databaseOf,
  dialectValue,
  jsonColumn,
  onPostgres,
  tableColumns,
} from "@composable-os/db";
import { queryReaderGrantsHere } from "@composable-os/db/query-reader";
import { emptyDatabase } from "@composable-os/db/sql-export";
import { CompiledQuery } from "kysely";
import { isCoreTarget, objectTable, sideTable, splitObjectName } from "./naming.ts";
import { buildViews, loadSchemaState } from "./schema.ts";

/** One view: its name and its `CREATE VIEW` text. */
export interface ViewDefinition {
  name: string;
  sql: string;
}

/** An import refused because of the extension state it brought. */
export class ImportedStateRefused extends Error {
  override name = "ImportedStateRefused";
}

function derived(fn: () => string): string | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

/**
 * What is wrong with the extension state of an imported database, one line each: none when every
 * object, field and relation is the reconciler's own shape over the database's own extension
 * tables.
 */
export async function importedStateProblems(db: CrmDb): Promise<string[]> {
  const tables = new Set(
    (await catalogue(db, ["table"]))
      .map((entry) => entry.name)
      .filter((name) => name.startsWith("x_")),
  );
  const objects = await db.query
    .selectFrom("core_extension_objects")
    .select(["name", "extension_id", "local_name", "table_name"])
    .execute();
  const fields = await db.query
    .selectFrom("core_extension_fields")
    .select(["extension_id", "object", "local_name", "table_name", "column_name", "definition"])
    .execute();
  const problems: string[] = [];
  const good = new Set<string>();
  for (const object of objects) {
    const parts = splitObjectName(object.name);
    const table = parts ? derived(() => objectTable(parts.extension, parts.object)) : null;
    if (!parts || parts.extension !== object.extension_id || parts.object !== object.local_name) {
      problems.push(`object ${object.name} is not named for its extension`);
    } else if (!table || object.table_name !== table) {
      problems.push(
        `object ${object.name}'s table ${object.table_name} is not ${table ?? "an extension table"}`,
      );
    } else if (!tables.has(table)) {
      problems.push(`object ${object.name}'s table ${table} is not in the database`);
    } else {
      good.add(object.name);
    }
  }
  const columns = new Map<string, Set<string>>();
  const columnsOf = async (table: string) => {
    let known = columns.get(table);
    if (!known) {
      known = new Set(await tableColumns(db, table));
      columns.set(table, known);
    }
    return known;
  };
  for (const field of fields) {
    const where = `field ${field.local_name} of ${field.extension_id} on ${field.object}`;
    if (!isCoreTarget(field.object) && !good.has(field.object)) {
      problems.push(`${where}: its object is not one the import has`);
      continue;
    }
    const own = field.object.startsWith(`${field.extension_id}.`);
    const parts = own ? splitObjectName(field.object) : null;
    const table = own
      ? parts
        ? derived(() => objectTable(parts.extension, parts.object))
        : null
      : derived(() => sideTable(field.extension_id, field.object));
    if (!table || field.table_name !== table || !tables.has(table)) {
      problems.push(`${where}: its table ${field.table_name} is not its object's extension table`);
      continue;
    }
    if (field.column_name !== null && !(await columnsOf(table)).has(field.column_name)) {
      problems.push(`${where}: its column ${field.column_name} is not a column of ${table}`);
      continue;
    }
    let to: unknown;
    try {
      to = (jsonColumn(field.definition) as { to?: unknown }).to;
    } catch {
      problems.push(`${where}: its definition is not JSON`);
      continue;
    }
    if (to !== undefined && (typeof to !== "string" || !(isCoreTarget(to) || good.has(to)))) {
      problems.push(`${where}: it relates to ${String(to)}, not an object the import has`);
    }
  }
  return problems;
}

/**
 * Empties the database `db` reaches: D1's every object; on Postgres the schema's tables and views,
 * twenty a transaction (dropping a table takes a lock for it and each of its indexes).
 */
async function emptyAll(db: CrmDb): Promise<void> {
  if (!onPostgres(db.query)) return emptyDatabase(databaseOf(db) as D1Database);
  const objects = await catalogue(db, ["view", "table"]);
  const drops = [
    ...objects.filter((o) => o.type === "view"),
    ...objects.filter((o) => o.type === "table"),
  ].map(
    (o) =>
      `DROP ${o.type === "view" ? "VIEW" : "TABLE"} IF EXISTS "${o.name.replaceAll('"', '""')}" CASCADE`,
  );
  for (let i = 0; i < drops.length; i += 20) {
    await db.batch(drops.slice(i, i + 20).map((sql) => CompiledQuery.raw(sql)));
  }
}

/**
 * Makes `db`'s views again: `coreViews` (from the host's migrations, in the order they were
 * made), then the record views built from the database's own extension state, once that state is
 * checked (`importedStateProblems`; a problem empties the database and throws
 * `ImportedStateRefused`). Returns how many views were made, and the formulas that did not compile
 * (each becomes NULL, as the reconciler leaves it). On Postgres the query reader is given the
 * views again, as the reconciler gives them.
 */
export async function rebuildRecordViews(
  db: CrmDb,
  coreViews: readonly ViewDefinition[],
): Promise<{ views: number; formulaErrors: number }> {
  // A database older than the extensions' tables has no record views to make.
  const extensible = (await catalogue(db, ["table"])).some(
    (entry) => entry.name === "core_extension_objects",
  );
  if (extensible) {
    const problems = await importedStateProblems(db);
    if (problems.length) {
      await emptyAll(db);
      throw new ImportedStateRefused(
        `the import was refused and the database emptied: its extension state is not the reconciler's (${problems.slice(0, 5).join("; ")}${problems.length > 5 ? `; and ${problems.length - 5} more` : ""})`,
      );
    }
  }
  const postgres = onPostgres(db.query);
  // Postgres refuses to drop a view another reads without CASCADE; SQLite has no CASCADE.
  const cascade = dialectValue(db, { postgres: " CASCADE", sqlite: "" });
  const existing = await catalogue(db, ["view"]);
  const statements = [
    ...existing.map((row) => `DROP VIEW IF EXISTS "${row.name.replaceAll('"', '""')}"${cascade}`),
    ...coreViews.map((view) => view.sql),
  ];
  if (statements.length) await db.batch(statements.map((sql) => CompiledQuery.raw(sql)));
  if (!extensible) return { views: coreViews.length, formulaErrors: 0 };
  const build = buildViews(await loadSchemaState(db.query), postgres ? "postgres" : "sqlite");
  const rebuilt = [
    ...build.drops,
    ...build.creates,
    ...(postgres ? [queryReaderGrantsHere()] : []),
  ];
  if (rebuilt.length) await db.batch(rebuilt.map((sql) => CompiledQuery.raw(sql)));
  const views = (await catalogue(db, ["view"])).length;
  return { views, formulaErrors: build.errors.length };
}
