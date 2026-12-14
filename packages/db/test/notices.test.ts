// Notices between processes (stage 68 step 5, src/notices.ts; criterion 7's "a notice sent by one
// process is received by the other, and a listener whose connection was cut catches up"). Two
// `createNotices` are two processes' connections; the channels are named per test, since other
// runs may share the server's database.
import { CompiledQuery } from "kysely";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import {
  assertChannel,
  createNotices,
  NOTICE_PAYLOAD_MAX_BYTES,
  type Notices,
  notifyStatement,
} from "../src/notices.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { env } from "../testing/env.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";

const pool = testPool(2);
const connectionString = env.HYPERDRIVE.connectionString;
let db: CrmDb;
let drop: () => Promise<void>;
const opened: Notices[] = [];

const notices = () => {
  const made = createNotices({ connectionString, reconnectMs: 20 });
  opened.push(made);
  return made;
};

let n = 0;
const channel = () => {
  n += 1;
  return `cos_t_${crypto.getRandomValues(new Uint32Array(1))[0]}_${n}`;
};

/** Resolves with the first `count` payloads `listener` hears on `on`. */
async function hearing(listener: Notices, on: string, count = 1) {
  const heard: string[] = [];
  let done!: (payloads: string[]) => void;
  const all = new Promise<string[]>((resolve) => {
    done = resolve;
  });
  await listener.listen(on, (payload) => {
    heard.push(payload);
    if (heard.length === count) done([...heard]);
  });
  return { heard, all };
}

const within = <T>(promise: Promise<T>, ms = 5_000) =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`not within ${ms} ms`)), ms),
    ),
  ]);

beforeAll(async () => {
  const fresh = await freshSchema(pool, "notices");
  drop = fresh.drop;
  db = createPostgresCrmDb({ connection: pool, schema: fresh.schema });
});

afterEach(async () => {
  await Promise.all(opened.splice(0).map((made) => made.close()));
});

afterAll(async () => {
  await drop?.();
  await pool.end();
});

describe("notices", () => {
  it("a notice sent by one process is heard by another", async () => {
    const on = channel();
    const web = notices();
    const worker = notices();
    const { all } = await hearing(worker, on, 2);
    await web.notify(on, "client-a");
    await web.notify(on, "client-b");
    expect(await within(all)).toEqual(["client-a", "client-b"]);
  });

  it("is delivered when the batch it is in commits, and never when it rolls back", async () => {
    const on = channel();
    const worker = notices();
    const { heard, all } = await hearing(worker, on, 2);
    await db.batch([notifyStatement(on, "committed")]);
    await expect(
      db.batch([notifyStatement(on, "rolled-back"), CompiledQuery.raw("SELECT 1 / 0")]),
    ).rejects.toThrow();
    // A marker after the rollback: once it is heard, a notice of the rolled-back batch would
    // have been heard before it.
    await notices().notify(on, "marker");
    expect(await within(all)).toEqual(["committed", "marker"]);
    expect(heard).not.toContain("rolled-back");
  });

  it("opens a cut connection again, listens again and tells each listener to catch up", async () => {
    const on = channel();
    const worker = notices();
    const heard: string[] = [];
    let caughtUp = 0;
    let caught!: () => void;
    const caughtUpOnce = new Promise<void>((resolve) => {
      caught = resolve;
    });
    await worker.listen(on, (payload) => void heard.push(payload), {
      catchUp: () => {
        caughtUp += 1;
        caught();
      },
    });
    const before = worker.pid();
    expect(before).not.toBeNull();
    // Another session ends the listening connection's server process: the connection is cut.
    const admin = notices();
    await admin.notify(on, "before");
    await within(
      (async () => {
        while (!heard.includes("before")) await new Promise((r) => setTimeout(r, 10));
      })(),
    );
    const client = await pool.connect();
    try {
      await client.query("SELECT pg_terminate_backend($1)", [before]);
    } finally {
      client.release();
    }
    await within(caughtUpOnce);
    expect(caughtUp).toBe(1);
    expect(worker.pid()).not.toBe(before);
    // Listening again: a notice after the reconnect is heard.
    await admin.notify(on, "after");
    await within(
      (async () => {
        while (!heard.includes("after")) await new Promise((r) => setTimeout(r, 10));
      })(),
    );
    expect(heard).toEqual(["before", "after"]);
  });

  it("stops hearing a channel when its listener stops", async () => {
    const on = channel();
    const other = channel();
    const worker = notices();
    const heard: string[] = [];
    const stop = await worker.listen(on, (payload) => void heard.push(payload));
    const { all } = await hearing(worker, other);
    await stop();
    const web = notices();
    await web.notify(on, "unheard");
    await web.notify(other, "marker");
    expect(await within(all)).toEqual(["marker"]);
    expect(heard).toEqual([]);
  });

  it("refuses a payload past Postgres's limit and a channel that is not a plain name", async () => {
    expect(() => notifyStatement("cos_jobs", "x".repeat(NOTICE_PAYLOAD_MAX_BYTES + 1))).toThrow(
      /a hint/,
    );
    expect(() => assertChannel('jobs"; DROP TABLE x; --')).toThrow(/not a notice channel/);
    await expect(notices().notify("Jobs", "x")).rejects.toThrow(/not a notice channel/);
  });
});
