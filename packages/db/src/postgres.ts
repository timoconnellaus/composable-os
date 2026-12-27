// The Postgres handle (stage 67 step 1, ADR 1101): a CrmDb over `pg` and Kysely's Postgres
// compiler, made for one client's schema. It is the one handle since the
// switch (stage 67, step 14).
//
// Every unit of work is one transaction that carries its own schema path, never a path left on a
// connection, because Hyperdrive and every production pooler hand a connection to another caller
// between transactions:
//
//   a read     set_config(transaction_isolation, transaction_read_only) · the path · the statement
//   a batch    set_config(transaction_isolation) · the client's lock · the path · the statements
//
// A unit goes to the server as ONE extended-protocol message group: Parse, Bind, Describe and
// Execute for each statement, then a single Sync, with no BEGIN or COMMIT. Postgres runs such a
// group as one implicit transaction: it commits at the Sync if every statement succeeded, and when
// one fails it skips everything up to the Sync and rolls the whole group back. The connection is
// idle when the unit ends either way. A unit costs one round trip to the server whatever its size,
// and through Hyperdrive one forwarded group (docs/research/postgres-through-hyperdrive.md: pg's
// pipeline mode ends every statement with its own Sync, which Hyperdrive forwards one at a time).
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
import { placeholdersOf } from "./postgres-forms.ts";
import type { CoreDatabase } from "./schema.ts";

/** The schema every Postgres extension is installed in, on every unit's path after the client's. */
export const EXTENSIONS_SCHEMA = "extensions";

/**
 * The schema a session's default path names (`prepareDatabase`): it holds no tables, so a statement
 * that missed setting its path finds nothing rather than another client's rows.
 */
export const EMPTY_SCHEMA = "cos_empty";

/** What the handle takes connections from: a `pg` Pool of plain clients (not in pipeline mode). */
export interface PostgresConnection {
  connect(): Promise<PoolClient>;
}

export interface PostgresCrmDbOptions {
  /** Where connections come from: `createPostgresPool(…)`, or any pool of plain `pg` clients. */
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

/**
 * A pool for the handle: plain `pg` clients over a connection string. It listens for `error` on
 * itself and on every client it hands out: a client's socket closing (pg-cloudflare says "This
 * socket has been closed" when a connection is ended, or the runtime closes it) emits one, and an
 * `error` event nobody listens for is thrown. A unit that meets the failure throws it on its own.
 */
export function createPostgresPool(
  connectionString: string,
  options: { max?: number; onError?: (error: Error) => void } = {},
): Pool {
  const pool = new pg.Pool({ connectionString, max: options.max ?? 10 });
  const heard = (error: Error) => options.onError?.(error);
  pool.on("error", heard);
  pool.on("connect", (client) => {
    client.on("error", heard);
  });
  return pool;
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

export interface Statement {
  sql: string;
  parameters: readonly unknown[];
  /**
   * Parse and describe the statement only (Parse, Describe statement): nothing of it runs, and its
   * result is the columns it would return (`fields`), with no rows. Query SQL's (query-sql.ts).
   */
  describe?: boolean;
}

/**
 * A unit's first statement: the implicit transaction's level, and for a read its refusal to write,
 * both transaction-local. Not `SET TRANSACTION`: in a group with no BEGIN the server applies it
 * (the implicit transaction runs to the Sync) but warns "SET TRANSACTION can only be used in
 * transaction blocks" on every unit, to the client and the server's log (357,686 lines in 15
 * minutes of the local suites). `set_config` says nothing. It runs in a SELECT, after the
 * statement's snapshot, so the level can no longer change: where the session's default is another
 * level the server refuses it (25001, "SET TRANSACTION ISOLATION LEVEL must be called before any
 * query") and the unit runs nothing, never at another level. READ ONLY can be set at any time
 * before a write.
 */
const READ_START =
  "SELECT set_config('transaction_isolation', 'read committed', true), set_config('transaction_read_only', 'on', true)";
const WRITE_START = "SELECT set_config('transaction_isolation', 'read committed', true)";
/** One per unit: the path (client's schema, then extensions), UTC and ISO dates, all transaction-local. */
export const SETTINGS =
  "SELECT set_config('search_path', $1, true), set_config('TimeZone', 'UTC', true), set_config('DateStyle', 'ISO, YMD', true)";
/** The client's lock: a transaction-level advisory lock on a 64-bit hash of the schema's name. */
export const LOCK = "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))";

/**
 * The statement that takes `schema`'s lock, as a batch of its handle takes it first: for a unit
 * that must also hold another schema's lock (the preview copy holds its client's while it copies,
 * postgres-draft.ts).
 */
export function schemaLockStatement(schema: string): { sql: string; parameters: unknown[] } {
  return { sql: LOCK, parameters: [assertSchemaName(schema)] };
}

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

/** The statement a Postgres error was raised by, kept on the way from the unit to the decoder. */
const statementOf = new WeakMap<object, string>();

/**
 * The error a failed unit throws: a DatabaseError in the normal form. A value the handle refused
 * to read (a RangeError) and a programming error are not the database's and pass through.
 */
export async function toDatabaseError(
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

/** A connection that could not be had, or broke during a unit (no SQLSTATE: a socket, a protocol). */
export function connectionFailure(error: unknown): DatabaseError {
  const message = error instanceof Error ? error.message : String(error);
  const failure: DatabaseFailure = { kind: "connection", message };
  return new DatabaseError(failure, { cause: error });
}

/**
 * A unit that ended with the connection not idle: one of its statements opened a transaction of its
 * own (`BEGIN`), so the group did not end at its Sync. The connection is discarded, which rolls
 * that transaction back: nothing the unit did is kept, and its path is never left behind.
 */
export class AbortedUnitError extends Error {
  override name = "AbortedUnitError";
}

/**
 * Runs `statements` as one transaction on one connection, sent as one message group, and returns
 * their results. Throws the failing statement's error; nothing is kept and the connection is idle.
 */
async function runUnit(
  connection: PostgresConnection,
  schema: string,
  prologue: readonly Statement[],
  statements: readonly Statement[],
  start: string,
): Promise<QueryResult[]> {
  try {
    return await runOnConnection(connection, prologue, statements, start);
  } catch (error) {
    // Decoded once the connection is back in the pool: a unique failure's columns are read on one.
    throw await toDatabaseError(error, connection, schema);
  }
}

/** pg's value writer (`pg.utils.prepareValue`), which @types/pg does not declare. */
const prepareValue = (pg as unknown as { utils: { prepareValue(value: unknown): unknown } }).utils
  .prepareValue;

/** pg's row reader for one statement's result, which @types/pg does not declare as a class. */
interface ResultReader extends QueryResult {
  addFields(fields: unknown[]): void;
  parseRow(fields: unknown[]): Record<string, unknown>;
  addRow(row: Record<string, unknown>): void;
  addCommandComplete(message: { text: string }): void;
}
const ResultClass = (
  pg as unknown as { Result: new (rowMode: undefined, types: unknown) => ResultReader }
).Result;
const newResult = () => new ResultClass(undefined, TYPES);

/** What pg's Connection offers a submittable (pg-protocol's writer); @types/pg does not declare it. */
interface Wire {
  parse(query: { text: string; types: number[] }): void;
  bind(config: { values: unknown[] }): void;
  describe(message: { type: "P" | "S" }): void;
  execute(config: { rows: number }): void;
  sync(): void;
  stream: { cork?: () => void; uncork?: () => void };
  on(event: "readyForQuery" | "noData", listener: () => void): void;
  removeListener(event: "readyForQuery" | "noData", listener: () => void): void;
}

/** How a unit ended: its results, or the error it ended with; the connection's state after. */
export type Outcome =
  | { results: QueryResult[]; refused?: Error; status: string | null }
  | { error: Error; status: string | null; atServer: boolean; discard: boolean };

/**
 * A whole unit as one message group, given to a plain pg client as a "submittable": pg calls
 * `submit` with its connection when the client is free and hands it each reply. Each statement's
 * rows are read by pg's own Result with the handle's type readers, as `client.query` reads them.
 */
export class OneSyncUnit {
  readonly #statements: readonly { sql: string; values: unknown[]; describe: boolean }[];
  readonly #client: PoolClient;
  readonly #settle: (outcome: Outcome) => void;
  readonly #results: QueryResult[] = [];
  #current: ResultReader = newResult();
  #refused: Error | undefined;
  #error: Error | undefined;
  #wire: Wire | undefined;
  #done = false;
  #discard = false;
  readonly #ready = () => this.#end();
  /** A described statement that returns no rows answers NoData, which pg does not pass on. */
  readonly #noData = () => {
    if (this.#describing()) this.#next();
  };

  constructor(
    statements: readonly { sql: string; values: unknown[]; describe: boolean }[],
    client: PoolClient,
    settle: (outcome: Outcome) => void,
  ) {
    this.#statements = statements;
    this.#client = client;
    this.#settle = settle;
  }

  submit(wire: Wire): null {
    this.#wire = wire;
    // The client's own listener runs first, so the transaction status is read after it is set.
    wire.on("readyForQuery", this.#ready);
    wire.on("noData", this.#noData);
    // pg-cloudflare's socket has no cork: each message would be a write of its own. The group is
    // written as one buffer instead (submit is synchronous, so nothing else writes meanwhile).
    const stream = wire.stream as Wire["stream"] & { write?: (data: Uint8Array) => boolean };
    const gather = !stream.cork && typeof stream.write === "function";
    const write = stream.write;
    const chunks: Uint8Array[] = [];
    if (gather) {
      stream.write = (data: Uint8Array) => {
        chunks.push(data);
        return true;
      };
    }
    wire.stream.cork?.();
    try {
      for (const statement of this.#statements) {
        if (statement.describe) {
          // Parse and describe only: the server answers its columns (or NoData) and runs nothing.
          wire.parse({ text: statement.sql, types: [] });
          wire.describe({ type: "S" });
          continue;
        }
        // No parameter types: the server infers them while parsing, in the same round trip.
        wire.parse({ text: statement.sql, types: [] });
        wire.bind({ values: statement.values });
        wire.describe({ type: "P" });
        wire.execute({ rows: 0 });
      }
      wire.sync();
    } finally {
      wire.stream.uncork?.();
      if (gather) {
        delete stream.write;
        if (stream.write !== write) stream.write = write;
        if (chunks.length > 0) write?.call(stream, Buffer.concat(chunks));
      }
    }
    return null;
  }

  handleRowDescription(message: { fields: unknown[] }) {
    this.#current.addFields(message.fields);
    // A described statement's columns are its whole answer.
    if (this.#describing()) this.#next();
  }

  /** Whether the statement the server is answering now was only to be described. */
  #describing(): boolean {
    return this.#statements[this.#results.length]?.describe === true;
  }

  handleDataRow(message: { fields: unknown[] }) {
    if (this.#refused) return;
    try {
      this.#current.addRow(this.#current.parseRow(message.fields));
    } catch (error) {
      // A value the handle refuses to read (past 2^53). The server goes on; the unit throws it.
      this.#refused = error as Error;
    }
  }

  handleCommandComplete(message: { text: string }) {
    this.#current.addCommandComplete(message);
    this.#next();
  }

  /** An empty statement (nothing but whitespace or comments): a result with no command. */
  handleEmptyQuery() {
    this.#next();
  }

  handlePortalSuspended() {}

  /**
   * COPY … FROM STDIN waits for data the handle never sends, and the protocol gives no safe way
   * back to the group's Sync from there: the unit fails and its connection is discarded, which
   * rolls back everything the group did.
   */
  handleCopyInResponse() {
    this.#error ??= new Error(
      "the Postgres handle does not copy from a stream (COPY … FROM STDIN)",
    );
    this.#discard = true;
    this.#end();
  }

  handleCopyData() {}

  handleReadyForQuery() {}

  /**
   * An error the server sent for one statement (it then skips to the Sync and answers
   * ReadyForQuery, which ends the unit), or the connection's own failure (no ReadyForQuery comes).
   */
  handleError(error: Error) {
    this.#error ??= error;
    const fromServer = isPostgresError(error);
    // The statement the server was on: every one before it answered CommandComplete.
    const statement = this.#statements[this.#results.length];
    if (fromServer && statement) statementOf.set(error, statement.sql);
    const severity = (error as { severity?: unknown }).severity;
    if (!fromServer || severity === "FATAL" || severity === "PANIC") this.#end();
  }

  #next() {
    this.#results.push(this.#current);
    this.#current = newResult();
  }

  #end() {
    if (this.#done) return;
    this.#done = true;
    this.#wire?.removeListener("readyForQuery", this.#ready);
    this.#wire?.removeListener("noData", this.#noData);
    const status = this.#client.getTransactionStatus() ?? null;
    if (this.#error) {
      const atServer = isPostgresError(this.#error);
      this.#settle({ error: this.#error, status, atServer, discard: this.#discard });
    } else {
      this.#settle({ results: this.#results, refused: this.#refused, status });
    }
  }

  /** The connection ended under the unit: the client's `end` event. */
  ended() {
    this.#error ??= new Error("Connection terminated unexpectedly");
    this.#end();
  }
}

/** A statement with its values as pg sends them. */
export function asSent(statement: Statement) {
  return {
    sql: statement.sql,
    values: statement.parameters.map((value) => prepareValue(toParameter(value))),
    describe: statement.describe === true,
  };
}

async function runOnConnection(
  connection: PostgresConnection,
  prologue: readonly Statement[],
  statements: readonly Statement[],
  start: string,
): Promise<QueryResult[]> {
  // Values are written before anything is sent, so one pg cannot write fails here, not mid-group.
  const all = [{ sql: start, parameters: [] }, ...prologue, ...statements].map(asSent);
  let client: PoolClient;
  try {
    client = await connection.connect();
  } catch (error) {
    throw connectionFailure(error);
  }
  if ((client as unknown as { pipeline?: boolean }).pipeline) {
    client.release();
    throw new Error(
      "the Postgres handle needs plain clients, not pipeline mode (createPostgresPool)",
    );
  }
  let broken: Error | undefined;
  // A connection that ends while the unit holds it emits "error" on the client as well as failing
  // the unit; the unit listens while it holds the client (createPostgresPool's clients listen too).
  const failed = (error: Error) => {
    broken ??= error;
  };
  let unit: OneSyncUnit | undefined;
  const closed = () => unit?.ended();
  client.on("error", failed);
  client.on("end", closed);
  try {
    const outcome = await new Promise<Outcome>((settle) => {
      unit = new OneSyncUnit(all, client, settle);
      (client as unknown as { query(submittable: OneSyncUnit): void }).query(unit);
    });
    if ("error" in outcome) {
      const error = outcome.error;
      if (outcome.discard) {
        broken = error;
        throw error;
      }
      // Not the server's (a broken socket, a client that cannot be queried): the connection goes.
      if (!outcome.atServer) {
        broken = error;
        throw connectionFailure(error);
      }
      // The server ended the session (a FATAL: shut down, terminated, class 08): the error has a
      // SQLSTATE, but the connection is gone all the same.
      const severity = (error as { severity?: unknown }).severity;
      if (
        severity === "FATAL" ||
        severity === "PANIC" ||
        (isPostgresError(error) && decodePostgresError(error).kind === "connection")
      ) {
        broken = error;
      } else if (outcome.status !== "I") {
        // A statement's own BEGIN left a transaction open (or failed) past the Sync.
        broken = error;
      }
      throw error;
    }
    if (outcome.status !== "I") {
      broken = new AbortedUnitError("a statement left a transaction open; nothing was kept");
      throw broken;
    }
    // A value the handle refused to read: the group had already committed, so a write that
    // returned it is kept (as a refused read keeps nothing it did not do). The connection is fine.
    if (outcome.refused) throw outcome.refused;
    if (outcome.results.length !== all.length) {
      broken = new Error(
        `the server answered ${outcome.results.length} of a unit's ${all.length} statements`,
      );
      throw connectionFailure(broken);
    }
    return outcome.results.slice(1 + prologue.length);
  } finally {
    client.off("error", failed);
    client.off("end", closed);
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

/** The work a handle does: its reads and its writes. */
export interface HandleUnits {
  read(statement: Statement): Promise<QueryResult>;
  write(statements: readonly Statement[]): Promise<QueryResult[]>;
}

/** A handle's work in its schema, each read and each write a unit of its own. */
class SchemaUnits implements HandleUnits {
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

  /**
   * A read: one statement in a READ ONLY transaction with the path set, after any
   * transaction-local settings the read asks for (`readWithSettings`).
   */
  async read(statement: Statement, settings: readonly Statement[] = []): Promise<QueryResult> {
    const [result] = await runUnit(
      this.#connection,
      this.#schema,
      [this.#settings, ...settings],
      [statement],
      READ_START,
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
      WRITE_START,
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
  private readonly units: HandleUnits;
  private readonly readOnly: boolean;

  constructor(units: HandleUnits, readOnly: boolean) {
    this.units = units;
    this.readOnly = readOnly;
  }

  async executeQuery<R>(compiled: CompiledQuery): Promise<KyselyQueryResult<R>> {
    const statement = { sql: placeholdersOf(compiled.sql), parameters: compiled.parameters };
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

  constructor(units: HandleUnits, readOnly: boolean) {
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
export class PostgresUnitDialect implements Dialect {
  private readonly units: HandleUnits;
  private readonly readOnly: boolean;

  constructor(units: HandleUnits, readOnly: boolean) {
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

export function compile(statement: Parameters<CrmDb["batch"]>[0][number]): Statement {
  const { sql, parameters } = "compile" in statement ? statement.compile() : statement;
  return { sql: placeholdersOf(sql), parameters };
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

/** Where a handle's units go: its connection and its schema. */
export interface PostgresPlace {
  connection: PostgresConnection;
  schema: string;
}

/** Every Postgres handle's place, by the handle, its read-only twin and their `query`. */
const places = new WeakMap<object, PostgresPlace>();

/**
 * The connection and schema a Postgres handle (a CrmDb, its read-only twin, or their Kysely
 * `query`) was made for; undefined for anything else (another handle). Query SQL (query-sql.ts) runs
 * its own units there.
 */
export function postgresPlaceOf(handle: object): PostgresPlace | undefined {
  return places.get(handle);
}

/** A statement of a unit run by `runReadOnlyUnit`. */
export type UnitStatement = Statement;

/**
 * Runs `statements` as one READ ONLY unit in `place`'s schema (the level, then the path, then
 * the statements, one message group with one Sync), and returns their results; a statement marked
 * `describe` is parsed and described only and its result is its `fields`. For query SQL
 * (query-sql.ts), which sets more than a read does; everything else reads through the handle.
 */
export async function runReadOnlyUnit(
  place: PostgresPlace,
  statements: readonly UnitStatement[],
): Promise<QueryResult[]> {
  const schema = assertSchemaName(place.schema);
  const settings = { sql: SETTINGS, parameters: [`"${schema}", ${EXTENSIONS_SCHEMA}`] };
  return runUnit(place.connection, schema, [settings], statements, READ_START);
}

/**
 * The CrmDb for one client's schema on Postgres. Named apart from the old SQLite handle while
 * both exist on the `postgres` branch (the spec's `({ connection, schema })`).
 */
export function createPostgresCrmDb(options: PostgresCrmDbOptions): CrmDb {
  const units = new SchemaUnits(options);
  const identity = identityOf(options.connection, options.schema);
  const place: PostgresPlace = { connection: options.connection, schema: options.schema };
  const make = (readOnly: boolean): CrmDb => {
    const query = reaches(
      new Kysely<CoreDatabase>({
        dialect: new PostgresUnitDialect(units, readOnly),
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
      // A read, so the read-only twin runs it too: the unit is READ ONLY either way.
      async readWithSettings<R>(
        settings: Readonly<Record<string, string>>,
        compiled: CompiledQuery,
      ): Promise<R[]> {
        const names = Object.keys(settings);
        const calls = names.map((_, i) => `set_config($${2 * i + 1}, $${2 * i + 2}, true)`);
        const prologue: Statement[] = names.length
          ? [
              {
                sql: `SELECT ${calls.join(", ")}`,
                parameters: names.flatMap((name) => [name, settings[name] ?? ""]),
              },
            ]
          : [];
        const result = await units.read(
          { sql: placeholdersOf(compiled.sql), parameters: compiled.parameters },
          prologue,
        );
        return (result.rows ?? []) as R[];
      },
    };
    places.set(query, place).set(handle, place);
    return reaches(handle, identity);
  };
  const twin = make(true);
  return make(false);
}

// ---------------------------------------------------------------------------------------------
// The database and its schemas.

/**
 * pgvector in the extensions schema, when the server has it and it is not there yet (stage 71,
 * migration 1760). Creating it needs a superuser (pgvector is not a trusted extension): a role
 * that is not one leaves it to the server's own setup (the box's image, stage 70), with a notice.
 */
export const VECTOR_EXTENSION_SQL = `DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'vector')
    AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_extension WHERE extname = 'vector') THEN
    CREATE EXTENSION vector WITH SCHEMA ${EXTENSIONS_SCHEMA};
  END IF;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'pgvector is not installed: only a superuser can create it';
END
$$`;

/**
 * Makes a database ready for the handle, once (idempotent): the shared extensions schema (with
 * pgvector where the server has it), and the connecting role's default path set to an empty
 * schema, so a statement that missed setting its path finds no table (fail closed). Takes effect
 * for sessions opened after it.
 */
export async function prepareDatabase(connection: PostgresConnection): Promise<void> {
  const client = await connection.connect();
  try {
    await client.query(`CREATE SCHEMA IF NOT EXISTS ${EXTENSIONS_SCHEMA}`);
    await client.query(VECTOR_EXTENSION_SQL);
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
