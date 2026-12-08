// Worker-side helpers for the Postgres suites: a pool over the Hyperdrive binding's local
// connection string, and a fresh schema per test file, dropped after it.
import { env } from "cloudflare:workers";
import type { Pool } from "pg";
import { createPostgresPool, createSchema, dropSchema } from "../src/postgres.ts";

/** A pool of `max` pipelined connections through the test Worker's Hyperdrive binding. */
export function testPool(max = 4): Pool {
  return createPostgresPool(env.HYPERDRIVE.connectionString, { max });
}

/**
 * A file of Postgres statements, split at each `;` that ends a line outside a dollar-quoted body
 * (a function's `$$ … $$`). Comment-only lines are dropped. For the baseline and its hand-ported
 * triggers, which are written one statement per line ending (packages/db/postgres/README.md).
 */
export function splitPostgresStatements(text: string): string[] {
  const out: string[] = [];
  let current: string[] = [];
  let inBody = false;
  for (const line of text.split("\n")) {
    if (!inBody && (line.trim() === "" || line.trimStart().startsWith("--"))) continue;
    current.push(line);
    if ((line.match(/\$\$/g)?.length ?? 0) % 2 === 1) inBody = !inBody;
    if (!inBody && line.trimEnd().endsWith(";")) {
      out.push(current.join("\n").trim().replace(/;$/, ""));
      current = [];
    }
  }
  if (current.join("").trim())
    throw new Error(`a statement does not end with ;: ${current.join("\n").slice(0, 200)}`);
  return out;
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
