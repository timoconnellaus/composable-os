// The schema this test file runs in (stage 67 step 1): one per file, a fresh name each run.
import { env } from "cloudflare:workers";
import { createPostgresCrmDb, createPostgresPool } from "@composable-os/db/postgres";

export const pool = createPostgresPool(env.HYPERDRIVE.connectionString, { max: 4 });

export const schema = `t_${crypto.getRandomValues(new Uint32Array(2)).join("")}`;

/** The handle the code under test is given: the file's schema on Postgres. */
export const db = createPostgresCrmDb({ connection: pool, schema });

const others = new Set<string>();

/** A second schema the file made (`secondDatabase`), dropped after it with its own. */
export function alsoDrop(name: string): void {
  others.add(name);
}

/** The schemas to drop after the file: the second ones first, then its own. */
export function schemasToDrop(): string[] {
  return [...others, schema];
}
