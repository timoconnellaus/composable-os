// The Postgres handle (stage 67 step 1, ADR 1101): a CrmDb over `pg` and Kysely's Postgres
// compiler, made for one client's schema. It sits beside the D1 handle (`handle.ts`) until the
// switch (stage 67, step 14); nothing outside the Postgres tests uses it yet.
//
// Every unit of work is one transaction that carries its own schema path, never a path left on a
// connection, because Hyperdrive and every production pooler hand a connection to another caller
// between transactions:
//
//   a read     BEGIN … READ ONLY · set_config(search_path, …, true) · the statement · COMMIT
//   a batch    BEGIN … READ COMMITTED · the client's lock · set_config(…) · the statements · COMMIT
//
// The client is in `pg`'s pipeline mode, so the statements of a unit go out together and the unit
// costs one round trip, not one per statement. Each statement is its own extended-protocol
// message group with its own Sync, inside the explicit transaction: when one fails, those after it
// fail with 25P02 and the COMMIT completes as a ROLLBACK, so the connection is idle again when the
// unit ends and nothing it did is kept.
//
// A failed unit throws a DatabaseError in the error normal form (database-error.ts, stage 67 step
// 2): the kind, the rule code a trigger raised, the table and a unique index's columns.

import {
  type CompiledQuery,
  type DatabaseConnection,
  type DatabaseIntrospector,
  type Dialect,
  type Driver,
  Kysely,
  type QueryResult as KyselyQueryResult,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type QueryCompiler,
} from "kysely";
import type { Pool, PoolClient, QueryConfig, QueryResult } from "pg";
import pg from "pg";
import {
  DatabaseError,
  type DatabaseFailure,
  decodePostgresError,
  indexColumnName,
  isPostgresError,
} from "./database-error.ts";
import { type CrmDb, ReadOnlyDatabaseError, reaches } from "./handle.ts";
import { overlapPlugin } from "./overlap.ts";
import type { CoreDatabase } from "./schema.ts";

/** The schema every Postgres extension is installed in, on every unit's path after the client's. */
export const EXTENSIONS_SCHEMA = "extensions";

/**
 * The schema a session's default path names (`prepareDatabase`): it holds no tables, so a statement
 * that missed setting its path finds nothing rather than another client's rows.
 */
export const EMPTY_SCHEMA = "cos_empty";

/** What the handle takes connections from: a `pg` Pool whose clients run in pipeline mode. */
export interface PostgresConnection {
  connect(): Promise<PoolClient>;
}

export interface PostgresCrmDbOptions {
  /** Where connections come from: `createPostgresPool(…)`, or any pool of pipelined clients. */
  connection: PostgresConnection;
  /** The client's schema (`c_<client id>`). Lowercase letters, digits and underscores. */
  schema: string;
  /**
   * Tests only: batches skip the client's lock, so a test can show that the lock is what makes
   * concurrent guarded batches run one at a time (stage 67, acceptance criterion 5).
   */
  testing?: { withoutLock?: boolean };
}

const SCHEMA_NAME = /^[a-z_][a-z0-9_]{0,62}$/;

/** Refuses a schema name that is not a plain lowercase identifier (it is quoted, never bound). */
export function assertSchemaName(schema: string): string {
  if (!SCHEMA_NAME.test(schema) || schema.startsWith("pg_")) {
    throw new Error(`not a schema name: ${JSON.stringify(schema)}`);
  }
  return schema;
}

/** A pool for the handle: `pg` clients in pipeline mode over a connection string. */
export function createPostgresPool(connectionString: string, options: { max?: number } = {}): Pool {
  // `pipeline` is a Client option in pg 8.23 that @types/pg does not declare yet.
  const config = { connectionString, max: options.max ?? 10, pipeline: true };
  return new pg.Pool(config as pg.PoolConfig);
}

// ---------------------------------------------------------------------------------------------
// Values. What the code gets back (stage 67, "What the handle gives the code").

const MAX_SAFE = Number.MAX_SAFE_INTEGER;

/** A bigint or numeric as a JavaScript number, refusing one past 2^53 rather than losing digits. */
export function parseSafeNumber(text: string): number {
  const value = Number(text);
  if (Number.isFinite(value) && Math.abs(value) > MAX_SAFE) {
    throw new RangeError(
      `the database returned ${text}, past what a JavaScript number holds exactly`,
    );
  }
  return value;
}

const TIMESTAMPTZ =
  /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})(\.\d+)?([+-])(\d{2})(?::?(\d{2}))?(?::?(\d{2}))?$/;

/**
 * A timestamptz as the ISO-8601 UTC string the code carries (`2026-12-08T00:00:00.000Z`), never a
 * Date. Postgres prints it in the session's zone (each unit sets UTC); any offset is read.
 */
export function parseTimestamptz(text: string): string {
  const m = TIMESTAMPTZ.exec(text);
  if (!m) throw new RangeError(`a timestamptz the code cannot carry: ${text}`);
  const [, y, mo, d, h, mi, s, frac, sign, oh, om, os] = m as unknown as string[];
  const ms = frac ? Math.floor(Number(`0${frac}`) * 1000) : 0;
  const at = new Date(0);
  at.setUTCFullYear(Number(y), Number(mo) - 1, Number(d));
  at.setUTCHours(Number(h), Number(mi), Number(s), ms);
  const offset = (Number(oh) * 3600 + Number(om ?? 0) * 60 + Number(os ?? 0)) * 1000;
  return new Date(at.getTime() - (sign === "-" ? -offset : offset)).toISOString();
}

/** A time of day as `HH:MM`; seconds are kept only when there are some. */
export function parseTime(text: string): string {
  const m = /^(\d{2}):(\d{2}):(\d{2})(\.\d+)?$/.exec(text);
  if (!m) return text;
  const [, h, mi, s, frac] = m as unknown as string[];
  if (s === "00" && !frac) return `${h}:${mi}`;
  return frac ? `${h}:${mi}:${s}${frac}` : `${h}:${mi}:${s}`;
}

const identity = (text: string) => text;

/** pg-types' array reader, which @types/pg does not declare. */
const arrayParser = (
  pg.types as unknown as {
    arrayParser: { create(text: string, item: (text: string) => unknown): { parse(): unknown[] } };
  }
).arrayParser;
const arrayOf = (item: (text: string) => unknown) => (text: string) =>
  arrayParser.create(text, item).parse();

/** Type OIDs (pg_type) the handle reads its own way. */
const OID = {
  int8: 20,
  numeric: 1700,
  date: 1082,
  time: 1083,
  timestamptz: 1184,
  int8Array: 1016,
  numericArray: 1231,
  dateArray: 1182,
  timeArray: 1183,
  timestamptzArray: 1185,
} as const;

const PARSERS: Record<number, (text: string) => unknown> = {
  [OID.int8]: parseSafeNumber,
  [OID.numeric]: parseSafeNumber,
  [OID.date]: identity,
  [OID.time]: parseTime,
  [OID.timestamptz]: parseTimestamptz,
  [OID.int8Array]: arrayOf(parseSafeNumber),
  [OID.numericArray]: arrayOf(parseSafeNumber),
  [OID.dateArray]: arrayOf(identity),
  [OID.timeArray]: arrayOf(parseTime),
  [OID.timestamptzArray]: arrayOf(parseTimestamptz),
};

/**
 * The type readers each statement is given (per query, so no global `pg.types` is changed):
 * booleans, json and jsonb (parsed) and the small numbers are pg's own.
 */
export const TYPES = {
  getTypeParser(oid: number, format?: "text" | "binary") {
    const own = format === "binary" ? undefined : PARSERS[oid];
    // biome-ignore lint/suspicious/noExplicitAny: pg-types' overloads are keyed by its own enum.
    return own ?? (pg.types.getTypeParser as (oid: number, format?: any) => unknown)(oid, format);
  },
} as QueryConfig["types"];

/**
 * A parameter as Postgres takes it: a Date as its ISO instant (pg would write the machine's zone),
 * a bigint as its digits, a plain object as JSON. An array stays a Postgres array (`= ANY($1)`);
 * JSON that is an array is sent as `JSON.stringify(…)`.
 */
export function toParameter(value: unknown): unknown {
  if (value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "bigint") return value.toString();
  return value;
}

// ---------------------------------------------------------------------------------------------
// Units of work.

interface Statement {
  sql: string;
  parameters: readonly unknown[];
}

const READ_BEGIN = "BEGIN ISOLATION LEVEL READ COMMITTED READ ONLY";
const WRITE_BEGIN = "BEGIN ISOLATION LEVEL READ COMMITTED";
/** One per unit: the path (client's schema, then extensions), UTC and ISO dates, all transaction-local. */
const SETTINGS =
  "SELECT set_config('search_path', $1, true), set_config('TimeZone', 'UTC', true), set_config('DateStyle', 'ISO, YMD', true)";
/** The client's lock: a transaction-level advisory lock on a 64-bit hash of the schema's name. */
const LOCK = "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))";

/** SQLSTATE for a write in a read-only transaction. */
const READ_ONLY_TRANSACTION = "25006";

function sqlState(error: unknown): string | undefined {
  if (error instanceof DatabaseError) return error.failure.sqlState;
  return isPostgresError(error) ? error.code : undefined;
}

// ---------------------------------------------------------------------------------------------
// Errors (stage 67 step 2): every failure a unit meets leaves the handle as a DatabaseError in
// the normal form (database-error.ts), so nothing above reads pg's message text.

/** A unique index's columns, per pool, schema and index: read once from the catalogue. */
const uniqueColumns = new WeakMap<PostgresConnection, Map<string, Promise<string[]>>>();

const INDEX_COLUMNS = `SELECT pg_catalog.pg_get_indexdef(i.indexrelid, k, true) AS definition
  FROM pg_catalog.pg_index i
  JOIN pg_catalog.pg_class c ON c.oid = i.indexrelid
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  CROSS JOIN LATERAL generate_series(1, i.indnkeyatts) AS k
  WHERE n.nspname = $1 AND c.relname = $2
  ORDER BY k`;

function columnsOf(
  connection: PostgresConnection,
  schema: string,
  index: string,
): Promise<string[]> {
  let cache = uniqueColumns.get(connection);
  if (!cache) {
    cache = new Map();
    uniqueColumns.set(connection, cache);
  }
  const key = `${schema}.${index}`;
  let columns = cache.get(key);
  if (!columns) {
    columns = (async () => {
      const client = await connection.connect();
      try {
        const result = await client.query<{ definition: string }>({
          text: INDEX_COLUMNS,
          values: [schema, index],
        });
        return result.rows.map((row) => indexColumnName(row.definition));
      } finally {
        client.release();
      }
    })();
    cache.set(key, columns);
    // A failed read is not kept: the next failure on the index reads again.
    columns.catch(() => cache?.delete(key));
  }
  return columns;
}

/**
 * The error a failed unit throws: a DatabaseError in the normal form. A value the handle refused
 * to read (a RangeError) and a programming error are not the database's and pass through.
 */
async function toDatabaseError(
  error: unknown,
  connection: PostgresConnection,
  schema: string,
): Promise<unknown> {
  if (error instanceof DatabaseError) return error;
  if (isPostgresError(error)) {
    let columns: string[] = [];
    const index = typeof error.constraint === "string" ? error.constraint : undefined;
    if (error.code === "23505" && index) {
      const where = typeof error.schema === "string" ? error.schema : schema;
      columns = await columnsOf(connection, where, index).catch(() => []);
    }
    const statement = statementOf.get(error);
    return new DatabaseError(decodePostgresError(error, columns), { cause: error, statement });
  }
  return error;
}

/** The statement a Postgres error was raised by, kept on the way from the unit to the decoder. */
const statementOf = new WeakMap<object, string>();

/** A connection that could not be had, or broke during a unit (no SQLSTATE: a socket, a protocol). */
function connectionFailure(error: unknown): DatabaseError {
  const message = error instanceof Error ? error.message : String(error);
  const failure: DatabaseFailure = { kind: "connection", message };
  return new DatabaseError(failure, { cause: error });
}

/** COMMIT completed as a ROLLBACK: an earlier statement failed and nothing was kept. */
export class AbortedUnitError extends Error {
  override name = "AbortedUnitError";
}

/**
 * Runs `statements` as one transaction on one connection, pipelined, and returns their results.
 * Throws the first statement's error; the transaction is rolled back and the connection idle.
 */
async function runUnit(
  connection: PostgresConnection,
  schema: string,
  prologue: readonly Statement[],
  statements: readonly Statement[],
  begin: string,
): Promise<QueryResult[]> {
  try {
    return await runOnConnection(connection, prologue, statements, begin);
  } catch (error) {
    // Decoded once the connection is back in the pool: a unique failure's columns are read on one.
    throw await toDatabaseError(error, connection, schema);
  }
}

async function runOnConnection(
  connection: PostgresConnection,
  prologue: readonly Statement[],
  statements: readonly Statement[],
  begin: string,
): Promise<QueryResult[]> {
  let client: PoolClient;
  try {
    client = await connection.connect();
  } catch (error) {
    throw connectionFailure(error);
  }
  if (!(client as unknown as { pipeline?: boolean }).pipeline) {
    client.release();
    throw new Error("the Postgres handle needs clients in pipeline mode (createPostgresPool)");
  }
  const all: Statement[] = [{ sql: begin, parameters: [] }, ...prologue, ...statements];
  all.push({ sql: "COMMIT", parameters: [] });
  let broken: Error | undefined;
  // A connection that ends while the unit holds it emits "error" on the client as well as failing
  // the unit's statements; a pool listens only to its idle clients, so the unit listens while it
  // holds this one, or the event is thrown as an uncaught error.
  const ended = (error: Error) => {
    broken ??= error;
  };
  client.on("error", ended);
  try {
    const settled = await Promise.allSettled(
      all.map((statement) =>
        client.query({
          text: statement.sql,
          values: statement.parameters.map(toParameter),
          types: TYPES,
        }),
      ),
    );
    const failedAt = settled.findIndex((outcome) => outcome.status === "rejected");
    const failed = settled[failedAt];
    if (failed && failed.status === "rejected") {
      const error = failed.reason as Error;
      if (typeof error === "object" && error !== null) {
        statementOf.set(error, (all[failedAt] as Statement).sql);
      }
      // A database error (it has a SQLSTATE) or a value the handle refused to read (a RangeError,
      // past 2^53) leaves the connection usable; anything else (a broken socket, a protocol
      // error) does not, and the pool must discard it. A refused value does not roll the unit
      // back: Postgres had already run the statement, so a write that returned it is kept.
      if (!sqlState(error) && !(error instanceof RangeError)) {
        broken = error;
        throw connectionFailure(error);
      }
      // The server ended the session (a FATAL: shut down, terminated, class 08): the error has a
      // SQLSTATE, but the connection is gone all the same.
      if (isPostgresError(error) && decodePostgresError(error).kind === "connection")
        broken = error;
      throw error;
    }
    const results = settled.map(
      (outcome) => (outcome as PromiseFulfilledResult<QueryResult>).value,
    );
    if (results.at(-1)?.command !== "COMMIT") {
      throw new AbortedUnitError("the transaction was rolled back");
    }
    return results.slice(1 + prologue.length, -1);
  } finally {
    client.off("error", ended);
    client.release(broken);
  }
}

/** The kinds of Kysely query that write; a raw statement is told by its first word. */
const WRITE_NODES = new Set([
  "InsertQueryNode",
  "UpdateQueryNode",
  "DeleteQueryNode",
  "MergeQueryNode",
]);
const READ_WORDS = new Set(["select", "with", "values", "table", "show", "explain"]);

function looksLikeRead(compiled: CompiledQuery): boolean {
  const kind = compiled.query.kind;
  if (kind === "SelectQueryNode") return true;
  if (WRITE_NODES.has(kind) || kind !== "RawNode") return false;
  const first = /^[\s(]*([a-z]+)/i.exec(compiled.sql.replace(/^\s*(--[^\n]*\n\s*)*/, ""))?.[1];
  return first !== undefined && READ_WORDS.has(first.toLowerCase());
}

function toKyselyResult<R>(result: QueryResult): KyselyQueryResult<R> {
  const { command, rowCount, rows } = result;
  const affects =
    command === "INSERT" || command === "UPDATE" || command === "DELETE" || command === "MERGE";
  return {
    rows: (rows ?? []) as R[],
    numAffectedRows: affects && rowCount !== null ? BigInt(rowCount) : undefined,
  };
}

/** The work a handle does: its schema's reads and writes, each a unit of its own. */
class SchemaUnits {
  readonly #connection: PostgresConnection;
  readonly #schema: string;
  readonly #settings: Statement;
  readonly #lock: Statement[];

  constructor(options: PostgresCrmDbOptions) {
    this.#connection = options.connection;
    this.#schema = assertSchemaName(options.schema);
    this.#settings = { sql: SETTINGS, parameters: [`"${this.#schema}", ${EXTENSIONS_SCHEMA}`] };
    this.#lock = options.testing?.withoutLock ? [] : [{ sql: LOCK, parameters: [this.#schema] }];
  }

  /** A read: one statement in a READ ONLY transaction with the path set. */
  async read(statement: Statement): Promise<QueryResult> {
    const [result] = await runUnit(
      this.#connection,
      this.#schema,
      [this.#settings],
      [statement],
      READ_BEGIN,
    );
    return result as QueryResult;
  }

  /** A write: the statements in one READ COMMITTED transaction holding the client's lock. */
  async write(statements: readonly Statement[]): Promise<QueryResult[]> {
    return runUnit(
      this.#connection,
      this.#schema,
      [...this.#lock, this.#settings],
      statements,
      WRITE_BEGIN,
    );
  }

  async size(): Promise<number> {
    const client = await this.#connection.connect();
    try {
      const result = await client.query({
        text: `SELECT coalesce(sum(pg_catalog.pg_total_relation_size(c.oid)), 0)::bigint AS size
               FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
               WHERE n.nspname = $1 AND c.relkind IN ('r', 'p', 'm')`,
        values: [this.#schema],
        types: TYPES,
      });
      return Number(result.rows[0]?.size ?? 0);
    } finally {
      client.release();
    }
  }
}

class PostgresUnitConnection implements DatabaseConnection {
  private readonly units: SchemaUnits;
  private readonly readOnly: boolean;

  constructor(units: SchemaUnits, readOnly: boolean) {
    this.units = units;
    this.readOnly = readOnly;
  }

  async executeQuery<R>(compiled: CompiledQuery): Promise<KyselyQueryResult<R>> {
    const statement = { sql: compiled.sql, parameters: compiled.parameters };
    if (this.readOnly) {
      try {
        return toKyselyResult<R>(await this.units.read(statement));
      } catch (error) {
        if (sqlState(error) === READ_ONLY_TRANSACTION) {
          throw new ReadOnlyDatabaseError("write to the database");
        }
        throw error;
      }
    }
    if (looksLikeRead(compiled)) {
      try {
        return toKyselyResult<R>(await this.units.read(statement));
      } catch (error) {
        // A read that writes after all (`WITH … INSERT`, `FOR UPDATE`, a writing function):
        // the read-only transaction refused it and kept nothing, so it runs again as a write.
        if (sqlState(error) !== READ_ONLY_TRANSACTION) throw error;
      }
    }
    // A single write is a batch of one: it holds the client's lock too.
    const [result] = await this.units.write([statement]);
    return toKyselyResult<R>(result as QueryResult);
  }

  // biome-ignore lint/correctness/useYield: the handle does not stream; this always throws.
  async *streamQuery<R>(): AsyncIterableIterator<KyselyQueryResult<R>> {
    throw new Error("the Postgres handle does not stream queries");
  }
}

class PostgresUnitDriver implements Driver {
  readonly #connection: PostgresUnitConnection;

  constructor(units: SchemaUnits, readOnly: boolean) {
    this.#connection = new PostgresUnitConnection(units, readOnly);
  }

  async init(): Promise<void> {}
  async acquireConnection(): Promise<DatabaseConnection> {
    return this.#connection;
  }
  async beginTransaction(): Promise<void> {
    throw new Error("interactive transactions are refused (ADR 0014); use CrmDb.batch()");
  }
  async commitTransaction(): Promise<void> {
    throw new Error("interactive transactions are refused (ADR 0014)");
  }
  async rollbackTransaction(): Promise<void> {
    throw new Error("interactive transactions are refused (ADR 0014)");
  }
  async releaseConnection(): Promise<void> {}
  async destroy(): Promise<void> {}
}

/** Kysely's Postgres adapter, compiler and introspector over the handle's own driver. */
class PostgresUnitDialect implements Dialect {
  private readonly units: SchemaUnits;
  private readonly readOnly: boolean;

  constructor(units: SchemaUnits, readOnly: boolean) {
    this.units = units;
    this.readOnly = readOnly;
  }
  createAdapter() {
    return new PostgresAdapter();
  }
  createDriver(): Driver {
    return new PostgresUnitDriver(this.units, this.readOnly);
  }
  createQueryCompiler(): QueryCompiler {
    return new PostgresQueryCompiler();
  }
  // biome-ignore lint/suspicious/noExplicitAny: Kysely's introspector is typed against Kysely<any>.
  createIntrospector(db: Kysely<any>): DatabaseIntrospector {
    return new PostgresIntrospector(db);
  }
}

function compile(statement: Parameters<CrmDb["batch"]>[0][number]): Statement {
  const { sql, parameters } = "compile" in statement ? statement.compile() : statement;
  return { sql, parameters };
}

/**
 * One object per connection and schema: what `databaseOf` gives every handle of one client, so a
 * cache keyed by it never serves one client's rows to another (ADR 0617).
 */
const identities = new WeakMap<PostgresConnection, Map<string, object>>();
function identityOf(connection: PostgresConnection, schema: string): object {
  let bySchema = identities.get(connection);
  if (!bySchema) {
    bySchema = new Map();
    identities.set(connection, bySchema);
  }
  let identity = bySchema.get(schema);
  if (!identity) {
    identity = { connection, schema };
    bySchema.set(schema, identity);
  }
  return identity;
}

/**
 * The CrmDb for one client's schema on Postgres. Named apart from the D1 `createCrmDb(d1)` while
 * both exist on the `postgres` branch (the spec's `createCrmDb({ connection, schema })`).
 */
export function createPostgresCrmDb(options: PostgresCrmDbOptions): CrmDb {
  const units = new SchemaUnits(options);
  const identity = identityOf(options.connection, options.schema);
  const make = (readOnly: boolean): CrmDb => {
    const query = reaches(
      new Kysely<CoreDatabase>({
        dialect: new PostgresUnitDialect(units, readOnly),
        // Until the switch: core's lists in SQLite's form, written as Postgres's (overlap.ts).
        plugins: [overlapPlugin],
      }),
      identity,
    );
    const handle: CrmDb = {
      query,
      async batch(statements) {
        if (readOnly) throw new ReadOnlyDatabaseError("commit a batch");
        if (statements.length === 0) return;
        await units.write(statements.map(compile));
      },
      size: () => units.size(),
      readOnly: () => twin,
    };
    return reaches(handle, identity);
  };
  const twin = make(true);
  return make(false);
}

// ---------------------------------------------------------------------------------------------
// The database and its schemas.

/**
 * Makes a database ready for the handle, once (idempotent): the shared extensions schema, and the
 * connecting role's default path set to an empty schema, so a statement that missed setting its
 * path finds no table (fail closed). Takes effect for sessions opened after it.
 */
export async function prepareDatabase(connection: PostgresConnection): Promise<void> {
  const client = await connection.connect();
  try {
    await client.query(`CREATE SCHEMA IF NOT EXISTS ${EXTENSIONS_SCHEMA}`);
    await client.query(`CREATE SCHEMA IF NOT EXISTS ${EMPTY_SCHEMA}`);
    await client.query(`ALTER ROLE CURRENT_USER SET search_path TO ${EMPTY_SCHEMA}`);
  } finally {
    client.release();
  }
}

/** Makes a client's schema (empty), as a batch holding its lock. */
export async function createSchema(connection: PostgresConnection, schema: string): Promise<void> {
  const name = assertSchemaName(schema);
  await new SchemaUnits({ connection, schema: name }).write([
    { sql: `CREATE SCHEMA IF NOT EXISTS "${name}"`, parameters: [] },
  ]);
}

/** Drops a client's schema and everything in it, as a batch holding its lock. */
export async function dropSchema(connection: PostgresConnection, schema: string): Promise<void> {
  const name = assertSchemaName(schema);
  await new SchemaUnits({ connection, schema: name }).write([
    { sql: `DROP SCHEMA IF EXISTS "${name}" CASCADE`, parameters: [] },
  ]);
}
