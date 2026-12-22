// The Node host's database (stage 68 step 7): each process opens one pool in place of Hyperdrive
// (`pooledDatabase`), and every handle made over its binding takes its connections from that pool,
// so units reuse connections instead of opening one each.

import { afterAll, describe, expect, it } from "vitest";
import { hyperdriveConnection, pooledDatabase } from "../src/postgres-fleet.ts";
import { env } from "../testing/env.ts";

const url = (env.HYPERDRIVE as unknown as { connectionString: string }).connectionString;
const database = pooledDatabase(url, { max: 2 });

afterAll(() => database.close());

describe("a process's pool", () => {
  it("is the connection every handle over its binding resolves to", () => {
    expect(hyperdriveConnection(database.binding)).toBe(database.pool);
  });

  it("reuses its connections: units one after another hold one", async () => {
    const connection = hyperdriveConnection(database.binding);
    const pids = new Set<number>();
    for (let i = 0; i < 5; i++) {
      const client = await connection.connect();
      const { rows } = await client.query<{ pid: number }>("select pg_backend_pid() as pid");
      pids.add(Number(rows[0]?.pid));
      client.release();
    }
    expect(pids.size).toBe(1);
    expect(database.pool.totalCount).toBe(1);
  });

  it("holds at most its size, a setting", async () => {
    const small = pooledDatabase(url, { max: 1 });
    try {
      const a = await small.pool.connect();
      const waiting = small.pool.connect();
      expect(small.pool.totalCount).toBe(1);
      a.release();
      (await waiting).release();
    } finally {
      await small.close();
    }
  });
});
