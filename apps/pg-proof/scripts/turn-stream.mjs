// Stage 72 step 1, the spike: one assistant thread on Node with two web processes, timed.
//
// It asks what the spec's design costs before the thread is built on it: a turn's events written
// to a table in small batches and announced with NOTIFY, heard by another process on its one
// listening connection, which reads the rows and would forward them to the sockets it holds. One
// writer per thread is a Postgres advisory lock held on a connection for the length of the turn.
//
//   node apps/pg-proof/scripts/turn-stream.mjs            (the local Postgres, 127.0.0.1:54329)
//   COS_SPIKE_DATABASE_URL=postgres://... node ...        (another server)
//
// It makes a database of its own (cos_spike_turn_stream_<pid>) and drops it after. The two "web
// processes" are child processes of this script (`fork`), each with its own pool and listening
// connection, as the fleet's web processes would have. Results go to stdout as a table; the
// figures in docs/research/assistant-on-node-spike.md are from a run of it.
import { fork } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";

const ADMIN_URL =
  process.env.COS_SPIKE_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54329/postgres";
const CHANNEL = "cos_turn";
const THREAD = "user:spike";
/** The advisory lock's key for a thread: one 64-bit number from its name. */
const LOCK_SQL = "SELECT pg_try_advisory_lock(hashtextextended($1, 0)) AS ok";

// -------------------------------------------------------------------------------------------
// The two processes

/**
 * The web process that took the message: takes the thread's lock on a connection it holds, then
 * writes the turn's events (`count` tokens, one every `gapMs`) in batches of `batch` (or after
 * `flushMs`, whichever is first), each batch one transaction with its NOTIFY.
 */
async function writer(url) {
  const pool = new pg.Pool({ connectionString: url, max: 4 });
  const held = await pool.connect();
  process.on("message", async (task) => {
    if (task.type === "lock") {
      const { rows } = await held.query(LOCK_SQL, [THREAD]);
      process.send({ type: "locked", ok: rows[0].ok });
      return;
    }
    if (task.type === "unlock") {
      await held.query("SELECT pg_advisory_unlock_all()");
      process.send({ type: "unlocked" });
      return;
    }
    if (task.type === "turn") {
      const { count, gapMs, batch, flushMs, turn } = task;
      let seq = 0;
      let pending = [];
      let firstAt = 0;
      let writes = 0;
      const flush = async () => {
        if (!pending.length) return;
        const rows = pending;
        pending = [];
        const values = [];
        const params = [];
        for (const event of rows) {
          params.push(THREAD, turn, event.seq, JSON.stringify(event));
          const n = params.length;
          values.push(`($${n - 3}, $${n - 2}, $${n - 1}, $${n}::jsonb)`);
        }
        const last = rows.at(-1).seq;
        // One transaction: the rows and the notice, delivered when it commits.
        await pool.query(
          `WITH ins AS (INSERT INTO spike.turn_events (thread, turn, seq, event) VALUES ${values.join(", ")})
           SELECT pg_notify($${params.length + 1}, $${params.length + 2})`,
          [...params, CHANNEL, `spike:${THREAD}:${last}`],
        );
        writes += 1;
      };
      const started = performance.now();
      for (let i = 0; i < count; i += 1) {
        await sleep(gapMs);
        seq += 1;
        pending.push({ seq, type: "text", text: "word ", at: Date.now() });
        if (pending.length === 1) firstAt = performance.now();
        if (pending.length >= batch || performance.now() - firstAt >= flushMs) await flush();
      }
      await flush();
      process.send({ type: "wrote", writes, ms: performance.now() - started });
      return;
    }
    if (task.type === "die") {
      // A crash or a deploy's restart: the process ends without unlocking.
      process.exit(1);
    }
  });
  process.send({ type: "ready" });
}

/**
 * Another web process, holding a window's socket for the same person: hears the notices on its
 * one listening connection, reads the rows after the last it forwarded and timestamps each event.
 */
async function reader(url) {
  const pool = new pg.Pool({ connectionString: url, max: 4 });
  const listener = new pg.Client({ connectionString: url });
  await listener.connect();
  let after = 0;
  let reading = null;
  let again = false;
  let delays = [];
  let reads = 0;
  const read = async () => {
    if (reading) {
      again = true;
      return reading;
    }
    reading = (async () => {
      do {
        again = false;
        const { rows } = await pool.query(
          "SELECT seq, event FROM spike.turn_events WHERE thread = $1 AND seq > $2 ORDER BY seq",
          [THREAD, after],
        );
        reads += 1;
        const now = Date.now();
        for (const row of rows) {
          delays.push(now - row.event.at);
          after = row.seq;
        }
      } while (again);
    })().finally(() => {
      reading = null;
    });
    return reading;
  };
  listener.on("notification", () => {
    read().catch((error) => process.send({ type: "error", message: String(error) }));
  });
  await listener.query(`LISTEN ${CHANNEL}`);
  process.on("message", async (task) => {
    if (task.type === "reset") {
      after = 0;
      delays = [];
      reads = 0;
      process.send({ type: "reset" });
    } else if (task.type === "report") {
      await read();
      process.send({ type: "report", delays, reads });
    } else if (task.type === "lock") {
      const client = await pool.connect();
      try {
        const { rows } = await client.query(LOCK_SQL, [THREAD]);
        if (rows[0].ok) await client.query("SELECT pg_advisory_unlock_all()");
        process.send({ type: "locked", ok: rows[0].ok });
      } finally {
        client.release();
      }
    }
  });
  process.send({ type: "ready" });
}

// -------------------------------------------------------------------------------------------
// The run

function child(kind, url) {
  const proc = fork(new URL(import.meta.url).pathname, [kind, url], { stdio: "inherit" });
  const waiting = [];
  proc.on("message", (message) => {
    if (message.type === "error") console.error(kind, message.message);
    const at = waiting.findIndex((w) => w.type === message.type);
    if (at >= 0) waiting.splice(at, 1)[0].resolve(message);
  });
  const next = (type) => new Promise((resolve) => waiting.push({ type, resolve }));
  return {
    proc,
    next,
    async ask(task, answer) {
      const reply = next(answer);
      proc.send(task);
      return reply;
    },
  };
}

const pct = (sorted, p) =>
  sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];

async function stats(admin, dbName) {
  const { rows } = await admin.query(
    `SELECT xact_commit::bigint AS commits, tup_inserted::bigint AS inserted,
            pg_current_wal_lsn() AS lsn
     FROM pg_stat_database WHERE datname = $1`,
    [dbName],
  );
  return rows[0];
}

async function walBytes(admin, from, to) {
  const { rows } = await admin.query("SELECT pg_wal_lsn_diff($1, $2)::bigint AS bytes", [to, from]);
  return Number(rows[0].bytes);
}

async function main() {
  const dbName = `cos_spike_turn_stream_${process.pid}`;
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${dbName}`);
  const url = ADMIN_URL.replace(/\/[^/]*$/, `/${dbName}`);
  const setup = new pg.Client({ connectionString: url });
  await setup.connect();
  // A schema of its own: the server's search path may name none that exists.
  await setup.query("CREATE SCHEMA spike");
  await setup.query(`CREATE TABLE spike.turn_events (
    thread text NOT NULL, turn int NOT NULL, seq int NOT NULL, event jsonb NOT NULL,
    PRIMARY KEY (thread, seq))`);
  await setup.end();

  const writerProc = child("writer", url);
  const readerProc = child("reader", url);
  await Promise.all([writerProc.next("ready"), readerProc.next("ready")]);

  try {
    // One writer per thread.
    const first = await writerProc.ask({ type: "lock" }, "locked");
    const second = await readerProc.ask({ type: "lock" }, "locked");
    console.log(`lock: first process took it: ${first.ok}; second refused: ${!second.ok}`);

    // A turn of 400 tokens at 50 a second (a fast model's stream), at several batch sizes.
    const runs = [
      { batch: 1, flushMs: 1_000 },
      { batch: 4, flushMs: 1_000 },
      { batch: 8, flushMs: 1_000 },
      { batch: 16, flushMs: 1_000 },
      { batch: 1_000, flushMs: 50 },
      { batch: 1_000, flushMs: 100 },
      { batch: 1_000, flushMs: 250 },
    ];
    const count = Number(process.env.COS_SPIKE_TOKENS ?? 400);
    const gapMs = Number(process.env.COS_SPIKE_GAP_MS ?? 20);
    console.log(
      `\na turn of ${count} events, one every ${gapMs} ms, written by one process and read by the other\n`,
    );
    console.log(
      "batch      | writes | p50 ms | p95 ms | max ms | commits | rows | WAL KB | reader reads",
    );
    let turn = 0;
    for (const run of runs) {
      turn += 1;
      await admin.query("SELECT pg_stat_clear_snapshot()");
      await setup_clear(url);
      await readerProc.ask({ type: "reset" }, "reset");
      await sleep(200);
      const before = await stats(admin, dbName);
      const wrote = await writerProc.ask({ type: "turn", count, gapMs, turn, ...run }, "wrote");
      await sleep(300);
      const report = await readerProc.ask({ type: "report" }, "report");
      await sleep(600); // pg_stat_database is updated by the backends at most every 500 ms
      const after = await stats(admin, dbName);
      const sorted = [...report.delays].sort((a, b) => a - b);
      const label = run.batch >= 1_000 ? `${run.flushMs} ms` : `${run.batch} events`;
      console.log(
        [
          label.padEnd(10),
          String(wrote.writes).padStart(6),
          String(pct(sorted, 50)).padStart(6),
          String(pct(sorted, 95)).padStart(6),
          String(sorted.at(-1)).padStart(6),
          String(Number(after.commits) - Number(before.commits)).padStart(7),
          String(Number(after.inserted) - Number(before.inserted)).padStart(4),
          String(Math.round((await walBytes(admin, before.lsn, after.lsn)) / 1024)).padStart(6),
          String(report.reads).padStart(12),
        ].join(" | "),
        report.delays.length === count ? "" : ` (heard ${report.delays.length} of ${count})`,
      );
    }

    // A crash mid-turn frees the thread: the lock goes with the connection.
    writerProc.proc.send({ type: "die" });
    const died = performance.now();
    await new Promise((resolve) => writerProc.proc.once("exit", resolve));
    let freedAfter = null;
    for (let i = 0; i < 100; i += 1) {
      const attempt = await readerProc.ask({ type: "lock" }, "locked");
      if (attempt.ok) {
        freedAfter = Math.round(performance.now() - died);
        break;
      }
      await sleep(50);
    }
    console.log(`\nthe writer killed mid-turn: the lock was free again after ${freedAfter} ms`);
  } finally {
    writerProc.proc.kill();
    readerProc.proc.kill();
    await sleep(200);
    await admin.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await admin.end();
  }
}

async function setup_clear(url) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query("TRUNCATE spike.turn_events");
  await client.end();
}

const role = process.argv[2];
if (role === "writer") await writer(process.argv[3]);
else if (role === "reader") await reader(process.argv[3]);
else await main();
