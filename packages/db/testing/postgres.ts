// Worker-side helpers for the Postgres suites: a pool over the Hyperdrive binding's local
// connection string, and a fresh schema per test file, dropped after it.
import { env } from "cloudflare:workers";
import type { Pool } from "pg";
import { createPostgresPool, createSchema, dropSchema } from "../src/postgres.ts";

export { splitPostgresStatements } from "../src/postgres-files.ts";

/** A pool of `max` pipelined connections through the test Worker's Hyperdrive binding. */
export function testPool(max = 4): Pool {
  return createPostgresPool(env.HYPERDRIVE.connectionString, { max });
}

let counter = 0;

/** A schema name no other test file uses: `prefix` and a random suffix. */
export function uniqueSchema(prefix = "t"): string {
  counter += 1;
  const random = crypto.getRandomValues(new Uint32Array(2)).join("");
  return `${prefix}_${random}_${counter}`.slice(0, 63);
}

/** Makes an empty schema for a test file; the returned function drops it. */
export async function freshSchema(
  pool: Pool,
  prefix = "t",
): Promise<{ schema: string; drop(): Promise<void> }> {
  const schema = uniqueSchema(prefix);
  await createSchema(pool, schema);
  return { schema, drop: () => dropSchema(pool, schema) };
}
