// A test file's own database on Postgres (ADR 1190): a copy of the run's template
// (postgres-template-setup.ts), made before the file and dropped after it. Imported first by a
// suite's setup file, it points `env.HYPERDRIVE` at the file's database before any module reads
// it, so the handle, a test's own pool and the code under test all reach the file's database; the
// server's own database (the binding as configured) is used only to make and drop the copy.
//
// The copy's schema is FILE_SCHEMA, the whole baseline as `buildSchema` leaves it. What a template
// does not copy is made here: the schema's query reader, a role of the server's named from the
// database (query-reader.ts), made for each copy as createClientSchema makes a client's.
import { env } from "cloudflare:workers";
import pg from "pg";
import { inject } from "vitest";
import { addQueryReader } from "./postgres-baseline.ts";
import { FILE_SCHEMA, runOf } from "./postgres-template-names.ts";

declare module "vitest" {
  interface ProvidedContext {
    /** The run's template database (postgres-template-setup.ts). */
    cosPostgresTemplate: string;
  }
}

export { FILE_SCHEMA };

const bindings = env as unknown as Record<string, unknown>;
const server = bindings.HYPERDRIVE as Hyperdrive | undefined;
if (!server) throw new Error("A Postgres test file needs a HYPERDRIVE binding (testing/vitest.ts)");

// A suite with no template (the two-client suites, whose files share the run's database) can still
// load a module that imports this one: the binding is then left as it is, and only
// makeFileDatabase refuses.
const template = inject("cosPostgresTemplate") as string | undefined;
const run = template ? runOf(template)?.run : undefined;

/** The file's database: the run's name and a random part (postgres-template-names.ts). */
export const fileDatabase = `${run ?? "cos_t_none"}_f${crypto.getRandomValues(new Uint32Array(2)).join("")}`;

const serverUrl = server.connectionString;
const fileUrl = new URL(serverUrl);
fileUrl.pathname = `/${fileDatabase}`;

/**
 * The binding as the file sees it: the same Hyperdrive (its socket, its user), naming the file's
 * database. A connection's database is the one its startup message names, so only the name changes.
 */
const fileHyperdrive = new Proxy(server, {
  get(target, key) {
    if (key === "connectionString") return fileUrl.toString();
    if (key === "database") return fileDatabase;
    const value = Reflect.get(target, key, target);
    return typeof value === "function" ? value.bind(target) : value;
  },
});
if (run) {
  bindings.HYPERDRIVE = fileHyperdrive;
  if (bindings.HYPERDRIVE !== fileHyperdrive) {
    throw new Error("env.HYPERDRIVE could not be pointed at the test file's database");
  }
}

const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`;

async function on<T>(connectionString: string, use: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString });
  // A connection closed under a statement emits "error" as well as failing it.
  client.on("error", () => {});
  await client.connect();
  try {
    return await use(client);
  } finally {
    await client.end().catch(() => {});
  }
}

/** SQLSTATE for a template another session is in (two copies begun at the same moment). */
const SOURCE_IN_USE = "55006";

/**
 * Makes the file's database: a copy of the template, and its schema's query reader. Call it in a
 * `beforeAll` of the suite's setup file.
 */
export async function makeFileDatabase(): Promise<void> {
  if (!template || !run) {
    throw new Error(
      "No template database for the run: the suite's globalSetup needs testing/postgres-template-setup.ts",
    );
  }
  await on(serverUrl, async (client) => {
    for (let attempt = 1; ; attempt += 1) {
      try {
        // FILE_COPY: the template's files copied as they are, about half a second for the whole
        // baseline; the default (WAL_LOG, Postgres 15 and later) writes every page through the WAL
        // and took about four times as long.
        await client.query(
          `CREATE DATABASE ${quoted(fileDatabase)} TEMPLATE ${quoted(template)} STRATEGY FILE_COPY`,
        );
        return;
      } catch (error) {
        if ((error as { code?: string }).code !== SOURCE_IN_USE || attempt >= 20) throw error;
        await new Promise((resolve) => setTimeout(resolve, 100 + Math.random() * 200));
      }
    }
  });
  await on(fileUrl.toString(), (client) => addQueryReader(client, FILE_SCHEMA));
}

/**
 * Drops the file's database, every schema the file made in it, and the query readers made there
 * (its own and any a test made with a client's schema): roles are the server's, so each is found
 * while the database is there and dropped once it is gone.
 */
export async function dropFileDatabase(): Promise<void> {
  if (!run) return;
  const readers = await on(fileUrl.toString(), async (client) => {
    const { rows } = await client.query<{ reader: string }>(
      `SELECT DISTINCT r.rolname AS reader FROM pg_catalog.pg_proc p
         JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
         WHERE p.proname = 'cos_query' AND p.prosecdef AND r.rolname LIKE 'cos\\_q\\_%'`,
    );
    return rows.map((row) => row.reader);
  }).catch(() => [] as string[]);
  await on(serverUrl, async (client) => {
    await client.query(`DROP DATABASE IF EXISTS ${quoted(fileDatabase)} WITH (FORCE)`);
    for (const reader of readers) await client.query(`DROP ROLE IF EXISTS ${quoted(reader)}`);
  });
}
