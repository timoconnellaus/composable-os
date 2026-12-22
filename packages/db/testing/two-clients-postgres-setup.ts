// Before the two-client suites on Postgres (in Node, stage 67 step 10, ADR 1190): builds the
// deployment once for the run (the registry and the clients' schemas, two-clients.ts
// `buildTwoClients`) in the run's own database (`twoClientPostgresUrl`, vitest.ts), then renames
// that database to be the run's template. Each test file makes the run's database again as a copy
// of it (`setUpTwoClients`), where it used to build the registry and four clients' schemas itself.
// The copy has the run's database's name, which is what each client schema's query reader is
// named from (query-reader.ts), so the readers made with the template's schemas are the copies'
// too. After the run, both databases and the readers are dropped.
import type { TestProject } from "vitest/node";
import { createPostgresPool, prepareDatabase } from "../src/postgres.ts";
import { clientSchemaName } from "../src/postgres-fleet.ts";
import { postgresUrl } from "./postgres-url.ts";
import { buildTwoClients, TWO_CLIENTS } from "./two-clients.ts";
import { twoClientPostgresUrl } from "./vitest.ts";

const NAME = /^[a-z_][a-z0-9_]{0,58}$/;

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const url = twoClientPostgresUrl();
  const name = new URL(url).pathname.slice(1);
  if (!NAME.test(name)) throw new Error(`not a database name: ${JSON.stringify(name)}`);
  const template = `${name}_tpl`;
  const server = createPostgresPool(postgresUrl(), { max: 1 });

  const drop = async () => {
    // Each client schema's query reader is a role of the server's, named from the database and
    // the schema (query-sql.ts): dropped with the databases it served.
    const schemas = Object.values(TWO_CLIENTS).map((c) => clientSchemaName(c.id));
    const { rows } = await server.query<{ reader: string }>(
      "SELECT 'cos_q_' || left(md5($1 || '/' || s), 24) AS reader FROM unnest($2::text[]) AS s",
      [name, schemas],
    );
    await server.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await server.query(`DROP DATABASE IF EXISTS "${template}" WITH (FORCE)`);
    for (const { reader } of rows) await server.query(`DROP ROLE IF EXISTS "${reader}"`);
  };

  try {
    await server.query(`CREATE DATABASE "${name}"`);
  } catch (error) {
    await server.end();
    throw new Error(
      `No Postgres for the two-client suites: start one with \`node scripts/postgres.mjs\`, or set COS_POSTGRES_URL (${(error as Error).message})`,
    );
  }
  try {
    const run = createPostgresPool(url, { max: 1 });
    try {
      await prepareDatabase(run);
      await buildTwoClients(run);
    } finally {
      await run.end();
    }
    await server.query(`ALTER DATABASE "${name}" RENAME TO "${template}"`);
    // Nothing connects to it again: a copy is refused while another session is in the template.
    await server.query(`ALTER DATABASE "${template}" WITH ALLOW_CONNECTIONS false`);
    // The run's database is there from the start, as before; each file makes it again.
    await server.query(`CREATE DATABASE "${name}" TEMPLATE "${template}" STRATEGY FILE_COPY`);
  } catch (error) {
    await drop().catch(() => {});
    await server.end();
    throw error;
  }
  project.provide("cosTwoClientTemplate", template);
  project.provide("cosPostgresServerDatabase", new URL(postgresUrl()).pathname.slice(1));

  return async () => {
    try {
      await drop();
    } finally {
      await server.end();
    }
  };
}
