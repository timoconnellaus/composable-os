// Before the two-client suites on Postgres (in Node, stage 67 step 10): makes the run's own
// database (`twoClientPostgresUrl`, vitest.ts) on the server and readies it for the handle; drops
// it after the run. setUpTwoClients (two-clients.ts) makes the registry and the clients' schemas in
// it for each test file.
import { createPostgresPool, prepareDatabase } from "../src/postgres.ts";
import { clientSchemaName } from "../src/postgres-fleet.ts";
import { postgresUrl } from "./postgres-url.ts";
import { TWO_CLIENTS } from "./two-clients.ts";
import { twoClientPostgresUrl } from "./vitest.ts";

const NAME = /^[a-z_][a-z0-9_]{0,62}$/;

export default async function setup(): Promise<() => Promise<void>> {
  const url = twoClientPostgresUrl();
  const name = new URL(url).pathname.slice(1);
  if (!NAME.test(name)) throw new Error(`not a database name: ${JSON.stringify(name)}`);
  const server = createPostgresPool(postgresUrl(), { max: 1 });
  try {
    await server.query(`CREATE DATABASE "${name}"`);
  } catch (error) {
    await server.end();
    throw new Error(
      `No Postgres for the two-client suites: start one with \`node scripts/postgres.mjs\`, or set COS_POSTGRES_URL (${(error as Error).message})`,
    );
  }
  const run = createPostgresPool(url, { max: 1 });
  try {
    await prepareDatabase(run);
  } finally {
    await run.end();
  }
  return async () => {
    try {
      // Each client schema's query reader is a role of the server's, named from the database and
      // the schema (query-sql.ts): dropped with the database it served.
      const schemas = Object.values(TWO_CLIENTS).map((c) => clientSchemaName(c.id));
      const { rows } = await server.query<{ reader: string }>(
        "SELECT 'cos_q_' || left(md5($1 || '/' || s), 24) AS reader FROM unnest($2::text[]) AS s",
        [name, schemas],
      );
      await server.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      for (const { reader } of rows) await server.query(`DROP ROLE IF EXISTS "${reader}"`);
    } finally {
      await server.end();
    }
  };
}
