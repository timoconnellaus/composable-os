// What a call costs the database (stage 67 step 5; core's and the apps' suites): the statements it
// runs and the round trips they take. `meterDatabase()` (a test's `./database.ts`) gives a handle to
// pass to the code under test and the counts since the last reset.
//
// A Kysely query is one statement in one round trip (one Postgres unit); `CrmDb.batch` of n
// statements is n statements in one round trip (one unit, one Sync). Postgres reports no rows read
// per statement, so a cost test holds a path to a number of statements (docs/stages/67-postgres.md,
// "The cost tests on rows_read are rewritten or dropped").
//
// What is not counted: on Postgres, a unit's own prologue (its level, the path, the
// client's lock) and the handle's reads outside a unit (`size()`, a unique failure's columns); a
// read the read-only transaction refused and the handle ran again as a write counts twice.
import type { CrmDb } from "../src/handle.ts";
import type { PostgresConnection } from "../src/postgres.ts";

/** One statement the code ran: its SQL as the handle sent it, and the values bound to it. */
export interface MeteredStatement {
  readonly sql: string;
  /** How many values were bound. */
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
  /** Bound values of each statement since the last reset, in order. */
  readonly bound: readonly number[];
  /**
   * Statements that read the schema's catalogue (`pg_catalog` or `information_schema`) since the
   * last reset. A cold call may read it once; a second
   * read, or one on every call, is a regression. Counted in `statements` too.
   */
  readonly schemaScans: number;
}

const CATALOGUE = /\bpg_catalog\.|\binformation_schema\./i;

/** The counts a meter keeps, whatever it wraps. */
class Tally {
  log: MeteredStatement[] = [];
  roundTrips = 0;
  largestRoundTrip = 0;
  #inRoundTrip = 0;
  schemaScans = 0;

  reset(): void {
    this.log = [];
    this.roundTrips = 0;
    this.largestRoundTrip = 0;
    this.#inRoundTrip = 0;
    this.schemaScans = 0;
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

  meter(db: CrmDb): DatabaseMeter {
    const tally = this;
    return {
      db,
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
    };
  }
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
  return tally.meter(make(connection));
}

/**
 * Statements sent through `pool`, counted by the schema each unit runs in (the first schema of
 * the path the unit sets): what a fleet sends each client's database. The unit's own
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
