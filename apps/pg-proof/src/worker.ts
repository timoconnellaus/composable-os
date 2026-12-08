// The proof of stage 67 step 1 on Cloudflare (docs/research/postgres-through-hyperdrive.md): the
// Postgres handle (@composable-os/db/postgres) through a real Hyperdrive binding to Neon. Not the
// host: it serves no one, touches only schemas named proof_*, and refuses every request without
// the key scripts/deploy.mjs sets (PROOF_KEY, a fresh random value). Each call answers JSON.
//
//   GET  /health        no key needed; says whether the key is set
//   GET  /where         where the Worker ran (its colo, from /cdn-cgi/trace) and where the call landed
//   POST /prepare       5. prepareDatabase, and the role's default path before and after
//   POST /setup         the proof's schemas: proof_a and proof_b (isolation), proof_t (timing)
//   GET  /units         1. a read, a batch and a failed batch through the handle
//   GET  /timing?n=20   2. a read unit, a batch of 5, 5 awaited statements, a bare SELECT 1
//   GET  /isolation     3. 200 interleaved reads of two schemas; a statement with no path
//   GET  /pinned        4. a transaction-local setting read back later in the same batch
//   GET  /connect?n=5   6. per-request connections opened and closed; a pool ended
//   GET  /page?n=3      7. 30 reads awaited one after another, a fresh pool per page
//   POST /teardown      drops the proof_* schemas and resets the role's default path
import {
  createPostgresCrmDb,
  createPostgresPool,
  createSchema,
  dropSchema,
  EMPTY_SCHEMA,
  prepareDatabase,
} from "@composable-os/db/postgres";
import { type Kysely, sql } from "kysely";
import pg from "pg";
import { oneSync } from "./one-sync.ts";

type ProofEnv = Env & { PROOF_KEY?: string };

interface Tables {
  item: { id: string; who: string };
  person: { id: string; name: string; email: string; joined: string };
  hit: { id: number; at: string };
  pin: { batch: number; step: number; pid: number; marker: string | null };
}

const SCHEMAS = ["proof_a", "proof_b", "proof_t"] as const;

// ---------------------------------------------------------------------------------------------
// What escapes a request: unhandled rejections (step 1 saw "This socket has been closed" when a
// pool was ended in workerd) and pool or client errors, counted for this isolate.

const escaped = { unhandled: 0, poolErrors: 0, last: [] as string[] };
function note(kind: "unhandled" | "poolErrors", reason: unknown) {
  escaped[kind] += 1;
  if (escaped.last.length >= 20) escaped.last.shift();
  escaped.last.push(`${kind}: ${String(reason).slice(0, 200)}`);
}
addEventListener("unhandledrejection", (event) => {
  note("unhandled", (event as PromiseRejectionEvent).reason);
  event.preventDefault();
});

function poolOf(env: ProofEnv, max: number): pg.Pool {
  const pool = createPostgresPool(env.HYPERDRIVE.connectionString, { max });
  pool.on("error", (error) => note("poolErrors", error));
  return pool;
}

/** A pool of plain (not pipelined) clients, for src/one-sync.ts. */
function plainPoolOf(env: ProofEnv, max: number): pg.Pool {
  const pool = new pg.Pool({ connectionString: env.HYPERDRIVE.connectionString, max });
  pool.on("error", (error) => note("poolErrors", error));
  return pool;
}

/** A pipelined client of its own, outside any pool. */
function clientOf(env: ProofEnv): pg.Client {
  // `pipeline` is a Client option in pg 8.23 that @types/pg does not declare yet.
  const config = { connectionString: env.HYPERDRIVE.connectionString, pipeline: true };
  const client = new pg.Client(config as pg.ClientConfig);
  client.on("error", (error) => note("poolErrors", error));
  return client;
}

function handleOf(pool: pg.Pool, schema: string) {
  const db = createPostgresCrmDb({ connection: pool, schema });
  return { db, q: db.query as unknown as Kysely<Tables> };
}

const now = () => performance.now();
async function timed(work: () => Promise<unknown>): Promise<number> {
  const started = now();
  await work();
  return now() - started;
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const tenth = (n: number) => Math.round(n * 10) / 10;

function stats(times: number[]) {
  const sorted = [...times].sort((a, b) => a - b);
  const rank = (p: number) =>
    sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] ?? 0;
  return {
    n: sorted.length,
    median: tenth(rank(0.5)),
    p90: tenth(rank(0.9)),
    min: tenth(sorted[0] ?? 0),
    max: tenth(sorted.at(-1) ?? 0),
  };
}

function errorOf(error: unknown) {
  const e = error as { name?: string; code?: string; message?: string } | undefined;
  return { name: e?.name, code: e?.code, message: String(e?.message ?? error).slice(0, 200) };
}

/** Ends a pool, saying what went wrong rather than letting it escape the request. */
async function endPool(pool: pg.Pool) {
  try {
    await pool.end();
  } catch (error) {
    return errorOf(error);
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// The checks.

async function where(request: Request) {
  const trace = await (await fetch("https://cloudflare.com/cdn-cgi/trace")).text();
  return {
    ranIn: /colo=(\w+)/.exec(trace)?.[1],
    landedIn: (request.cf as { colo?: string } | undefined)?.colo,
  };
}

async function rolePath(client: pg.Client | pg.PoolClient) {
  const role = await client.query("SELECT rolconfig FROM pg_roles WHERE rolname = current_user");
  const path = await client.query("SHOW search_path");
  return { roleConfig: role.rows[0]?.rolconfig ?? null, sessionPath: path.rows[0]?.search_path };
}

/** The search_path of n fresh connections, each a client of its own through Hyperdrive. */
async function freshPaths(env: ProofEnv, n: number) {
  const paths: string[] = [];
  for (let i = 0; i < n; i += 1) {
    const client = clientOf(env);
    await client.connect();
    try {
      paths.push(String((await client.query("SHOW search_path")).rows[0]?.search_path));
    } finally {
      await client.end().catch(() => undefined);
    }
  }
  return paths;
}

async function prepare(env: ProofEnv) {
  const pool = poolOf(env, 1);
  try {
    const first = await pool.connect();
    const before = await rolePath(first).finally(() => first.release());
    let prepared: unknown = "ran";
    try {
      await prepareDatabase(pool);
    } catch (error) {
      prepared = errorOf(error);
    }
    const again = await pool.connect();
    const after = await rolePath(again).finally(() => again.release());
    return {
      before,
      prepareDatabase: prepared,
      after,
      freshConnectionPaths: await freshPaths(env, 6),
    };
  } finally {
    await endPool(pool);
  }
}

async function setup(env: ProofEnv) {
  const pool = poolOf(env, 1);
  try {
    for (const schema of SCHEMAS) await dropSchema(pool, schema);
    for (const schema of SCHEMAS) await createSchema(pool, schema);
    for (const who of ["a", "b"]) {
      const { db, q } = handleOf(pool, `proof_${who}`);
      await db.batch([
        sql`CREATE TABLE item (id text PRIMARY KEY, who text NOT NULL)`.compile(q),
        q.insertInto("item").values({ id: "shared", who }),
      ]);
    }
    const { db, q } = handleOf(pool, "proof_t");
    const people = Array.from({ length: 50 }, (_, i) => ({
      id: `p${String(i).padStart(3, "0")}`,
      name: `Person ${i}`,
      email: `person${i}@example.com`,
      joined: `2026-01-${String((i % 28) + 1).padStart(2, "0")}`,
    }));
    await db.batch([
      sql`CREATE TABLE item (id text PRIMARY KEY, who text NOT NULL)`.compile(q),
      sql`CREATE TABLE person (id text PRIMARY KEY, name text NOT NULL, email text NOT NULL, joined date NOT NULL)`.compile(
        q,
      ),
      sql`CREATE TABLE hit (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, at timestamptz NOT NULL DEFAULT now())`.compile(
        q,
      ),
      sql`CREATE TABLE pin (batch int NOT NULL, step int NOT NULL, pid int NOT NULL, marker text)`.compile(
        q,
      ),
      q.insertInto("item").values({ id: "shared", who: "t" }),
      q.insertInto("person").values(people),
    ]);
    return { schemas: [...SCHEMAS] };
  } finally {
    await endPool(pool);
  }
}

async function units(env: ProofEnv) {
  const pool = poolOf(env, 2);
  try {
    const { db, q } = handleOf(pool, "proof_t");
    const out: Record<string, unknown> = {};
    out.read = await q.selectFrom("item").select(["id", "who"]).execute();
    await db.batch([
      q.insertInto("item").values({ id: "u1", who: "t" }),
      q.insertInto("item").values({ id: "u2", who: "t" }),
      q.updateTable("item").set({ who: "t2" }).where("id", "=", "u2"),
    ]);
    out.afterBatch = await q.selectFrom("item").select(["id", "who"]).orderBy("id").execute();
    try {
      await db.batch([
        q.insertInto("item").values({ id: "u3", who: "t" }),
        q.insertInto("item").values({ id: "u1", who: "duplicate" }),
      ]);
      out.failedBatch = "did not fail";
    } catch (error) {
      out.failedBatch = errorOf(error);
    }
    out.u3KeptAfterFailedBatch =
      (await q.selectFrom("item").select("id").where("id", "=", "u3").execute()).length > 0;
    try {
      const readOnly = db.readOnly?.();
      if (!readOnly) throw new Error("the handle has no read-only twin");
      await (readOnly.query as unknown as Kysely<Tables>)
        .insertInto("item")
        .values({ id: "u4", who: "t" })
        .execute();
      out.readOnlyWrite = "was not refused";
    } catch (error) {
      out.readOnlyWrite = errorOf(error);
    }
    // A single write through query is a batch of one.
    const deleted = await q.deleteFrom("item").where("id", "in", ["u1", "u2"]).executeTakeFirst();
    out.singleWriteRows = Number(deleted.numDeletedRows);
    out.size = await db.size?.();
    out.poolAfter = { total: pool.totalCount, idle: pool.idleCount };
    return out;
  } finally {
    await endPool(pool);
  }
}

async function timing(env: ProofEnv, n: number) {
  const pool = poolOf(env, 1);
  try {
    const { db, q } = handleOf(pool, "proof_t");
    // Warm: the connection is open before anything is timed.
    await q.selectFrom("item").selectAll().execute();
    // A pool of plain clients (not pipelined) for the one-Sync units: pg refuses a submittable on a
    // pipelined client.
    const plain = plainPoolOf(env, 1);
    const onPlain = async (work: (client: pg.PoolClient) => Promise<void>) => {
      const client = await plain.connect();
      try {
        await work(client);
      } finally {
        client.release();
      }
    };
    await onPlain(async (client) => {
      await client.query("SELECT 1");
    });
    const onClient = async (work: (client: pg.PoolClient) => Promise<void>) => {
      const client = await pool.connect();
      try {
        await work(client);
      } finally {
        client.release();
      }
    };
    const kinds: Record<string, () => Promise<unknown>> = {
      readUnit: () => q.selectFrom("person").selectAll().where("id", "=", "p001").execute(),
      batchOf5: () =>
        db.batch(Array.from({ length: 5 }, () => sql`INSERT INTO hit DEFAULT VALUES`.compile(q))),
      fiveAwaited: () =>
        onClient(async (client) => {
          for (let i = 0; i < 5; i += 1) await client.query("SELECT $1::int AS i", [i]);
        }),
      readUnitAwaitedStepByStep: () =>
        onClient(async (client) => {
          await client.query("BEGIN ISOLATION LEVEL READ COMMITTED READ ONLY");
          await client.query("SELECT set_config('search_path', $1, true)", [
            '"proof_t", extensions',
          ]);
          await client.query("SELECT * FROM person WHERE id = $1", ["p001"]);
          await client.query("COMMIT");
        }),
      // A whole read unit as one simple-protocol message (literals only, no parameters).
      readAsOneSimpleQuery: () =>
        onClient(async (client) => {
          await client.query(
            "BEGIN ISOLATION LEVEL READ COMMITTED READ ONLY; SELECT set_config('search_path', '\"proof_t\", extensions', true); SELECT * FROM person WHERE id = 'p001'; COMMIT",
          );
        }),
      // Five statements outside a transaction, sent together on the pipelined client.
      fivePipelinedNoTransaction: () =>
        onClient(async (client) => {
          await Promise.all([0, 1, 2, 3, 4].map((i) => client.query("SELECT $1::int AS i", [i])));
        }),
      ...Object.fromEntries(
        [1, 2, 10, 20].map((size) => [
          `batchOf${size}Select1`,
          () => db.batch(Array.from({ length: size }, () => sql`SELECT 1`.compile(q))),
        ]),
      ),
      oneSyncRead: () =>
        onPlain(async (client) => {
          await oneSync(client, [
            { sql: "SET TRANSACTION ISOLATION LEVEL READ COMMITTED READ ONLY", parameters: [] },
            {
              sql: "SELECT set_config('search_path', $1, true)",
              parameters: ['"proof_t", extensions'],
            },
            { sql: "SELECT * FROM person WHERE id = $1", parameters: ["p001"] },
          ]);
        }),
      oneSyncBatchOf5: () =>
        onPlain(async (client) => {
          await oneSync(client, [
            {
              sql: "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
              parameters: ["proof_t"],
            },
            {
              sql: "SELECT set_config('search_path', $1, true)",
              parameters: ['"proof_t", extensions'],
            },
            ...Array.from({ length: 5 }, () => ({
              sql: "INSERT INTO hit DEFAULT VALUES",
              parameters: [],
            })),
          ]);
        }),
      oneSyncBatchOf20Select1: () =>
        onPlain(async (client) => {
          await oneSync(client, [
            {
              sql: "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
              parameters: ["proof_t"],
            },
            {
              sql: "SELECT set_config('search_path', $1, true)",
              parameters: ['"proof_t", extensions'],
            },
            ...Array.from({ length: 20 }, () => ({ sql: "SELECT 1", parameters: [] })),
          ]);
        }),
      bareSelect1: () =>
        onClient(async (client) => {
          await client.query("SELECT 1");
        }),
    };
    const names = Object.keys(kinds);
    const times: Record<string, number[]> = Object.fromEntries(names.map((k) => [k, []]));
    for (let i = 0; i < n; i += 1) {
      for (const kind of i % 2 ? [...names].reverse() : names) {
        const work = kinds[kind];
        if (work) times[kind]?.push(await timed(work));
      }
    }
    await db.batch([sql`DELETE FROM hit`.compile(q)]);
    await endPool(plain);
    return Object.fromEntries(
      Object.entries(times).map(([k, v]) => [k, { ...stats(v), all: v.map(tenth) }]),
    );
  } finally {
    await endPool(pool);
  }
}

async function isolation(env: ProofEnv) {
  const out: Record<string, unknown> = {};
  const pool = poolOf(env, 5);
  try {
    const a = handleOf(pool, "proof_a");
    const b = handleOf(pool, "proof_b");
    const reads = await Promise.all(
      Array.from({ length: 200 }, async (_, i) => {
        const want = i % 2 ? "b" : "a";
        const { q } = want === "a" ? a : b;
        const rows = await q.selectFrom("item").select("who").execute();
        return { want, got: rows.map((r) => r.who).join(",") };
      }),
    );
    out.reads = reads.length;
    out.wrong = reads.filter((r) => r.got !== r.want).length;
    out.poolConnections = pool.totalCount;

    // A statement with no path set, on a raw connection.
    const client = await pool.connect();
    try {
      out.noPath = await rolePath(client);
      try {
        await client.query("SELECT who FROM item");
        out.noPathStatement = "found a table";
      } catch (error) {
        out.noPathStatement = errorOf(error);
      }
    } finally {
      client.release();
    }
  } finally {
    await endPool(pool);
  }

  // Why the path is never left on a connection: a session-level SET on one client of Hyperdrive,
  // then what fresh clients see.
  const setter = clientOf(env);
  await setter.connect();
  const own: string[] = [];
  try {
    await setter.query("SET search_path TO proof_b");
    for (let i = 0; i < 3; i += 1) {
      own.push(String((await setter.query("SHOW search_path")).rows[0]?.search_path));
    }
  } finally {
    await setter.end().catch(() => undefined);
  }
  out.sessionSetSeenByItsOwnClient = own;
  const paths = await freshPaths(env, 10);
  out.freshClientsAfterASessionSet = {
    n: paths.length,
    sawProofB: paths.filter((p) => p.includes("proof_b")).length,
    paths: [...new Set(paths)],
  };
  return out;
}

async function pinned(env: ProofEnv) {
  const pool = poolOf(env, 5);
  try {
    const { db, q } = handleOf(pool, "proof_t");
    await db.batch([sql`DELETE FROM pin`.compile(q)]);
    const step = (batch: number, n: number) =>
      sql`INSERT INTO pin (batch, step, pid, marker) VALUES (${batch}, ${n}, pg_backend_pid(), current_setting('proof.marker', true))`.compile(
        q,
      );
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        db.batch([
          step(i, 0),
          sql`SELECT set_config('proof.marker', ${`m${i}`}, true)`.compile(q),
          step(i, 1),
          sql`SELECT pg_sleep(0.02)`.compile(q),
          step(i, 2),
          step(i, 3),
        ]),
      ),
    );
    const rows = await q.selectFrom("pin").selectAll().orderBy("batch").orderBy("step").execute();
    const batches = new Map<number, typeof rows>();
    for (const row of rows) batches.set(row.batch, [...(batches.get(row.batch) ?? []), row]);
    let onePid = 0;
    let ownMarker = 0;
    let markerBeforeSet = 0;
    for (const [batch, steps] of batches) {
      if (new Set(steps.map((s) => s.pid)).size === 1) onePid += 1;
      if (steps.filter((s) => s.step > 0).every((s) => s.marker === `m${batch}`)) ownMarker += 1;
      if (steps.find((s) => s.step === 0)?.marker) markerBeforeSet += 1;
    }
    // After the batches: is the setting left on any connection? (It must not be.)
    const leftOver: (string | null)[] = [];
    for (let i = 0; i < 5; i += 1) {
      const client = await pool.connect();
      try {
        const m = await client.query("SELECT current_setting('proof.marker', true) AS m");
        leftOver.push(m.rows[0]?.m ?? null);
      } finally {
        client.release();
      }
    }
    await db.batch([sql`DELETE FROM pin`.compile(q)]);
    return {
      batches: batches.size,
      rows: rows.length,
      batchesOnOneServerConnection: onePid,
      batchesThatReadTheirOwnMarker: ownMarker,
      batchesThatSawAMarkerBeforeSettingIt: markerBeforeSet,
      distinctServerPids: new Set(rows.map((r) => r.pid)).size,
      settingLeftOnConnectionsAfter: leftOver,
    };
  } finally {
    await endPool(pool);
  }
}

async function connect(env: ProofEnv, n: number) {
  const before = {
    unhandled: escaped.unhandled,
    poolErrors: escaped.poolErrors,
    last: escaped.last.length,
  };
  const client = {
    connect: [] as number[],
    firstQuery: [] as number[],
    secondQuery: [] as number[],
    end: [] as number[],
    errors: [] as unknown[],
  };
  for (let i = 0; i < n; i += 1) {
    const c = clientOf(env);
    try {
      client.connect.push(await timed(() => c.connect()));
      client.firstQuery.push(await timed(() => c.query("SELECT 1")));
      client.secondQuery.push(await timed(() => c.query("SELECT 1")));
      client.end.push(await timed(() => c.end()));
    } catch (error) {
      client.errors.push(errorOf(error));
    }
  }
  // A pool through the handle, ended within the request (step 1's case).
  const pools = { firstRead: [] as number[], end: [] as number[], endErrors: [] as unknown[] };
  for (let i = 0; i < n; i += 1) {
    const pool = poolOf(env, 2);
    const { q } = handleOf(pool, "proof_t");
    pools.firstRead.push(await timed(() => q.selectFrom("item").selectAll().execute()));
    const started = now();
    const ended = await endPool(pool);
    pools.end.push(now() - started);
    if (ended) pools.endErrors.push(ended);
  }
  await wait(250);
  return {
    client: {
      connect: stats(client.connect),
      firstQuery: stats(client.firstQuery),
      secondQuery: stats(client.secondQuery),
      end: stats(client.end),
      errors: client.errors,
    },
    poolEndedInRequest: {
      firstReadIncludingConnect: stats(pools.firstRead),
      end: stats(pools.end),
      endErrors: pools.endErrors,
    },
    escapedDuringThisCall: {
      unhandled: escaped.unhandled - before.unhandled,
      poolErrors: escaped.poolErrors - before.poolErrors,
      last: escaped.last.slice(before.last),
    },
  };
}

async function page(env: ProofEnv, n: number) {
  const total: number[] = [];
  const firstRead: number[] = [];
  const laterReads: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const started = now();
    const pool = poolOf(env, 1);
    const { q } = handleOf(pool, "proof_t");
    for (let r = 0; r < 30; r += 1) {
      const took = await timed(() =>
        r % 3 === 0
          ? q.selectFrom("person").selectAll().orderBy("name").limit(25).execute()
          : q
              .selectFrom("person")
              .selectAll()
              .where("id", "=", `p${String(r).padStart(3, "0")}`)
              .execute(),
      );
      (r === 0 ? firstRead : laterReads).push(took);
    }
    total.push(now() - started);
    await endPool(pool);
  }
  return {
    pages: n,
    readsPerPage: 30,
    total: stats(total),
    firstReadIncludingConnect: stats(firstRead),
    eachLaterRead: stats(laterReads),
  };
}

/** Whether a one-Sync unit behaves as a transaction through Hyperdrive (src/one-sync.ts). */
async function oneSyncChecks(env: ProofEnv) {
  const pool = poolOf(env, 1);
  const plain = plainPoolOf(env, 1);
  const out: Record<string, unknown> = {};
  const path = {
    sql: "SELECT set_config('search_path', $1, true)",
    parameters: ['"proof_t", extensions'],
  };
  const run = async (name: string, statements: Parameters<typeof oneSync>[1]) => {
    const client = await plain.connect();
    try {
      const { results, txStatus } = await oneSync(client, statements);
      out[name] = {
        ok: true,
        txStatus,
        results: results.map((r) => ({ command: r.command, rows: r.rows })),
      };
    } catch (error) {
      out[name] = {
        ok: false,
        txStatus: (error as { txStatus?: string }).txStatus,
        error: errorOf(error),
      };
    } finally {
      client.release();
    }
  };
  try {
    await run("one", [{ sql: "SELECT 1 AS one", parameters: [] }]);
    await run("two", [
      { sql: "SELECT 1 AS one", parameters: [] },
      { sql: "SELECT $1::int AS two", parameters: [2] },
    ]);
    await run("read", [
      { sql: "SET TRANSACTION ISOLATION LEVEL READ COMMITTED READ ONLY", parameters: [] },
      path,
      {
        sql: "SELECT id, who, current_setting('transaction_read_only') AS ro FROM item WHERE id = $1",
        parameters: ["shared"],
      },
    ]);
    await run("readOnlyRefusesAWrite", [
      { sql: "SET TRANSACTION ISOLATION LEVEL READ COMMITTED READ ONLY", parameters: [] },
      path,
      { sql: "INSERT INTO item (id, who) VALUES ($1, $2)", parameters: ["os0", "t"] },
    ]);
    await run("batch", [
      { sql: "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", parameters: ["proof_t"] },
      path,
      { sql: "INSERT INTO item (id, who) VALUES ($1, $2)", parameters: ["os1", "t"] },
      { sql: "SELECT set_config('proof.marker', 'one-sync', true)", parameters: [] },
      {
        sql: "SELECT pg_backend_pid() AS pid, current_setting('proof.marker', true) AS marker",
        parameters: [],
      },
      {
        sql: "SELECT pg_backend_pid() AS pid, now() = statement_timestamp() AS same_tx_clock",
        parameters: [],
      },
    ]);
    await run("failedBatch", [
      { sql: "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", parameters: ["proof_t"] },
      path,
      { sql: "INSERT INTO item (id, who) VALUES ($1, $2)", parameters: ["os2", "t"] },
      { sql: "INSERT INTO item (id, who) VALUES ($1, $2)", parameters: ["os1", "duplicate"] },
      { sql: "INSERT INTO item (id, who) VALUES ($1, $2)", parameters: ["os3", "t"] },
    ]);
    // The plain connection after the failed units: idle, nothing left open.
    const after = await plain.connect();
    try {
      out.plainConnectionAfterFailures = {
        txStatus: (after as unknown as { _txStatus?: string })._txStatus ?? null,
        inTransaction: (await after.query("SELECT now() = statement_timestamp() AS fresh")).rows[0],
      };
    } finally {
      after.release();
    }
    const { q, db } = handleOf(pool, "proof_t");
    out.kept = (
      await q.selectFrom("item").select("id").where("id", "like", "os%").orderBy("id").execute()
    ).map((r) => r.id);
    await db.batch([q.deleteFrom("item").where("id", "like", "os%")]);
    const client = await pool.connect();
    try {
      out.pathAfter = await rolePath(client);
    } finally {
      client.release();
    }
    return out;
  } finally {
    await endPool(pool);
    await endPool(plain);
  }
}

async function teardown(env: ProofEnv) {
  const pool = poolOf(env, 1);
  try {
    for (const schema of SCHEMAS) await dropSchema(pool, schema);
    const client = await pool.connect();
    try {
      // prepareDatabase set the role's default path; the proof leaves the role as it found it.
      await client.query("ALTER ROLE CURRENT_USER RESET search_path");
      const left = await client.query(
        "SELECT nspname FROM pg_namespace WHERE nspname LIKE 'proof%' OR nspname IN ('extensions', $1) ORDER BY 1",
        [EMPTY_SCHEMA],
      );
      return { schemas: left.rows.map((r) => r.nspname), role: await rolePath(client) };
    } finally {
      client.release();
    }
  } finally {
    await endPool(pool);
  }
}

// ---------------------------------------------------------------------------------------------

function count(url: URL, name: string, fallback: number, max: number): number {
  const value = Number(url.searchParams.get(name) ?? fallback);
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new Error(`${name} must be 1 to ${max}`);
  }
  return value;
}

function sameKey(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export default {
  async fetch(request: Request, env: ProofEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({ ok: true, keySet: Boolean(env.PROOF_KEY) });
    }
    if (!env.PROOF_KEY) return Response.json({ error: "no key set" }, { status: 503 });
    if (!sameKey(request.headers.get("x-proof-key") ?? "", env.PROOF_KEY)) {
      return Response.json({ error: "not found" }, { status: 404 });
    }
    const routes: Record<string, () => Promise<unknown>> = {
      "GET /where": () => where(request),
      "POST /prepare": () => prepare(env),
      "POST /setup": () => setup(env),
      "GET /units": () => units(env),
      "GET /timing": () => timing(env, count(url, "n", 20, 50)),
      "GET /isolation": () => isolation(env),
      "GET /pinned": () => pinned(env),
      "GET /connect": () => connect(env, count(url, "n", 5, 30)),
      "GET /page": () => page(env, count(url, "n", 3, 20)),
      "POST /teardown": () => teardown(env),
      "GET /escaped": async () => escaped,
      "GET /one-sync": () => oneSyncChecks(env),
    };
    const route = routes[`${request.method} ${url.pathname}`];
    if (!route) return Response.json({ error: "not found" }, { status: 404 });
    const started = now();
    try {
      const result = await route();
      return Response.json({
        ok: true,
        ms: Math.round(now() - started),
        result,
        escaped: { unhandled: escaped.unhandled, poolErrors: escaped.poolErrors },
      });
    } catch (error) {
      return Response.json({ ok: false, error: errorOf(error), escaped }, { status: 500 });
    }
  },
} satisfies ExportedHandler<ProofEnv>;
