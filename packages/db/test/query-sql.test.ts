// Query SQL's enforcement by the database (stage 67 step 8): the checked SQL runs as the client's
// query reader inside `cos_query`, READ ONLY, under a statement timeout. Every case here calls
// `runAsQueryReader` directly, with the validator bypassed, and shows what the database refuses on
// its own: another client's schema (qualified or not), the registry, the client's own base tables,
// the catalogue data that matters, any way out of the reader's role, writes, locks and settings
// that would outlive the query, and a query that runs too long. Then the whole path
// (`runQuerySql`: the validator, the parameters, the reader) and the values it gives back.
import { env } from "cloudflare:workers";
import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DatabaseError } from "../src/database-error.ts";
import type { CrmDb } from "../src/handle.ts";
import {
  createPostgresCrmDb,
  createPostgresPool,
  dropSchema,
  postgresPlaceOf,
  runReadOnlyUnit,
} from "../src/postgres.ts";
import {
  clientDatabase,
  clientSchemaName,
  createClientSchema,
  dropClientSchema,
  hyperdriveConnection,
  prepareFleetDatabase,
} from "../src/postgres-fleet.ts";
import {
  isQueryTimeout,
  QuerySqlRefused,
  queryViews,
  runAsQueryReader,
  runQuerySql,
} from "../src/query-sql.ts";
import { baseline, read } from "../testing/postgres-baseline.ts";

const connection = hyperdriveConnection(env.HYPERDRIVE);
const suffix = crypto.getRandomValues(new Uint32Array(1))[0] as number;
const prefix = `q${suffix}`;
const registrySchema = `qr${suffix}`;
const schemaA = clientSchemaName("gym-a", prefix);
const schemaB = clientSchemaName("gym-b", prefix);
let a: CrmDb;
let b: CrmDb;

const raw = (text: string, parameters: unknown[] = []) => CompiledQuery.raw(text, parameters);
const LIMITS = { maxRows: 100, timeoutMs: 5000 };
/** Runs SQL as A's reader with no validator, and returns its rows. */
const asReader = async (sql: string, limits = LIMITS) =>
  (await runAsQueryReader(a, sql, limits)).rows;
/** What the database said when it refused SQL run as A's reader. */
const refusedAs = async (sql: string): Promise<string> => {
  const error = await runAsQueryReader(a, sql, LIMITS).then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  if (!(error instanceof DatabaseError)) throw new Error(`not refused by the database: ${sql}`);
  return error.message;
};
const person = (db: CrmDb, id: string, name: string, note: string) =>
  db.batch([
    raw(
      "INSERT INTO core_person (id, display_name, description, created_at, updated_at) VALUES ($1, $2, $3, $4, $4)",
      [id, name, note, "2026-12-01T09:30:00.000Z"],
    ),
  ]);

beforeAll(async () => {
  await prepareFleetDatabase(connection, read("registry.sql"), { registrySchema });
  await createClientSchema(connection, "gym-a", baseline(), { prefix });
  await createClientSchema(connection, "gym-b", baseline(), { prefix });
  a = clientDatabase(connection, "gym-a", { prefix });
  b = clientDatabase(connection, "gym-b", { prefix });
  await person(a, "per_a", "Ada", "a's own note");
  await person(b, "per_b", "Bea", "b-secret");
  await createPostgresCrmDb({ connection, schema: registrySchema }).batch([
    raw(
      "INSERT INTO registry_clients (id, environment, status, tier) VALUES ('gym-b', 'live', 'active', 'standard')",
    ),
  ]);
}, 120_000);

afterAll(async () => {
  for (const id of ["gym-a", "gym-b"]) await dropClientSchema(connection, id, { prefix });
  await dropSchema(connection, registrySchema);
});

describe("the reader reads its own client's rec_* views", () => {
  it("and only them", async () => {
    expect(await asReader("SELECT id, display_name FROM rec_person")).toEqual([
      { id: "per_a", display_name: "Ada" },
    ]);
  });

  it("every rec_* view of a new schema", async () => {
    const views = [...(await queryViews(a))].sort();
    expect(views.length).toBeGreaterThan(30);
    for (const view of views) {
      await expect(asReader(`SELECT count(*) AS n FROM ${view}`), view).resolves.toHaveLength(1);
    }
  });

  it("as the reader, with no other security-definer function in the schema to borrow", async () => {
    const [row] = await asReader("SELECT current_user::text AS who, session_user::text AS login");
    expect(row?.who).toMatch(/^cos_q_[0-9a-f]{24}$/);
    expect(row?.who).not.toBe(row?.login);
    const definers = await a.query.executeQuery<{ name: string }>(
      raw(
        "SELECT p.proname AS name FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = $1 AND p.prosecdef",
        [schemaA],
      ),
    );
    expect(definers.rows).toEqual([{ name: "cos_query" }]);
  });
});

describe("the database refuses, with the validator bypassed,", () => {
  it("another client's views and tables, by a qualified name", async () => {
    expect(await refusedAs(`SELECT * FROM "${schemaB}".rec_person`)).toMatch(
      /permission denied for schema/,
    );
    expect(await refusedAs(`SELECT description FROM "${schemaB}".core_person`)).toMatch(
      /permission denied for schema/,
    );
    expect(await refusedAs(`SELECT * FROM "${schemaB}".cos_query('select 1') AS t(a int)`)).toMatch(
      /permission denied for schema/,
    );
  });

  it("the registry", async () => {
    expect(await refusedAs(`SELECT * FROM "${registrySchema}".registry_clients`)).toMatch(
      /permission denied for schema/,
    );
  });

  it("its own client's base tables and the views under its rec_* views", async () => {
    expect(await refusedAs("SELECT description FROM core_person")).toMatch(
      /permission denied for table core_person/,
    );
    expect(await refusedAs("SELECT * FROM core_base_people")).toMatch(/permission denied/);
    expect(await refusedAs("SELECT * FROM core_settings")).toMatch(/permission denied/);
  });

  it("the catalogue data that matters", async () => {
    expect(await refusedAs("SELECT rolpassword FROM pg_authid")).toMatch(/permission denied/);
    expect(await refusedAs("SELECT starelid::text AS t FROM pg_statistic")).toMatch(
      /permission denied/,
    );
    expect(await refusedAs("SELECT pg_read_file('/etc/hostname') AS f")).toMatch(
      /permission denied/,
    );
    expect(await refusedAs("SELECT pg_ls_dir('.') AS f")).toMatch(/permission denied/);
    // Statistics (sampled values) of a table only for one the reader may read: none of B's.
    expect(
      await asReader(
        `SELECT count(*) AS n FROM pg_stats WHERE schemaname IN ('${schemaA}', '${schemaB}')`,
      ),
    ).toEqual([{ n: 0 }]);
    // What another session is running is hidden from the reader, whoever runs it.
    expect(
      await asReader(
        "SELECT count(*) AS n FROM pg_stat_activity WHERE backend_type = 'client backend' AND query IS NOT NULL AND query <> '<insufficient privilege>'",
      ),
    ).toEqual([{ n: 0 }]);
  });

  it("any way out of the reader's role, though SET LOCAL ROLE alone would not hold", async () => {
    const breakOut = `SELECT set_config('role', 'none', true) AS r, query_to_xml('SELECT description FROM "${schemaB}".core_person', true, false, '')::text AS x`;
    // Why the reader is a security-definer function's owner and not a role set on the unit: with
    // SET LOCAL ROLE, the query sets the role back and a function that runs SQL reads B's rows.
    const place = postgresPlaceOf(a);
    if (!place) throw new Error("no place");
    const [, unprotected] = await runReadOnlyUnit(place, [
      {
        sql: "SELECT set_config('role', (SELECT r.rolname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace JOIN pg_roles r ON r.oid = p.proowner WHERE n.nspname = $1 AND p.proname = 'cos_query'), true)",
        parameters: [schemaA],
      },
      { sql: breakOut, parameters: [] },
    ]);
    expect(String(unprotected?.rows[0]?.x)).toContain("b-secret");
    // Inside cos_query neither the role nor the session's user can be changed at all.
    expect(await refusedAs(breakOut)).toMatch(
      /cannot set parameter "role" within security-definer function/,
    );
    expect(await refusedAs("SELECT set_config('role', 'none', false) AS r")).toMatch(
      /cannot set parameter "role"/,
    );
    expect(
      await refusedAs("SELECT set_config('session_authorization', session_user, true) AS r"),
    ).toMatch(/cannot set parameter "session_authorization"/);
    // As the reader, a function that runs SQL runs it as the reader.
    expect(
      await refusedAs(
        `SELECT query_to_xml('SELECT description FROM "${schemaB}".core_person', true, false, '')::text AS x`,
      ),
    ).toMatch(/permission denied for schema/);
    // A statement of its own is no statement: the SQL is one query inside another.
    expect(await refusedAs("RESET ROLE")).toMatch(/syntax error/);
    expect(
      await refusedAs(`1) AS q; RESET ROLE; SELECT * FROM "${schemaB}".core_person; SELECT (1`),
    ).toMatch(/syntax error|cannot insert multiple commands|multi-query/);
  });

  it("writes, in a read-only transaction", async () => {
    expect(await refusedAs("SELECT lo_create(0)::text AS o")).toMatch(/read-only transaction/);
    expect(await refusedAs("SELECT nextval('core_none_seq')::text AS n")).toMatch(
      /permission denied|does not exist/,
    );
    // Not a write to Postgres, so a READ ONLY transaction allows it: only the validator refuses
    // pg_notify (nothing on the host listens; stage 68 must not trust a notification's sender).
    await expect(asReader("SELECT pg_notify('cos_query_test', 'x')::text AS n")).resolves.toEqual([
      { n: "" },
    ]);
  });

  it("a query past its time: the server cancels it, whatever the query sets", async () => {
    const started = Date.now();
    const error = await runAsQueryReader(
      a,
      "SELECT set_config('statement_timeout', '0', true) AS t, pg_sleep(5)::text AS s",
      { maxRows: 10, timeoutMs: 300 },
    ).catch((thrown: unknown) => thrown);
    expect(isQueryTimeout(error)).toBe(true);
    expect((error as DatabaseError).failure).toMatchObject({ kind: "timeout", sqlState: "57014" });
    expect(Date.now() - started).toBeLessThan(4000);
  });
});

describe("nothing a query does outlives it on the connection", () => {
  it("not a session lock it took, nor a setting it made, whether it ends well or fails", async () => {
    // One connection for every unit, so the next unit finds whatever the last one left.
    const pool = createPostgresPool(env.HYPERDRIVE.connectionString, { max: 1 });
    try {
      const one = createPostgresCrmDb({ connection: pool, schema: schemaA });
      const left = async () =>
        (
          await one.query.executeQuery<{ locks: number; timeout: string; path: string }>(
            raw(
              "SELECT (SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND pid = pg_backend_pid()) AS locks, current_setting('statement_timeout') AS timeout, current_setting('DateStyle') AS path",
            ),
          )
        ).rows[0];
      const before = await left();
      await runAsQueryReader(
        one,
        "SELECT pg_advisory_lock(4242)::text AS l, set_config('statement_timeout', '1', false) AS t, set_config('DateStyle', 'German', false) AS d",
        LIMITS,
      );
      expect(await left()).toEqual(before);
      await expect(
        runAsQueryReader(
          one,
          "SELECT pg_advisory_lock(4243)::text AS l, set_config('statement_timeout', '1', false) AS t, (1 / 0)::text AS boom",
          LIMITS,
        ),
      ).rejects.toThrow(/division by zero/);
      expect(await left()).toEqual(before);
      expect(before?.locks).toBe(0);
    } finally {
      await pool.end();
    }
  });
});

describe("query SQL, validated and run", () => {
  it("binds parameters as literals and returns the handle's own values", async () => {
    const result = await runQuerySql(
      a,
      "SELECT id, display_name, created_at, CAST(created_at AS date) AS day, $2 = 1 AS one, $1 AS said, jsonb_build_object('n', 1) AS doc, CAST(9007199254740991 AS bigint) AS big FROM rec_person WHERE display_name <> $1",
      ["O'Brien", 1],
      LIMITS,
    );
    expect(result.views).toEqual(["rec_person"]);
    expect(result.columns).toEqual([
      "id",
      "display_name",
      "created_at",
      "day",
      "one",
      "said",
      "doc",
      "big",
    ]);
    expect(result.rows).toEqual([
      {
        id: "per_a",
        display_name: "Ada",
        created_at: "2026-12-01T09:30:00.000Z",
        day: "2026-12-01",
        one: true,
        said: "O'Brien",
        doc: { n: 1 },
        big: 9007199254740991,
      },
    ]);
  });

  it("stops at maxRows and says there were more, and gives the columns of no rows", async () => {
    const many = await runQuerySql(a, "SELECT n FROM generate_series(1, 10) AS g(n)", [], {
      maxRows: 3,
      timeoutMs: 5000,
    });
    expect(many).toMatchObject({
      rows: [{ n: 1 }, { n: 2 }, { n: 3 }],
      rowCount: 3,
      truncated: true,
    });
    const none = await runQuerySql(
      a,
      "SELECT id, display_name FROM rec_person WHERE false",
      [],
      LIMITS,
    );
    expect(none).toMatchObject({ columns: ["id", "display_name"], rows: [], truncated: false });
  });

  it("is refused by the validator before it reaches the database", async () => {
    await expect(runQuerySql(a, "SELECT * FROM core_person", [], LIMITS)).rejects.toThrow(
      QuerySqlRefused,
    );
    await expect(runQuerySql(a, "SELECT $1 AS x", [], LIMITS)).rejects.toThrow(/1 parameter/);
  });

  it("reports the database's own words for a query that fails", async () => {
    await expect(runQuerySql(a, "SELECT nope FROM rec_person", [], LIMITS)).rejects.toThrow(
      /column "nope" does not exist/,
    );
  });
});

describe("the reader goes with its schema", () => {
  it("is made with the schema and dropped with it", async () => {
    await createClientSchema(connection, "gym-c", baseline(), { prefix });
    const c = clientDatabase(connection, "gym-c", { prefix });
    const [row] = (await runAsQueryReader(c, "SELECT current_user::text AS who", LIMITS)).rows;
    const reader = String(row?.who);
    const exists = async () =>
      (
        await a.query.executeQuery<{ n: number }>(
          raw("SELECT count(*) AS n FROM pg_roles WHERE rolname = $1", [reader]),
        )
      ).rows[0]?.n;
    expect(await exists()).toBe(1);
    await dropClientSchema(connection, "gym-c", { prefix });
    expect(await exists()).toBe(0);
  });
});
