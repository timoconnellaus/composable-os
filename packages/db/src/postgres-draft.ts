// The builder's preview copy on Postgres (stage 67 step 11; ADR 1091 on D1): a client's draft is a
// second schema, `d_<client id>`, made as a copy of the client's schema inside Postgres, in one
// unit, holding the client's lock so no write of the client lands while it is read.
//
// A client has one preview copy (on D1 one `draft:<client>` object, `copyObjectName`), so the
// copy's schema is named by the client, not by a draft: the spec's `d_<draft id>` is this.
//
// How a copy is made (`copyClientSchema`):
// 1. **The catalogue is read** from the client's schema in one read unit (one statement, so one
//    snapshot), with the path at the client's schema, so every definition Postgres prints
//    (`pg_get_expr`, `pg_get_constraintdef`, `pg_get_viewdef`, `pg_get_triggerdef`) names the
//    schema's own objects unqualified. Run in the draft's handle, whose path is the draft's schema,
//    those names resolve to the copy's objects, never the client's. The two that always qualify
//    (a function's header, an index's table) are rewritten.
// 2. **One batch** in the draft schema's handle (its own lock first, as every batch), then:
//    the client's lock (`schemaLockStatement`, the same lock every write of the client takes, so
//    the copy waits for a write in progress and every write after waits for the copy); a check
//    that the client's catalogue is still the one read (a migration or an extension's change in
//    between fails it with 40001, and the copy is read again); the old copy dropped (a copy that
//    is there is replaced, as a D1 fill empties the copy first); the schema; functions (bodies
//    not checked until used, as pg_dump makes them); free-standing sequences; tables (columns,
//    types, collations, defaults, identity, generated columns); the rows (`INSERT … OVERRIDING
//    SYSTEM VALUE SELECT` of every column but a generated one, which the copy computes again);
//    keys, uniques, exclusions and checks; indexes; each sequence set to the client's value;
//    foreign keys; views, in the order they use each other; triggers last, so none fires while
//    the rows are copied. All or nothing: a failure anywhere leaves no copy (or the old one).
//
// What it does not copy: comments, privileges and owners (one role owns every schema), column
// statistics targets, storage and compression settings, a view's column defaults. What it refuses
// (it throws before writing anything): a type of the schema's own (enum, domain, range, composite),
// a partitioned or foreign table, a materialized view, inheritance, row-level policies and rules.
// The baseline, an extension's `x_*` tables and its `rec_*` views have none of these.
//
// Exported as `@composable-os/db/postgres-draft`.
import { CompiledQuery } from "kysely";
import type { CrmDb } from "./handle.ts";
import {
  assertSchemaName,
  createPostgresCrmDb,
  type PostgresConnection,
  schemaLockStatement,
} from "./postgres.ts";
import { clientSchemaName } from "./postgres-fleet.ts";
import {
  dropQueryReaderStatements,
  QUERY_FUNCTION,
  queryReaderGrants,
  queryReaderStatements,
} from "./query-sql.ts";
import type { ClientId } from "./registry.ts";

/** The first part of every preview copy's schema name: `d_<client id>`. */
export const DRAFT_SCHEMA_PREFIX = "d";

export interface DraftSchemaOptions {
  /** The client's schema's prefix (tests; a deployment's is `c`). */
  prefix?: string;
  /** The copy's schema's prefix (tests, which share one database with other runs; else `d`). */
  draftPrefix?: string;
}

/**
 * The schema of a client's preview copy: `d_` and its id with hyphens as underscores. Only a valid
 * client id is accepted, as for `clientSchemaName`; keyed by the client, which has one copy.
 */
export function draftSchemaName(
  client: ClientId | string,
  draftPrefix = DRAFT_SCHEMA_PREFIX,
): string {
  return clientSchemaName(client, draftPrefix);
}

/**
 * The schema of the preview copy of a schema that is no fleet client's: a single-client
 * deployment's (`COS_SCHEMA`, `host`), or a test file's own. `d_` and its name, beside it in the
 * same database; a fleet's copies are `draftSchemaName`'s.
 */
export function singleClientDraftSchema(schema: string): string {
  return assertSchemaName(`${DRAFT_SCHEMA_PREFIX}_${assertSchemaName(schema)}`);
}

function schemasOf(client: ClientId | string, options: DraftSchemaOptions) {
  const source = clientSchemaName(client, options.prefix);
  const draft = draftSchemaName(client, options.draftPrefix);
  if (source === draft) throw new RangeError("a copy's schema cannot be its client's");
  return { source, draft };
}

/** The handle for a client's preview copy: the draft scope's `DB` on a fleet on Postgres. */
export function draftDatabase(
  connection: PostgresConnection,
  client: ClientId | string,
  options: DraftSchemaOptions = {},
): CrmDb {
  return createPostgresCrmDb({ connection, schema: schemasOf(client, options).draft });
}

/** Throws a client's preview copy away (holding the copy's lock); nothing when there is none. */
export function dropDraftSchema(
  connection: PostgresConnection,
  client: ClientId | string,
  options: DraftSchemaOptions = {},
): Promise<void> {
  return dropSchemaCopy(connection, schemasOf(client, options).draft);
}

/**
 * Throws the copy in schema `draft` away, by its name (`dropDraftSchema` names a client's): core's
 * tests, whose live schema is no client's, copy theirs to a schema beside it.
 */
export async function dropSchemaCopy(connection: PostgresConnection, draft: string): Promise<void> {
  assertSchemaName(draft);
  const reader = dropQueryReaderStatements(draft);
  await createPostgresCrmDb({ connection, schema: draft }).batch([
    CompiledQuery.raw(reader.before),
    CompiledQuery.raw(`DROP SCHEMA IF EXISTS "${draft}" CASCADE`),
    CompiledQuery.raw(reader.after),
  ]);
}

// --- The catalogue -----------------------------------------------------------------------------

interface SequenceOptions {
  name: string;
  type: string;
  start: string;
  increment: string;
  min: string;
  max: string;
  cache: string;
  cycle: boolean;
}

interface CatalogueColumn {
  name: string;
  type: string;
  notNull: boolean;
  /** `a` always, `d` by default, empty for none. */
  identity: string;
  /** `s` stored (`v` virtual, Postgres 18), empty for none. */
  generated: string;
  /** The default, or a generated column's expression. */
  expression: string | null;
  collation: string | null;
  /** An identity column's sequence: its name in the client's schema and its options. */
  sequence: SequenceOptions | null;
}

interface CatalogueTable {
  name: string;
  unlogged: boolean;
  options: string[] | null;
  columns: CatalogueColumn[];
  constraints: { name: string; type: string; definition: string }[] | null;
  indexes: string[] | null;
}

interface CatalogueView {
  name: string;
  definition: string;
  options: string[] | null;
  uses: string[] | null;
}

interface Catalogue {
  found: boolean;
  fingerprint: string;
  unsupported: string[];
  functions: string[];
  sequences: (SequenceOptions & { ownedBy: { table: string; column: string } | null })[];
  tables: CatalogueTable[];
  views: CatalogueView[];
  triggers: { table: string; name: string; definition: string; enabled: string }[];
}

/**
 * What the copy checks is unchanged under the client's lock: every relation, column, default,
 * constraint, function, trigger and type of the schema, by oid and name (an object dropped and
 * made again has a new oid). Path-independent, since it runs with the path at the copy. `ns` is
 * an expression for the schema's oid.
 */
const fingerprintOf = (ns: string) =>
  `(SELECT pg_catalog.md5(coalesce(pg_catalog.string_agg(x, ' | ' ORDER BY x), '')) FROM (
    SELECT 'r ' || c.oid || ' ' || c.relname || ' ' || c.relkind::text AS x
      FROM pg_catalog.pg_class c WHERE c.relnamespace = ${ns}
    UNION ALL
    SELECT 'a ' || c.oid || ' ' || a.attnum || ' ' || a.attname || ' ' || a.atttypid || ' ' || a.atttypmod
           || ' ' || a.attnotnull || ' ' || a.attidentity::text || ' ' || a.attgenerated::text || ' ' || coalesce(d.oid::text, '')
      FROM pg_catalog.pg_attribute a
      JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
      LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
     WHERE c.relnamespace = ${ns} AND a.attnum > 0 AND NOT a.attisdropped
    UNION ALL
    SELECT 'k ' || k.oid || ' ' || k.conname FROM pg_catalog.pg_constraint k WHERE k.connamespace = ${ns}
    UNION ALL
    SELECT 'f ' || p.oid || ' ' || p.proname || ' ' || pg_catalog.md5(coalesce(p.prosrc, ''))
      FROM pg_catalog.pg_proc p WHERE p.pronamespace = ${ns}
    UNION ALL
    SELECT 't ' || t.oid || ' ' || t.tgname || ' ' || t.tgenabled::text
      FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid
     WHERE c.relnamespace = ${ns} AND NOT t.tgisinternal
    UNION ALL
    SELECT 'y ' || y.oid || ' ' || y.typname FROM pg_catalog.pg_type y WHERE y.typnamespace = ${ns}
  ) parts)`;

const NS = "(SELECT oid FROM pg_catalog.pg_namespace WHERE nspname = $1)";

/** A sequence's options as the catalogue holds them (as text: a bigint past 2^53 is no number). */
const sequenceOptions = (s: string, c: string) =>
  `jsonb_build_object('name', ${c}.relname, 'type', pg_catalog.format_type(${s}.seqtypid, NULL),
    'start', ${s}.seqstart::text, 'increment', ${s}.seqincrement::text, 'min', ${s}.seqmin::text,
    'max', ${s}.seqmax::text, 'cache', ${s}.seqcache::text, 'cycle', ${s}.seqcycle)`;

/** The client's schema's catalogue as one statement (one snapshot), read with the path at it. */
const CATALOGUE = `SELECT
  EXISTS (SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname = $1) AS found,
  ${fingerprintOf(NS)} AS fingerprint,
  (SELECT coalesce(jsonb_agg(u ORDER BY u), '[]'::jsonb) FROM (
     SELECT CASE c.relkind WHEN 'p' THEN 'partitioned table ' WHEN 'f' THEN 'foreign table '
            WHEN 'm' THEN 'materialized view ' ELSE 'composite type ' END || c.relname AS u
       FROM pg_catalog.pg_class c
      WHERE c.relnamespace = ${NS} AND c.relkind IN ('p', 'f', 'm', 'c')
     UNION ALL
     SELECT 'type ' || t.typname FROM pg_catalog.pg_type t
      WHERE t.typnamespace = ${NS}
        AND (t.typtype IN ('e', 'd', 'r', 'm') OR (t.typtype = 'b' AND t.typcategory <> 'A'))
     UNION ALL
     SELECT 'policy ' || p.polname || ' on ' || c.relname
       FROM pg_catalog.pg_policy p JOIN pg_catalog.pg_class c ON c.oid = p.polrelid
      WHERE c.relnamespace = ${NS}
     UNION ALL
     SELECT 'rule ' || r.rulename || ' on ' || c.relname
       FROM pg_catalog.pg_rewrite r JOIN pg_catalog.pg_class c ON c.oid = r.ev_class
      WHERE c.relnamespace = ${NS} AND r.rulename <> '_RETURN'
     UNION ALL
     SELECT 'inheritance of ' || c.relname
       FROM pg_catalog.pg_inherits i JOIN pg_catalog.pg_class c ON c.oid = i.inhrelid
      WHERE c.relnamespace = ${NS}
  ) unsupported) AS unsupported,
  (SELECT coalesce(jsonb_agg(pg_catalog.pg_get_functiondef(p.oid) ORDER BY p.oid), '[]'::jsonb)
     FROM pg_catalog.pg_proc p
    WHERE p.pronamespace = ${NS} AND p.prokind IN ('f', 'p') AND p.proname <> '${QUERY_FUNCTION}'
      AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_depend d
        WHERE d.classid = 'pg_catalog.pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
  ) AS functions,
  (SELECT coalesce(jsonb_agg(${sequenceOptions("s", "c")} || jsonb_build_object('ownedBy',
       (SELECT jsonb_build_object('table', t.relname, 'column', a.attname)
          FROM pg_catalog.pg_depend d
          JOIN pg_catalog.pg_class t ON t.oid = d.refobjid
          JOIN pg_catalog.pg_attribute a ON a.attrelid = d.refobjid AND a.attnum = d.refobjsubid
         WHERE d.classid = 'pg_catalog.pg_class'::regclass AND d.objid = c.oid
           AND d.refclassid = 'pg_catalog.pg_class'::regclass AND d.deptype = 'a'))
     ORDER BY c.relname), '[]'::jsonb)
     FROM pg_catalog.pg_class c JOIN pg_catalog.pg_sequence s ON s.seqrelid = c.oid
    WHERE c.relnamespace = ${NS} AND c.relkind = 'S'
      AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_depend d
        WHERE d.classid = 'pg_catalog.pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'i')
  ) AS sequences,
  (SELECT coalesce(jsonb_agg(jsonb_build_object(
      'name', c.relname,
      'unlogged', c.relpersistence = 'u',
      'options', c.reloptions,
      'columns', (SELECT jsonb_agg(jsonb_build_object(
           'name', a.attname,
           'type', pg_catalog.format_type(a.atttypid, a.atttypmod),
           'notNull', a.attnotnull,
           'identity', a.attidentity::text,
           'generated', a.attgenerated::text,
           'expression', pg_catalog.pg_get_expr(ad.adbin, ad.adrelid),
           'collation', CASE WHEN a.attcollation <> 0 AND a.attcollation <> ty.typcollation
             THEN pg_catalog.quote_ident(cn.nspname) || '.' || pg_catalog.quote_ident(co.collname) END,
           'sequence', (SELECT ${sequenceOptions("s", "q")}
              FROM pg_catalog.pg_depend d
              JOIN pg_catalog.pg_sequence s ON s.seqrelid = d.objid
              JOIN pg_catalog.pg_class q ON q.oid = d.objid
             WHERE d.classid = 'pg_catalog.pg_class'::regclass AND d.refobjid = c.oid
               AND d.refobjsubid = a.attnum AND d.deptype = 'i')
         ) ORDER BY a.attnum)
         FROM pg_catalog.pg_attribute a
         JOIN pg_catalog.pg_type ty ON ty.oid = a.atttypid
         LEFT JOIN pg_catalog.pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
         LEFT JOIN pg_catalog.pg_collation co ON co.oid = a.attcollation
         LEFT JOIN pg_catalog.pg_namespace cn ON cn.oid = co.collnamespace
        WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped),
      'constraints', (SELECT jsonb_agg(jsonb_build_object('name', k.conname, 'type', k.contype::text,
           'definition', pg_catalog.pg_get_constraintdef(k.oid)) ORDER BY k.conname)
         FROM pg_catalog.pg_constraint k
        WHERE k.conrelid = c.oid AND k.contype IN ('p', 'u', 'x', 'c', 'f')),
      'indexes', (SELECT jsonb_agg(pg_catalog.pg_get_indexdef(i.indexrelid) ORDER BY i.indexrelid)
         FROM pg_catalog.pg_index i
        WHERE i.indrelid = c.oid AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint k
          WHERE k.conrelid = c.oid AND k.conindid = i.indexrelid AND k.contype IN ('p', 'u', 'x')))
    ) ORDER BY c.relname), '[]'::jsonb)
     FROM pg_catalog.pg_class c WHERE c.relnamespace = ${NS} AND c.relkind = 'r'
  ) AS tables,
  (SELECT coalesce(jsonb_agg(jsonb_build_object(
      'name', v.relname,
      'definition', pg_catalog.pg_get_viewdef(v.oid, true),
      'options', v.reloptions,
      'uses', (SELECT jsonb_agg(DISTINCT u.relname)
         FROM pg_catalog.pg_rewrite r
         JOIN pg_catalog.pg_depend d
           ON d.classid = 'pg_catalog.pg_rewrite'::regclass AND d.objid = r.oid
          AND d.refclassid = 'pg_catalog.pg_class'::regclass
         JOIN pg_catalog.pg_class u ON u.oid = d.refobjid
        WHERE r.ev_class = v.oid AND u.oid <> v.oid AND u.relkind = 'v'
          AND u.relnamespace = v.relnamespace)
    ) ORDER BY v.relname), '[]'::jsonb)
     FROM pg_catalog.pg_class v WHERE v.relnamespace = ${NS} AND v.relkind = 'v'
  ) AS views,
  (SELECT coalesce(jsonb_agg(jsonb_build_object('table', c.relname, 'name', t.tgname,
      'definition', pg_catalog.pg_get_triggerdef(t.oid, true), 'enabled', t.tgenabled::text)
      ORDER BY c.relname, t.tgname), '[]'::jsonb)
     FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid
    WHERE c.relnamespace = ${NS} AND NOT t.tgisinternal
  ) AS triggers`;

async function readCatalogue(connection: PostgresConnection, source: string): Promise<Catalogue> {
  const db = createPostgresCrmDb({ connection, schema: source });
  const result = await db.query.executeQuery<Catalogue>(CompiledQuery.raw(CATALOGUE, [source]));
  const row = result.rows[0];
  if (!row) throw new Error("the catalogue read returned no row");
  return row;
}

// --- The statements ----------------------------------------------------------------------------

/** A name quoted for Postgres (a name from the catalogue, never from input). */
const q = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** `schema` qualifying a name as Postgres prints it (assertSchemaName's names need no quotes). */
const qualified = (schema: string) => String.raw`(?:"${schema}"|${schema})\.`;

/**
 * A statement as written. Until the switch the handle numbers a raw statement's `?` as SQLite's
 * placeholders unless it has a `$N` or a `$$` already (overlap.ts); a printed definition holding
 * Postgres's `?` (jsonb's operator, a `?` in a string or in a `$function$` body) is marked so.
 */
function asWritten(sql: string): string {
  if (!sql.includes("?") || /\$\d|\$\$/.test(sql)) return sql;
  return `/* $0: written in Postgres's form */ ${sql}`;
}

const raw = (sql: string, parameters: unknown[] = []) =>
  CompiledQuery.raw(asWritten(sql), parameters);

/** A sequence's options; an identity's takes its column's type, and is refused a second (`AS`). */
function sequenceClause(s: SequenceOptions, identity = false): string {
  const cycle = s.cycle ? "CYCLE" : "NO CYCLE";
  const type = identity ? "" : `AS ${s.type} `;
  return `${type}INCREMENT BY ${s.increment} MINVALUE ${s.min} MAXVALUE ${s.max} START WITH ${s.start} CACHE ${s.cache} ${cycle}`;
}

function columnDefinition(column: CatalogueColumn): string {
  const parts = [q(column.name), column.type];
  if (column.collation) parts.push(`COLLATE ${column.collation}`);
  if (column.generated === "s" || column.generated === "v") {
    const kind = column.generated === "s" ? "STORED" : "VIRTUAL";
    parts.push(`GENERATED ALWAYS AS (${column.expression}) ${kind}`);
  } else if (column.identity === "a" || column.identity === "d") {
    const how = column.identity === "a" ? "ALWAYS" : "BY DEFAULT";
    const options = column.sequence ? ` (${sequenceClause(column.sequence, true)})` : "";
    parts.push(`GENERATED ${how} AS IDENTITY${options}`);
  } else if (column.expression !== null) {
    parts.push(`DEFAULT ${column.expression}`);
  }
  if (column.notNull) parts.push("NOT NULL");
  return parts.join(" ");
}

/** Views in an order where each comes after the views it uses. */
function viewOrder(views: CatalogueView[]): CatalogueView[] {
  const byName = new Map(views.map((view) => [view.name, view]));
  const out: CatalogueView[] = [];
  const state = new Map<string, "visiting" | "done">();
  const visit = (view: CatalogueView) => {
    const seen = state.get(view.name);
    if (seen === "done") return;
    if (seen === "visiting") throw new Error(`views use each other in a cycle at ${view.name}`);
    state.set(view.name, "visiting");
    for (const used of view.uses ?? []) {
      const next = byName.get(used);
      if (next) visit(next);
    }
    state.set(view.name, "done");
    out.push(view);
  };
  for (const view of views) visit(view);
  return out;
}

/** What a copy is made of, by kind of object. */
export interface DraftCopyCounts {
  tables: number;
  views: number;
  functions: number;
  /** Identity columns' sequences and free-standing ones. */
  sequences: number;
  /** Indexes other than a key's, a unique's or an exclusion's. */
  indexes: number;
  constraints: number;
  triggers: number;
  /** Statements in the copy's batch. */
  statements: number;
}

function copyStatements(
  catalogue: Catalogue,
  source: string,
  draft: string,
): { statements: CompiledQuery[]; counts: DraftCopyCounts } {
  const s = q(source);
  const d = q(draft);
  const lock = schemaLockStatement(source);
  const sourceNs = `(SELECT oid FROM pg_catalog.pg_namespace WHERE nspname = '${source}')`;
  const out: CompiledQuery[] = [
    // The client's lock: a write of the client in progress is waited for, and every write after
    // waits for the copy's commit.
    CompiledQuery.raw(lock.sql, lock.parameters),
    // Function bodies are checked when called, as pg_dump makes them: a body names tables the
    // copy makes after its functions.
    raw("SELECT pg_catalog.set_config('check_function_bodies', 'off', true)"),
    // The catalogue copied is the one read: a change since (a migration, an extension's tables)
    // fails the copy with 40001, and it is read again.
    raw(
      `DO $copy$ BEGIN
  IF ${fingerprintOf(sourceNs)} IS DISTINCT FROM '${catalogue.fingerprint}' THEN
    RAISE EXCEPTION 'the client''s schema changed while its copy was read' USING ERRCODE = '40001';
  END IF;
END $copy$`,
    ),
    raw(`DROP SCHEMA IF EXISTS ${d} CASCADE`),
    raw(`CREATE SCHEMA ${d}`),
  ];
  const header = new RegExp(`^CREATE OR REPLACE (FUNCTION|PROCEDURE) ${qualified(source)}`);
  for (const definition of catalogue.functions) {
    if (!header.test(definition)) {
      throw new Error(`a function's definition not as expected: ${definition.slice(0, 80)}`);
    }
    out.push(raw(definition.replace(header, "CREATE $1 ")));
  }
  for (const sequence of catalogue.sequences) {
    out.push(raw(`CREATE SEQUENCE ${d}.${q(sequence.name)} ${sequenceClause(sequence)}`));
  }
  for (const table of catalogue.tables) {
    const t = `${d}.${q(table.name)}`;
    const columns = table.columns.map(columnDefinition).join(", ");
    const options = table.options?.length ? ` WITH (${table.options.join(", ")})` : "";
    const unlogged = table.unlogged ? "UNLOGGED " : "";
    out.push(raw(`CREATE ${unlogged}TABLE ${t} (${columns})${options}`));
    const stored = table.columns.filter((c) => c.generated === "").map((c) => q(c.name));
    if (stored.length > 0) {
      const list = stored.join(", ");
      out.push(
        raw(
          `INSERT INTO ${t} (${list}) OVERRIDING SYSTEM VALUE SELECT ${list} FROM ${s}.${q(table.name)}`,
        ),
      );
    }
  }
  let constraints = 0;
  let indexes = 0;
  const indexOn = new RegExp(` ON (ONLY )?${qualified(source)}`);
  for (const table of catalogue.tables) {
    const t = `${d}.${q(table.name)}`;
    for (const constraint of table.constraints ?? []) {
      if (constraint.type === "f") continue;
      constraints += 1;
      out.push(
        raw(`ALTER TABLE ${t} ADD CONSTRAINT ${q(constraint.name)} ${constraint.definition}`),
      );
    }
    for (const index of table.indexes ?? []) {
      if (!indexOn.test(index)) {
        throw new Error(`an index's definition not as expected: ${index.slice(0, 80)}`);
      }
      indexes += 1;
      out.push(raw(index.replace(indexOn, (_all, only?: string) => ` ON ${only ?? ""}${d}.`)));
    }
  }
  // Each sequence where the client's is, so a row added to the copy continues past copied ids.
  for (const table of catalogue.tables) {
    for (const column of table.columns) {
      if (!column.sequence) continue;
      out.push(
        raw(
          `SELECT pg_catalog.setval(pg_catalog.pg_get_serial_sequence($1, $2), s.last_value, s.is_called) FROM ${s}.${q(column.sequence.name)} s`,
          [`${d}.${q(table.name)}`, column.name],
        ),
      );
    }
  }
  for (const sequence of catalogue.sequences) {
    const name = `${d}.${q(sequence.name)}`;
    out.push(
      raw(
        `SELECT pg_catalog.setval($1::regclass, s.last_value, s.is_called) FROM ${s}.${q(sequence.name)} s`,
        [name],
      ),
    );
    const owner = sequence.ownedBy;
    if (owner) {
      out.push(raw(`ALTER SEQUENCE ${name} OWNED BY ${d}.${q(owner.table)}.${q(owner.column)}`));
    }
  }
  for (const table of catalogue.tables) {
    for (const constraint of table.constraints ?? []) {
      if (constraint.type !== "f") continue;
      constraints += 1;
      out.push(
        raw(
          `ALTER TABLE ${d}.${q(table.name)} ADD CONSTRAINT ${q(constraint.name)} ${constraint.definition}`,
        ),
      );
    }
  }
  for (const view of viewOrder(catalogue.views)) {
    const options = view.options?.length ? ` WITH (${view.options.join(", ")})` : "";
    const definition = view.definition.trim().replace(/;$/, "");
    out.push(raw(`CREATE VIEW ${d}.${q(view.name)}${options} AS ${definition}`));
  }
  // Printed with the path at the client's schema, a trigger's table and function are unqualified.
  const triggerOn = new RegExp(` ON ${qualified(source)}`);
  const enabled: Record<string, string> = { D: "DISABLE", R: "ENABLE REPLICA", A: "ENABLE ALWAYS" };
  for (const trigger of catalogue.triggers) {
    out.push(raw(trigger.definition.replace(triggerOn, " ON ")));
    const state = enabled[trigger.enabled];
    if (state)
      out.push(raw(`ALTER TABLE ${d}.${q(trigger.table)} ${state} TRIGGER ${q(trigger.name)}`));
  }
  // The copy's own query reader (query-sql.ts), as `createClientSchema` makes the client's: the
  // preview's query SQL runs as a role that may read only the copy's rec_* views.
  // Never the client's own reader function, whose path names the client's schema.
  for (const statement of queryReaderStatements(draft)) out.push(raw(statement));
  out.push(raw(queryReaderGrants(draft)));
  return {
    statements: out,
    counts: {
      tables: catalogue.tables.length,
      views: catalogue.views.length,
      functions: catalogue.functions.length,
      sequences:
        catalogue.sequences.length +
        catalogue.tables.flatMap((t) => t.columns).filter((c) => c.sequence).length,
      indexes,
      constraints,
      triggers: catalogue.triggers.length,
      statements: out.length,
    },
  };
}

// --- The copy ----------------------------------------------------------------------------------

/** What making a copy took. */
export interface DraftCopied {
  /** The copy's schema. */
  schema: string;
  /** When the copy committed. */
  filledAt: string;
  /**
   * How long the copy's batch took, from sending it to its commit: the most a write of the client
   * waited for it (the client's lock is taken at its start and held to its commit).
   */
  heldMs: number;
  /** How long the whole copy took: the catalogue read (each attempt's) and the batch. */
  tookMs: number;
  /** How many times it was read and copied (a catalogue changed in between is read again). */
  attempts: number;
  counts: DraftCopyCounts;
}

/** How many times a copy whose client's catalogue changed under it is taken, at most. */
export const DRAFT_COPY_ATTEMPTS = 3;

/** SQLSTATE the copy's check raises when the client's catalogue changed since it was read. */
const CATALOGUE_CHANGED = "40001";

export interface CopyClientSchemaOptions extends DraftSchemaOptions {
  now?: () => number;
  /**
   * Tests only: `after`, statements run at the end of the copy's batch (one that fails shows it
   * whole); `beforeBatch`, called between an attempt's catalogue read and its batch.
   */
  testing?: { after?: string[]; beforeBatch?: (attempt: number) => Promise<void> };
}

/**
 * Makes `client`'s preview copy: its schema (`draftSchemaName`) as a copy of the client's, inside
 * Postgres, in one batch holding the client's lock. A copy that is there is replaced in the same
 * batch; a failure leaves what was there before (the old copy, or none). Throws, writing nothing,
 * when the client has no schema or its schema holds what the copy does not make.
 */
export function copyClientSchema(
  connection: PostgresConnection,
  client: ClientId | string,
  options: CopyClientSchemaOptions = {},
): Promise<DraftCopied> {
  const { source, draft } = schemasOf(client, options);
  return copySchema(connection, source, draft, options);
}

/**
 * Copies schema `source` to `draft` as `copyClientSchema` does a client's, by the schemas' names:
 * core's tests, whose live schema is no client's, copy theirs to a schema beside it.
 */
export async function copySchema(
  connection: PostgresConnection,
  source: string,
  draft: string,
  options: Pick<CopyClientSchemaOptions, "now" | "testing"> = {},
): Promise<DraftCopied> {
  if (source === draft) throw new RangeError("a copy's schema cannot be its source's");
  assertSchemaName(source);
  const now = options.now ?? Date.now;
  const db = createPostgresCrmDb({ connection, schema: assertSchemaName(draft) });
  const started = now();
  for (let attempt = 1; ; attempt += 1) {
    const catalogue = await readCatalogue(connection, source);
    if (!catalogue.found) throw new Error(`no schema ${source}: the client has nothing to copy`);
    if (catalogue.unsupported.length > 0) {
      const what = catalogue.unsupported.join(", ");
      throw new Error(`${source} holds what a preview copy does not make: ${what}`);
    }
    const { statements, counts } = copyStatements(catalogue, source, draft);
    for (const after of options.testing?.after ?? []) statements.push(raw(after));
    await options.testing?.beforeBatch?.(attempt);
    const sent = now();
    try {
      await db.batch(statements);
    } catch (error) {
      const failure = (error as { failure?: { sqlState?: string } } | null)?.failure;
      if (failure?.sqlState === CATALOGUE_CHANGED && attempt < DRAFT_COPY_ATTEMPTS) continue;
      throw error;
    }
    const done = now();
    return {
      schema: draft,
      filledAt: new Date(done).toISOString(),
      heldMs: done - sent,
      tookMs: done - started,
      attempts: attempt,
      counts: { ...counts, statements: statements.length },
    };
  }
}
