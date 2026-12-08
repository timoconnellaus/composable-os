// What a call costs the database, counted the same way on both runs of a suite (stage 67 step 5;
// core's and the apps'): the statements it runs and the round trips they take. `meterDatabase()`
// (a test's `./database.ts`, on either run) gives a handle to pass to the code under test and the
// counts since the last reset.
//
// Statements and round trips are the honest common measure: the two handles map one call to the
// same work. A Kysely query is one statement in one round trip on both (a D1 prepare and run; one
// Postgres unit); `CrmDb.batch` of n statements is n statements in one round trip on both (one
// `D1Database.batch`; one unit, one Sync). So a test asserts one number, and it holds on both runs.
// D1's `rows_read` has no Postgres twin (a plan's rows are not reported per statement); the
// decision (docs/stages/67-postgres.md, "The cost tests on rows_read are rewritten or dropped") is
// that a cost test holds a path to a number of statements, or drops the case with the reason.
// `rowsRead` is kept on the D1 run only, for the overlap, and goes at the switch (step 14).
//
// What is not counted: on Postgres, a unit's own prologue (its level, the path, the
// client's lock) and the handle's reads outside a unit (`size()`, a unique failure's columns); a
// read the read-only transaction refused and the handle ran again as a write counts twice.
import type { CrmDb } from "../src/handle.ts";
import type { PostgresConnection } from "../src/postgres.ts";

/** One statement the code ran: its SQL as the handle sent it, and the values bound to it. */
export interface MeteredStatement {
  readonly sql: string;
  /** How many values were bound (D1's 100 per statement). */
  readonly bound: number;
  /** The values bound, in order (to explain the statement's plan again in a test). */
  readonly params: readonly unknown[];
}

export interface DatabaseMeter {
  /** The handle to give the code under test (`context(user, { db: meter.db })`). */
  readonly db: CrmDb;
  /** Zeroes the counts before the call being measured. */
  reset(): void;
  /** Statements run since the last reset: what a cost test holds a path to. */
  readonly statements: number;
  /** Round trips to the database since the last reset (a batch is one; so is a read). */
  readonly roundTrips: number;
  /** The most statements one round trip ran since the last reset (the largest batch). */
  readonly largestRoundTrip: number;
  /** Every statement since the last reset, in order (for a message, or a test of its shape). */
  readonly log: readonly MeteredStatement[];
  /** Bound values of each statement since the last reset, in order (D1's 100 per statement). */
  readonly bound: readonly number[];
  /**
   * Statements that read the schema's catalogue (`sqlite_master` on D1; `pg_catalog` or
   * `information_schema` on Postgres) since the last reset. A cold call may read it once; a second
   * read, or one on every call, is a regression. Counted in `statements` too.
   */
  readonly schemaScans: number;
  /**
   * D1 only: `meta.rows_read` of every statement run with `all`, `run` or a batch, but a scan of
   * `sqlite_master` (counted in `schemaScans`); null on Postgres. For the overlap: a test that keeps
   * a rows budget on D1 writes `if (meter.rowsRead !== null)`, and the case goes at the switch.
   */
  readonly rowsRead: number | null;
  /**
   * D1 only: `meta.rows_written` of every statement run with `all`, `run` or a batch; null on
   * Postgres. For the overlap, as `rowsRead`.
   */
  readonly rowsWritten: number | null;
  /** Which run this is. */
  readonly dialect: "d1" | "postgres";
}

const CATALOGUE = /\bsqlite_(master|schema)\b|\bpg_catalog\.|\binformation_schema\./i;

/** The counts a meter keeps, whatever it wraps. */
class Tally {
  log: MeteredStatement[] = [];
  roundTrips = 0;
  largestRoundTrip = 0;
  #inRoundTrip = 0;
  schemaScans = 0;
  rowsRead = 0;
  rowsWritten = 0;

  reset(): void {
    this.log = [];
    this.roundTrips = 0;
    this.largestRoundTrip = 0;
    this.#inRoundTrip = 0;
    this.schemaScans = 0;
    this.rowsRead = 0;
    this.rowsWritten = 0;
  }

  /** A round trip starts: the statements after this, until the next, are its. */
  roundTrip(): void {
    this.roundTrips += 1;
    this.#inRoundTrip = 0;
  }

  statement(sql: string, params: readonly unknown[]): boolean {
    this.log.push({ sql, bound: params.length, params });
    this.#inRoundTrip += 1;
    this.largestRoundTrip = Math.max(this.largestRoundTrip, this.#inRoundTrip);
    const scan = CATALOGUE.test(sql);
    if (scan) this.schemaScans += 1;
    return scan;
  }

  meter(db: CrmDb, dialect: "d1" | "postgres"): DatabaseMeter {
    const tally = this;
    return {
      db,
      dialect,
      reset: () => tally.reset(),
      get statements() {
        return tally.log.length;
      },
      get roundTrips() {
        return tally.roundTrips;
      },
      get largestRoundTrip() {
        return tally.largestRoundTrip;
      },
      get log() {
        return tally.log;
      },
      get bound() {
        return tally.log.map((s) => s.bound);
      },
      get schemaScans() {
        return tally.schemaScans;
      },
      get rowsRead() {
        return dialect === "d1" ? tally.rowsRead : null;
      },
      get rowsWritten() {
        return dialect === "d1" ? tally.rowsWritten : null;
      },
    };
  }
}

// ---------------------------------------------------------------------------------------------
// D1: the binding, wrapped.

/**
 * A meter over a D1 binding; `make` turns the wrapped binding into the handle (`createCrmDb`).
 * Each `all`, `run`, `first` or `raw` is one statement in one round trip; a batch is its
 * statements in one.
 */
export function meterD1(binding: D1Database, make: (d1: D1Database) => CrmDb): DatabaseMeter {
  const tally = new Tally();
  const shapes = new WeakMap<object, { sql: string; params: readonly unknown[] }>();

  async function rows(scan: boolean, read: number | undefined): Promise<void> {
    if (read === undefined) return;
    if (!scan) {
      tally.rowsRead += read;
      return;
    }
    // One scan of sqlite_master reads all of it; anything beyond that is the statement's own.
    const schema = await binding
      .prepare("SELECT count(*) AS n FROM sqlite_master")
      .first<{ n: number }>();
    tally.rowsRead += Math.max(0, read - (schema?.n ?? 0));
  }

  const wrap = (
    statement: D1PreparedStatement,
    sql: string,
    params: readonly unknown[],
  ): D1PreparedStatement => {
    const proxy = new Proxy(statement, {
      get(target, key) {
        if (key === "bind") {
          return (...values: unknown[]) => wrap(target.bind(...values), sql, values);
        }
        if (key === "all" || key === "run" || key === "first" || key === "raw") {
          return async (...args: unknown[]) => {
            tally.roundTrip();
            const scan = tally.statement(sql, params);
            const run = Reflect.get(target, key) as (...a: unknown[]) => Promise<unknown>;
            const result = await run.apply(target, args);
            const meta = (result as { meta?: { rows_read?: number; rows_written?: number } } | null)
              ?.meta;
            if (key === "all" || key === "run") {
              await rows(scan, meta?.rows_read);
              tally.rowsWritten += meta?.rows_written ?? 0;
            }
            return result;
          };
        }
        const value = Reflect.get(target, key);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    shapes.set(proxy, { sql, params });
    return proxy;
  };

  const metered = new Proxy(binding, {
    get(target, key) {
      if (key === "prepare") return (sql: string) => wrap(target.prepare(sql), sql, []);
      if (key === "batch") {
        return async (statements: D1PreparedStatement[]) => {
          tally.roundTrip();
          const scans = statements.map((s) => {
            const shape = shapes.get(s) ?? { sql: "", params: [] };
            return tally.statement(shape.sql, shape.params);
          });
          const results = await target.batch(statements);
          for (const [i, result] of results.entries()) {
            await rows(scans[i] ?? false, result.meta.rows_read);
            tally.rowsWritten += result.meta.rows_written ?? 0;
          }
          return results;
        };
      }
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return tally.meter(make(metered), "d1");
}

// ---------------------------------------------------------------------------------------------
// Postgres: the pool, wrapped. The handle sends each unit as one message group (a "submittable"
// pg hands its connection to); the meter reads the group's statements as they are written to it.

/** A unit's own statements, which are not the code's: its start, the client's lock, the path. */
const PROLOGUE = [
  /^SELECT set_config\('transaction_isolation', /,
  /^SELECT pg_advisory_xact_lock\(hashtextextended\(/,
  /^SELECT set_config\('search_path', /,
];

/** What the meter sees of pg's connection while a unit writes to it. */
interface Wire {
  parse(query: { text: string }): void;
  bind(config: { values: unknown[] }): void;
}

/** What the meter needs of a pool: what the handle needs. */
export type MeteredPool = PostgresConnection;

/**
 * A meter over a pool of plain pg clients; `make` turns the wrapped pool into the handle
 * (`createPostgresCrmDb` for the test file's schema). Each unit is one round trip; its
 * statements, less its prologue, are the code's statements.
 */
export function meterPostgres(
  pool: MeteredPool,
  make: (connection: MeteredPool) => CrmDb,
): DatabaseMeter {
  const tally = new Tally();

  const unitOf = (unit: { submit(wire: Wire): unknown }): void => {
    const submit = unit.submit;
    // An own property on the unit, so pg's later calls of the unit's handlers keep their `this`.
    unit.submit = (wire: Wire) => {
      tally.roundTrip();
      let pending: string | null = null;
      const counted = new Proxy(wire, {
        get(target, key) {
          if (key === "parse") {
            return (query: { text: string }) => {
              pending = PROLOGUE.some((re) => re.test(query.text)) ? null : query.text;
              return target.parse(query);
            };
          }
          if (key === "bind") {
            return (config: { values: unknown[] }) => {
              if (pending !== null) tally.statement(pending, config.values);
              pending = null;
              return target.bind(config);
            };
          }
          const value = Reflect.get(target, key);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      return submit.call(unit, counted);
    };
  };

  const connection: MeteredPool = {
    async connect() {
      const client = await pool.connect();
      return new Proxy(client, {
        get(target, key) {
          if (key === "query") {
            return (query: unknown, ...rest: unknown[]) => {
              if (query && typeof (query as { submit?: unknown }).submit === "function") {
                unitOf(query as { submit(wire: Wire): unknown });
              }
              return (target.query as (...args: unknown[]) => unknown)(query, ...rest);
            };
          }
          const value = Reflect.get(target, key);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    },
  };
  return tally.meter(make(connection), "postgres");
}

/**
 * Statements sent through `pool`, counted by the schema each unit runs in (the first schema of
 * the path the unit sets): what a fleet on Postgres sends each client's database, as the D1
 * fleet's tests count what cos-client-db's query path carries for each client. The unit's own
 * statements (its start, the lock, the path) are not counted, as `meterPostgres` counts.
 */
export function meterSchemas(pool: MeteredPool): {
  connection: MeteredPool;
  /** Statements by schema since the last reset. */
  readonly sent: ReadonlyMap<string, number>;
  reset(): void;
} {
  const sent = new Map<string, number>();
  const unitOf = (unit: { submit(wire: Wire): unknown }): void => {
    const submit = unit.submit;
    unit.submit = (wire: Wire) => {
      let pending: string | null = null;
      let path = false;
      let schema: string | null = null;
      const counted = new Proxy(wire, {
        get(target, key) {
          if (key === "parse") {
            return (query: { text: string }) => {
              path = /^SELECT set_config\('search_path', /.test(query.text);
              pending = PROLOGUE.some((re) => re.test(query.text)) ? null : query.text;
              return target.parse(query);
            };
          }
          if (key === "bind") {
            return (config: { values: unknown[] }) => {
              if (path) {
                const first =
                  String(config.values[0] ?? "")
                    .split(",")[0]
                    ?.trim() ?? "";
                schema = first.replace(/^"(.*)"$/, "$1") || null;
              }
              if (pending !== null && schema !== null) {
                sent.set(schema, (sent.get(schema) ?? 0) + 1);
              }
              pending = null;
              path = false;
              return target.bind(config);
            };
          }
          const value = Reflect.get(target, key);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      return submit.call(unit, counted);
    };
  };
  const connection: MeteredPool = {
    async connect() {
      const client = await pool.connect();
      return new Proxy(client, {
        get(target, key) {
          if (key === "query") {
            return (query: unknown, ...rest: unknown[]) => {
              if (query && typeof (query as { submit?: unknown }).submit === "function") {
                unitOf(query as { submit(wire: Wire): unknown });
              }
              return (target.query as (...args: unknown[]) => unknown)(query, ...rest);
            };
          }
          const value = Reflect.get(target, key);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    },
  };
  return { connection, sent, reset: () => sent.clear() };
}
