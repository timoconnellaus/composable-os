// A client's schema out and back in on Postgres (stage 67 step 11; ADR 0614 and stage 66's export
// and import, moved to Postgres as the spec says: "Export and import read and write a schema"):
// what `cos client export`, `import` and `remove` call through the operator's Worker, between two
// schemas of one database or two databases.
//
// **What an export is.** Parts (`SchemaExportPart`), each a list of a table's rows as one `jsonb`
// array kept as text from the database to the file and back (never parsed in JavaScript, so a
// `bigint` past 2^53, a `double precision` to its last bit, `bytea` and every `jsonb` value cross
// as Postgres wrote them), taken a page of rows at a time in `ctid` order with a cursor between
// calls. The first part says what was exported (`source`: the schema version, every migration
// recorded, the extension tables' definitions); the last, every table's row count. A generated
// column (search's `words`) is left to the importing table to compute; `core_migrations` is made
// by the import from the export's list; `core_meta`'s host-only keys are not carried. The client
// is `moving` (served nowhere) while it is exported, and each part checks the schema's fingerprint
// against the first part's.
//
// **What an import does.** Into a client that has no schema, only: part 0 makes the schema in one
// transaction from this code's baseline and the migrations the export recorded (refused when this
// code lacks one, or its baseline is another), the extension tables from their definitions (each
// type, default, key and index checked against a short grammar: the file is trusted for nothing),
// empties the seeded tables, takes the foreign keys off (kept in `_cos_import` from the schema's
// own catalogue, never from the file) and turns user triggers off, so no rule refuses a row of
// history and no trigger writes a row of its own. Every part is one transaction that also moves
// `_cos_import.next`, so a part given again is skipped and a part out of order refused. The last
// part puts the foreign keys back (which checks every row), turns the triggers on, moves each
// identity past the rows and each numbered column's sequence (ADR 1870) to where the export's was, so
// no number is given twice, and checks every table's count against the export's, all in its
// transaction: any difference and nothing of the last part is kept. Not carried: the `rec_*`
// views and an extension table's checks, which the reconciler makes (stage 67 step 7).
//
// Exported as `@composable-os/db/postgres-transfer`.
import { CompiledQuery } from "kysely";
import type { CrmDb } from "./handle.ts";
import { createPostgresCrmDb, type PostgresConnection } from "./postgres.ts";
import type { PostgresBaseline } from "./postgres-files.ts";
import { clientSchemaName } from "./postgres-fleet.ts";
import {
  baselineMigrationName,
  POSTGRES_MIGRATIONS_TABLE_SQL,
  type PostgresMigration,
} from "./postgres-migrations.ts";
import { queryReaderStatements } from "./query-sql.ts";
import type { ClientId } from "./registry.ts";

/** `core_meta` keys that hold for this host only: never exported, deleted by an import. */
export const HOST_ONLY_META = ["shipped_install"] as const;

export const SCHEMA_EXPORT_FORMAT = "cos-pg-export/1";

/** How many bytes of rows a part holds, about: a part is one call of the operator's Worker. */
export const SCHEMA_PART_BYTES = 4 * 1024 * 1024;
/** Rows read in one page of a table. */
export const SCHEMA_PAGE_ROWS = 1000;

/** The import's own table in the schema while it runs: the next part due and the foreign keys. */
export const IMPORT_STATE_TABLE = "_cos_import";
/** `core_meta`'s key for the export an import finished, so the last part given again is "done". */
export const IMPORTED_EXPORT_KEY = "imported_export";

const NOT_CARRIED_META = [...HOST_ONLY_META, IMPORTED_EXPORT_KEY];

/** An extension table as an export carries it, and as an import makes it (checked first). */
export interface ExtensionTable {
  name: string;
  columns: { name: string; type: string; notNull: boolean; default: string | null }[];
  primaryKey: string[];
  /** `pg_get_indexdef` of each index other than the key's. */
  indexes: string[];
  /** `pg_get_constraintdef` of each foreign key, by its name. */
  foreignKeys: { name: string; definition: string }[];
}

export interface SchemaExportSource {
  format: typeof SCHEMA_EXPORT_FORMAT;
  schemaVersion: number | null;
  /** Every name in `core_migrations`, in the order recorded: the baseline's first. */
  migrations: string[];
  extensionTables: ExtensionTable[];
  exportedAt: string;
}

export interface SchemaExportPart {
  format: typeof SCHEMA_EXPORT_FORMAT;
  id: string;
  index: number;
  /** Rows by table: `rows` is one `jsonb` array as Postgres wrote it. */
  tables: { table: string; rows: string }[];
  last: boolean;
  /** On the last part: every table's row count. */
  counts?: Record<string, number>;
  /** On the last part: where each numbered column's sequence is (ADR 1870), read after its rows. */
  sequences?: Record<string, { value: number; called: boolean }>;
  /** On the first part: what was exported. */
  source?: SchemaExportSource;
}

export interface SchemaExportCursor {
  format: typeof SCHEMA_EXPORT_FORMAT;
  id: string;
  index: number;
  tables: string[];
  table: number;
  /** The last row's `ctid` read of `tables[table]`, or null at its start. */
  after: string | null;
  counts: Record<string, number>;
  fingerprint: string;
}

export class SchemaTransferError extends Error {
  override name = "SchemaTransferError";
}

const raw = (text: string, parameters: readonly unknown[] = []) =>
  CompiledQuery.raw(text, [...parameters]);

const IDENT = /^[a-z_][a-z0-9_]{0,62}$/;

/** A name from the catalogue or a checked file, quoted. */
function ident(name: string): string {
  if (!IDENT.test(name)) throw new SchemaTransferError(`not a plain name: ${JSON.stringify(name)}`);
  return `"${name}"`;
}

async function rows<R>(db: CrmDb, text: string, parameters: readonly unknown[] = []) {
  return (await db.query.executeQuery<R>(raw(text, parameters))).rows;
}

// --- The catalogue of the schema the handle is for --------------------------------------------------

interface TableShape {
  name: string;
  columns: string[];
  generated: string[];
}

const TABLES = `SELECT c.relname AS name,
  coalesce((SELECT jsonb_agg(a.attname::text ORDER BY a.attnum) FROM pg_catalog.pg_attribute a WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped AND a.attgenerated = ''), '[]'::jsonb) AS columns,
  coalesce((SELECT jsonb_agg(a.attname::text ORDER BY a.attnum) FROM pg_catalog.pg_attribute a WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped AND a.attgenerated <> ''), '[]'::jsonb) AS generated
  FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = current_schema() AND c.relkind = 'r'
  ORDER BY c.relname COLLATE "C"`;

async function tablesOf(db: CrmDb): Promise<TableShape[]> {
  return rows<TableShape>(db, TABLES);
}

/** What a part checks has not changed since the first: every table and its columns. */
async function fingerprintOf(tables: readonly TableShape[]): Promise<string> {
  const text = JSON.stringify(tables.map((t) => [t.name, t.columns, t.generated]));
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  );
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Tables an export carries rows of: all but the bookkeeping the import makes itself. */
function carried(name: string): boolean {
  return name !== "core_migrations" && !name.startsWith(IMPORT_STATE_TABLE);
}

const EXTENSION_COLUMNS = `SELECT c.relname AS table, a.attname AS name,
  pg_catalog.format_type(a.atttypid, a.atttypmod) AS type, a.attnotnull AS not_null,
  pg_catalog.pg_get_expr(d.adbin, d.adrelid) AS default
  FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
  LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
  WHERE n.nspname = current_schema() AND c.relkind = 'r' AND c.relname LIKE 'x\\_%'
  ORDER BY c.relname COLLATE "C", a.attnum`;

const EXTENSION_CONSTRAINTS = `SELECT c.relname AS table, k.conname AS name, k.contype AS kind,
  pg_catalog.pg_get_constraintdef(k.oid) AS definition,
  (SELECT jsonb_agg(a.attname::text ORDER BY u.ord) FROM unnest(k.conkey) WITH ORDINALITY u(attnum, ord) JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum = u.attnum) AS columns
  FROM pg_catalog.pg_constraint k JOIN pg_catalog.pg_class c ON c.oid = k.conrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = current_schema() AND c.relname LIKE 'x\\_%' AND k.contype IN ('p', 'f')
  ORDER BY c.relname COLLATE "C", k.conname COLLATE "C"`;

const EXTENSION_INDEXES = `SELECT c.relname AS table, pg_catalog.pg_get_indexdef(i.indexrelid) AS definition
  FROM pg_catalog.pg_index i JOIN pg_catalog.pg_class c ON c.oid = i.indrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = current_schema() AND c.relname LIKE 'x\\_%' AND NOT i.indisprimary
  AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint k WHERE k.conindid = i.indexrelid)
  ORDER BY c.relname COLLATE "C", 2`;

/** The sequences the numbered columns of extension tables own (ADR 1870). */
const EXTENSION_SEQUENCES = `SELECT s.relname AS name
  FROM pg_catalog.pg_class s JOIN pg_catalog.pg_namespace n ON n.oid = s.relnamespace
  JOIN pg_catalog.pg_depend d ON d.objid = s.oid AND d.classid = 'pg_catalog.pg_class'::regclass AND d.deptype = 'a'
  JOIN pg_catalog.pg_class c ON c.oid = d.refobjid
  WHERE n.nspname = current_schema() AND s.relkind = 'S' AND c.relname LIKE 'x\\_%'
  ORDER BY s.relname COLLATE "C"`;

async function sequencesOf(db: CrmDb): Promise<string[]> {
  return (await rows<{ name: string }>(db, EXTENSION_SEQUENCES)).map((s) => s.name);
}

/** The extension tables (`x_*`) of the schema, as an export carries them. */
async function extensionTablesOf(db: CrmDb): Promise<ExtensionTable[]> {
  const [columns, constraints, indexes] = await Promise.all([
    rows<{ table: string; name: string; type: string; not_null: boolean; default: string | null }>(
      db,
      EXTENSION_COLUMNS,
    ),
    rows<{ table: string; name: string; kind: string; definition: string; columns: string[] }>(
      db,
      EXTENSION_CONSTRAINTS,
    ),
    rows<{ table: string; definition: string }>(db, EXTENSION_INDEXES),
  ]);
  const byName = new Map<string, ExtensionTable>();
  const tableOf = (name: string): ExtensionTable => {
    let table = byName.get(name);
    if (!table) {
      table = { name, columns: [], primaryKey: [], indexes: [], foreignKeys: [] };
      byName.set(name, table);
    }
    return table;
  };
  for (const c of columns) {
    tableOf(c.table).columns.push({
      name: c.name,
      type: c.type,
      notNull: c.not_null,
      default: c.default,
    });
  }
  for (const k of constraints) {
    if (k.kind === "p") tableOf(k.table).primaryKey = k.columns;
    else tableOf(k.table).foreignKeys.push({ name: k.name, definition: k.definition });
  }
  for (const i of indexes) tableOf(i.table).indexes.push(i.definition);
  return [...byName.values()];
}

// --- Export -----------------------------------------------------------------------------------------

const PAGE = (table: string, where: string) =>
  `SELECT count(*)::bigint AS n, coalesce(jsonb_agg(r.j ORDER BY r.at), '[]'::jsonb)::text AS rows, max(r.at)::text AS last
  FROM (SELECT t.ctid AS at, to_jsonb(t) - $2::text[] AS j FROM ${ident(table)} t
  WHERE ($1::text IS NULL OR t.ctid > $1::tid)${where} ORDER BY t.ctid LIMIT $3) r`;

/**
 * The next part of an export of the schema `db` is for: from the start with no cursor, else from
 * where `cursor` says. Returns the part and the cursor for the next, null after the last.
 */
export async function exportSchemaPart(
  db: CrmDb,
  cursor: SchemaExportCursor | null,
  options: { partBytes?: number; pageRows?: number } = {},
): Promise<{ part: SchemaExportPart; next: SchemaExportCursor | null }> {
  const partBytes = options.partBytes ?? SCHEMA_PART_BYTES;
  const pageRows = options.pageRows ?? SCHEMA_PAGE_ROWS;
  const shapes = await tablesOf(db);
  const fingerprint = await fingerprintOf(shapes);
  const byName = new Map(shapes.map((t) => [t.name, t]));
  let at: SchemaExportCursor;
  let source: SchemaExportSource | undefined;
  if (cursor) {
    if (cursor.format !== SCHEMA_EXPORT_FORMAT)
      throw new SchemaTransferError("not this format's cursor");
    if (cursor.fingerprint !== fingerprint) {
      throw new SchemaTransferError("the schema changed during the export: start it again");
    }
    at = { ...cursor, counts: { ...cursor.counts } };
  } else {
    const tables = shapes.map((t) => t.name).filter(carried);
    at = {
      format: SCHEMA_EXPORT_FORMAT,
      id: crypto.randomUUID(),
      index: 0,
      tables,
      table: 0,
      after: null,
      counts: Object.fromEntries(tables.map((t) => [t, 0])),
      fingerprint,
    };
    const version = await rows<{ value: string }>(
      db,
      "SELECT value FROM core_meta WHERE key = 'schema_version'",
    );
    const migrations = byName.has("core_migrations")
      ? (await rows<{ name: string }>(db, "SELECT name FROM core_migrations ORDER BY id")).map(
          (r) => r.name,
        )
      : [];
    source = {
      format: SCHEMA_EXPORT_FORMAT,
      schemaVersion: version[0] ? Number(version[0].value) : null,
      migrations,
      extensionTables: await extensionTablesOf(db),
      exportedAt: new Date().toISOString(),
    };
  }
  const part: SchemaExportPart = {
    format: SCHEMA_EXPORT_FORMAT,
    id: at.id,
    index: at.index,
    tables: [],
    last: false,
    ...(source ? { source } : {}),
  };
  let bytes = 0;
  while (at.table < at.tables.length && bytes < partBytes) {
    const name = at.tables[at.table] as string;
    const shape = byName.get(name);
    if (!shape) throw new SchemaTransferError(`${name} is gone: the schema changed`);
    const where =
      name === "core_meta"
        ? ` AND t.key NOT IN (${NOT_CARRIED_META.map((k) => `'${k}'`).join(", ")})`
        : "";
    const [page] = await rows<{ n: number; rows: string; last: string | null }>(
      db,
      PAGE(name, where),
      [at.after, shape.generated, pageRows],
    );
    const n = Number(page?.n ?? 0);
    if (n > 0 && page) {
      part.tables.push({ table: name, rows: page.rows });
      bytes += page.rows.length;
      at.counts[name] = (at.counts[name] ?? 0) + n;
    }
    if (n < pageRows) {
      at.table += 1;
      at.after = null;
    } else {
      at.after = page?.last ?? null;
    }
  }
  if (at.table >= at.tables.length) {
    part.last = true;
    part.counts = at.counts;
    part.sequences = {};
    for (const name of await sequencesOf(db)) {
      const [state] = await rows<{ value: string; called: boolean }>(
        db,
        `SELECT last_value::text AS value, is_called AS called FROM ${ident(name)}`,
      );
      if (state) part.sequences[name] = { value: Number(state.value), called: state.called };
    }
    return { part, next: null };
  }
  return { part, next: { ...at, index: at.index + 1 } };
}

// --- Import -----------------------------------------------------------------------------------------

/** What an import's part did: applied, or skipped as in already; done after the last. */
export interface SchemaImportStep {
  applied: boolean;
  done: boolean;
}

const TYPE =
  /^(text|bigint|integer|smallint|boolean|date|time without time zone|timestamp with time zone|jsonb|double precision|real|bytea|numeric(\(\d{1,3}(,\d{1,3})?\))?)$/;
const DEFAULT =
  /^('([^'\\]|'')*'(::(text|jsonb|date|bigint|integer|boolean|numeric|double precision|timestamp with time zone|time without time zone))?|-?\d+(\.\d+)?|\(-?\d+(\.\d+)?\)(::(bigint|integer|numeric|double precision))?|true|false|now\(\)|CURRENT_TIMESTAMP|NULL)$/;
/** A numbered column's default: a plain prefix and the next of the sequence named (ADR 1870). */
const NUMBERED =
  /^\('(?:[^'\\]|'')*'::text \|\| \(?nextval\('(x_[a-z0-9_]{1,61})'::regclass\)\)?(?:::text)?\)$/;
const INDEX_COLUMN = '"?[a-z_][a-z0-9_]{0,62}"?( (ASC|DESC))?( NULLS (FIRST|LAST))?';
const WHERE_TOKEN =
  /^(\s+|"?[a-z_][a-z0-9_]{0,62}"?|IS|NOT|NULL|AND|OR|=|<>|\(|\)|true|false|-?\d+|'[a-z0-9_ .-]*'(::text)?)/i;
const FOREIGN_KEY =
  /^FOREIGN KEY \(("?[a-z_][a-z0-9_]*"?)(, "?[a-z_][a-z0-9_]*"?)*\) REFERENCES "?[a-z_][a-z0-9_]*"?\(("?[a-z_][a-z0-9_]*"?)(, "?[a-z_][a-z0-9_]*"?)*\)( ON (DELETE|UPDATE) (CASCADE|SET NULL|RESTRICT|NO ACTION))*$/;

/** A partial index's condition: names, IS [NOT] NULL, comparisons of literals, AND, OR. */
function plainCondition(text: string): boolean {
  let rest = text;
  while (rest.length) {
    const found = WHERE_TOKEN.exec(rest);
    if (!found || found[0].length === 0) return false;
    rest = rest.slice(found[0].length);
  }
  return true;
}

/** What is wrong with an extension table an import is given, or null. */
export function extensionTableProblem(table: ExtensionTable): string | null {
  if (!/^x_[a-z0-9_]{1,60}$/.test(table.name))
    return `${table.name}: not an extension table's name`;
  if (!Array.isArray(table.columns) || table.columns.length === 0)
    return `${table.name}: no columns`;
  for (const c of table.columns) {
    if (!IDENT.test(c.name)) return `${table.name}: a column's name`;
    if (!TYPE.test(c.type)) return `${table.name}.${c.name}: type ${c.type} is not carried`;
    const numbered = c.type === "text" && c.default !== null && NUMBERED.test(c.default);
    if (c.default !== null && !numbered && !DEFAULT.test(c.default)) {
      return `${table.name}.${c.name}: default ${c.default} is not carried`;
    }
  }
  const names = new Set(table.columns.map((c) => c.name));
  if (!table.primaryKey.every((c) => names.has(c))) return `${table.name}: its key names no column`;
  const index = new RegExp(
    `^CREATE (UNIQUE )?INDEX "?[a-z_][a-z0-9_]{0,62}"? ON [a-z_][a-z0-9_]*\\."?${table.name}"? USING btree \\(${INDEX_COLUMN}(, ${INDEX_COLUMN})*\\)( WHERE (.+))?$`,
  );
  for (const definition of table.indexes) {
    const found = index.exec(definition);
    if (!found) return `${table.name}: index ${definition} is not carried`;
    const condition = found.at(-1);
    if (condition !== undefined && !plainCondition(condition)) {
      return `${table.name}: index condition ${condition} is not carried`;
    }
  }
  for (const fk of table.foreignKeys) {
    if (!IDENT.test(fk.name) || !FOREIGN_KEY.test(fk.definition)) {
      return `${table.name}: foreign key ${fk.definition} is not carried`;
    }
  }
  return null;
}

function extensionTableStatements(table: ExtensionTable): CompiledQuery[] {
  const columns = table.columns.map(
    (c) =>
      `${ident(c.name)} ${c.type}${c.type === "text" ? ' COLLATE "C"' : ""}${c.notNull ? " NOT NULL" : ""}${c.default !== null ? ` DEFAULT ${c.default}` : ""}`,
  );
  if (table.primaryKey.length) {
    columns.push(`PRIMARY KEY (${table.primaryKey.map(ident).join(", ")})`);
  }
  const numbered = table.columns.flatMap((c) => {
    const sequence = c.default === null ? undefined : NUMBERED.exec(c.default)?.[1];
    return sequence ? [{ column: c.name, sequence }] : [];
  });
  return [
    ...numbered.map((n) => raw(`CREATE SEQUENCE ${ident(n.sequence)}`)),
    raw(`CREATE TABLE ${ident(table.name)} (${columns.join(", ")})`),
    ...numbered.map((n) =>
      raw(`ALTER SEQUENCE ${ident(n.sequence)} OWNED BY ${ident(table.name)}.${ident(n.column)}`),
    ),
    // An index's table is named by its own schema in the definition: made on the new one's.
    ...table.indexes.map((definition) => raw(definition.replace(/ ON [a-z_][a-z0-9_]*\./, " ON "))),
    ...table.foreignKeys.map((fk) =>
      raw(`ALTER TABLE ${ident(table.name)} ADD CONSTRAINT ${ident(fk.name)} ${fk.definition}`),
    ),
  ];
}

function partProblem(part: unknown): string | null {
  const p = part as Partial<SchemaExportPart> | null;
  if (!p || typeof p !== "object") return "a part is an object";
  if (p.format !== SCHEMA_EXPORT_FORMAT) return `a part is ${SCHEMA_EXPORT_FORMAT}`;
  if (typeof p.id !== "string" || !/^[0-9a-f-]{36}$/.test(p.id)) return "a part's id";
  if (!Number.isInteger(p.index) || (p.index as number) < 0) return "a part's index";
  if (typeof p.last !== "boolean") return "a part's last";
  if (!Array.isArray(p.tables)) return "a part's tables";
  for (const t of p.tables) {
    if (!t || typeof t.table !== "string" || !IDENT.test(t.table) || typeof t.rows !== "string") {
      return "a part's rows are { table, rows }";
    }
  }
  if (p.last) {
    if (!p.counts || typeof p.counts !== "object") return "the last part has the counts";
    for (const [table, n] of Object.entries(p.counts)) {
      if (!IDENT.test(table) || !Number.isInteger(n) || n < 0) return "a part's counts";
    }
    for (const at of Object.values(p.sequences ?? {})) {
      if (!Number.isSafeInteger(at?.value) || typeof at.called !== "boolean") {
        return "a part's sequences";
      }
    }
  }
  if (p.index === 0) {
    const s = p.source;
    if (!s || s.format !== SCHEMA_EXPORT_FORMAT || !Array.isArray(s.migrations)) {
      return "the first part says what was exported";
    }
    if (!s.migrations.every((m) => typeof m === "string" && /^\d{4}_[\w.-]+$/.test(m))) {
      return "the export's migrations";
    }
    if (!Array.isArray(s.extensionTables)) return "the export's extension tables";
  }
  return null;
}

const DROP_FOREIGN_KEYS = `DO $$ DECLARE r record; BEGIN
  INSERT INTO _cos_import_keys (tbl, name, definition)
    SELECT c.relname, k.conname, pg_catalog.pg_get_constraintdef(k.oid)
    FROM pg_catalog.pg_constraint k JOIN pg_catalog.pg_class c ON c.oid = k.conrelid
    WHERE c.relnamespace = current_schema()::regnamespace AND k.contype = 'f';
  FOR r IN SELECT tbl, name FROM _cos_import_keys LOOP
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', r.tbl, r.name);
  END LOOP;
END $$`;

const SET_TRIGGERS = (on: boolean) => `DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT relname FROM pg_catalog.pg_class WHERE relnamespace = current_schema()::regnamespace AND relkind = 'r' AND relname NOT LIKE '\\_cos\\_import%' LOOP
    EXECUTE format('ALTER TABLE %I ${on ? "ENABLE" : "DISABLE"} TRIGGER USER', r.relname);
  END LOOP;
END $$`;

const EMPTY_TABLES = `DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT relname FROM pg_catalog.pg_class WHERE relnamespace = current_schema()::regnamespace AND relkind = 'r' AND relname NOT LIKE '\\_cos\\_import%' AND relname <> 'core_migrations' LOOP
    EXECUTE format('DELETE FROM %I', r.relname);
  END LOOP;
END $$`;

const RESTORE_FOREIGN_KEYS = `DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT tbl, name, definition FROM _cos_import_keys LOOP
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I %s', r.tbl, r.name, r.definition);
  END LOOP;
END $$`;

const MOVE_IDENTITIES = `DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT c.relname, a.attname FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
    WHERE c.relnamespace = current_schema()::regnamespace AND c.relkind = 'r' AND a.attidentity <> '' LOOP
    EXECUTE format('SELECT setval(pg_get_serial_sequence(%L, %L), coalesce((SELECT max(%I) FROM %I), 0) + 1, false)', quote_ident(r.relname), r.attname, r.attname, r.relname);
  END LOOP;
END $$`;

function insertRows(shape: TableShape, rowsText: string): CompiledQuery {
  const columns = shape.columns.map(ident).join(", ");
  return raw(
    `INSERT INTO ${ident(shape.name)} (${columns}) OVERRIDING SYSTEM VALUE SELECT ${columns} FROM jsonb_populate_recordset(NULL::${ident(shape.name)}, $1::jsonb)`,
    [rowsText],
  );
}

/** Every table's count against the export's, in the last part's transaction. */
function checkCounts(tables: readonly TableShape[], counts: Record<string, number>): CompiledQuery {
  const checks = tables
    .filter((t) => carried(t.name))
    .map((t) => {
      const expected = counts[t.name] ?? 0;
      const where =
        t.name === "core_meta"
          ? ` WHERE key NOT IN (${NOT_CARRIED_META.map((k) => `'${k}'`).join(", ")})`
          : "";
      return `IF (SELECT count(*) FROM ${ident(t.name)}${where}) <> ${expected} THEN RAISE EXCEPTION 'import_count_differs: ${t.name}'; END IF;`;
    });
  return raw(`DO $$ BEGIN ${checks.join(" ")} END $$`);
}

/**
 * Imports one part of an export into `client`'s schema on `connection` (see the head of the file).
 * Parts are given in order; one given again is skipped. The schema is made by part 0 and must not be
 * there before it.
 */
export async function importSchemaPart(
  connection: PostgresConnection,
  client: ClientId | string,
  part: SchemaExportPart,
  options: {
    baseline: PostgresBaseline;
    migrations: readonly PostgresMigration[];
    prefix?: string;
  },
): Promise<SchemaImportStep> {
  const problem = partProblem(part);
  if (problem) throw new SchemaTransferError(`not a part of an export: ${problem}`);
  const schema = clientSchemaName(client, options.prefix);
  const db = createPostgresCrmDb({ connection, schema });
  const [there] = await rows<{ schema: boolean; state: boolean }>(
    db,
    "SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname = $1) AS schema, to_regclass('_cos_import') IS NOT NULL AS state",
    [schema],
  );
  if (!there?.schema) {
    if (part.index !== 0) throw new SchemaTransferError("an import starts at part 0");
    // The schema, in a transaction of its own: a part's rows are inserted by the columns its
    // tables have, read once they are made. A failure after it leaves the schema with part 0 due.
    await db.batch(schemaFor(schema, part, options));
  } else if (!there.state) {
    const [finished] = await rows<{ value: string }>(
      db,
      "SELECT value FROM core_meta WHERE key = $1",
      [IMPORTED_EXPORT_KEY],
    ).catch(() => []);
    if (finished?.value === part.id) return { applied: false, done: true };
    throw new SchemaTransferError(
      `the client has a schema already (${schema}): an import is into a client with none`,
    );
  }
  const [state] = await rows<{ id: string; next: number }>(db, "SELECT id, next FROM _cos_import");
  if (state?.id !== part.id) throw new SchemaTransferError("another import is under way here");
  if (part.index < state.next) return { applied: false, done: false };
  if (part.index > state.next) {
    throw new SchemaTransferError(`part ${state.next} is due, not ${part.index}`);
  }
  const tables = await tablesOf(db);
  const byName = new Map(tables.map((t) => [t.name, t]));
  const statements: CompiledQuery[] = [];
  for (const { table, rows: text } of part.tables) {
    const shape = byName.get(table);
    if (!shape || !carried(table)) throw new SchemaTransferError(`${table} is not this schema's`);
    statements.push(insertRows(shape, text));
  }
  statements.push(raw("UPDATE _cos_import SET next = $1", [part.index + 1]));
  if (part.last) {
    // Never worked out from the rows: a number whose record was deleted is not given again.
    const numbering = (await sequencesOf(db)).map((name) => {
      const at = part.sequences?.[name];
      if (!at) throw new SchemaTransferError(`the export does not say where ${name} is`);
      return raw("SELECT setval($1::regclass, $2::bigint, $3::boolean)", [
        name,
        at.value,
        at.called,
      ]);
    });
    statements.push(
      raw(RESTORE_FOREIGN_KEYS),
      raw(SET_TRIGGERS(true)),
      raw(MOVE_IDENTITIES),
      ...numbering,
      checkCounts(tables, part.counts ?? {}),
      raw("DROP TABLE _cos_import"),
      raw("DROP TABLE _cos_import_keys"),
      raw(
        "INSERT INTO core_meta (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        [IMPORTED_EXPORT_KEY, part.id],
      ),
    );
  }
  await db.batch(statements);
  return { applied: true, done: part.last };
}

/** Part 0's statements: the schema from the baseline, the export's migrations and extension tables. */
function schemaFor(
  schema: string,
  part: SchemaExportPart,
  options: { baseline: PostgresBaseline; migrations: readonly PostgresMigration[] },
): CompiledQuery[] {
  const source = part.source as SchemaExportSource;
  const own = baselineMigrationName(options.baseline.version);
  const recorded = source.migrations;
  if (recorded[0] !== own) {
    throw new SchemaTransferError(
      `the export was made on ${recorded[0] ?? "no baseline"}; this code makes ${own}: import it with the release that exported it`,
    );
  }
  const byName = new Map(options.migrations.map((m) => [m.name, m]));
  const after: PostgresMigration[] = [];
  for (const name of recorded.slice(1)) {
    const migration = byName.get(name);
    if (!migration) throw new SchemaTransferError(`this code does not have migration ${name}`);
    after.push(migration);
  }
  for (const table of source.extensionTables) {
    const problem = extensionTableProblem(table);
    if (problem) throw new SchemaTransferError(problem);
  }
  return [
    raw(`CREATE SCHEMA "${schema}"`),
    ...options.baseline.statements.map((s) => raw(s)),
    raw(POSTGRES_MIGRATIONS_TABLE_SQL),
    raw("INSERT INTO core_migrations (name) VALUES ($1)", [own]),
    ...after.flatMap((m) => [
      ...m.queries.map((q) => raw(q)),
      raw("INSERT INTO core_migrations (name) VALUES ($1)", [m.name]),
    ]),
    ...source.extensionTables.flatMap(extensionTableStatements),
    raw('CREATE TABLE _cos_import (id text COLLATE "C" PRIMARY KEY, next bigint NOT NULL)'),
    raw(
      'CREATE TABLE _cos_import_keys (tbl text COLLATE "C" NOT NULL, name text COLLATE "C" NOT NULL, definition text NOT NULL)',
    ),
    raw("INSERT INTO _cos_import (id, next) VALUES ($1, 0)", [part.id]),
    raw(DROP_FOREIGN_KEYS),
    raw(SET_TRIGGERS(false)),
    raw(EMPTY_TABLES),
    // The role query SQL runs as, as `createClientSchema` makes it (query-sql.ts).
    ...queryReaderStatements(schema).map((statement) => raw(statement)),
  ];
}
