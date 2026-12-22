// An empty local database with the core schema applied, for the dry-run reconcile of
// `cos ext check`: PGlite, Postgres compiled to WebAssembly, in this process, built from the
// Postgres baseline and reached through the host's own Postgres handle over PGlite's socket
// server, so the reconciler runs the statements it runs on Neon.
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import type { CoreDatabase } from "@composable-os/db";
import type { CompiledQuery, Kysely } from "kysely";

export interface LocalDb {
  db: Kysely<CoreDatabase>;
  /** Runs statements as one transaction. */
  batch(statements: readonly CompiledQuery[]): void | Promise<void>;
  close(): void | Promise<void>;
}

/** The client schema the local Postgres builds (a plain name, as a client's `c_<id>` is). */
const LOCAL_SCHEMA = "c_local";

/** The baseline's files under `dir` (packages/db/postgres) by their path there, the registry's left out. */
function baselineFiles(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.(sql|tsv)$/.test(entry.name)) {
        const name = relative(dir, path).split(sep).join("/");
        if (name !== "registry.sql") out[name] = readFileSync(path, "utf8");
      }
    }
  };
  walk(dir);
  return out;
}

/**
 * A module of PGlite's: as this package finds it, or else from the repository the command runs in
 * (a client's, where the installed cos is bundled and PGlite is the repository's own), or a clear
 * refusal when neither has it.
 */
async function load<T>(name: string, importer: () => Promise<T>): Promise<T> {
  try {
    return await importer();
  } catch {
    // Not beside this module: the repository's.
  }
  try {
    const path = createRequire(join(process.cwd(), "package.json")).resolve(name);
    return (await import(pathToFileURL(path).href)) as T;
  } catch (error) {
    throw new Error(
      `cos ext check needs ${name} installed (add @electric-sql/pglite and @electric-sql/pglite-socket to devDependencies): ${(error as Error).message}`,
    );
  }
}

/**
 * The core schema on Postgres in PGlite, in memory: the baseline in `postgresDir` (tables, seed
 * rows, search, views, triggers) and the migrations after it, built in transactions of 40 statements as a client's schema is,
 * and the host's handle (`createPostgresCrmDb`) on it, so a batch is one unit under the client's
 * lock with its path set, as on Neon. PGlite is one connection: the pool holds one.
 */
export async function createLocalPostgresDb(postgresDir: string): Promise<LocalDb> {
  const { PGlite } = await load("@electric-sql/pglite", () => import("@electric-sql/pglite"));
  const { PGLiteSocketServer } = await load(
    "@electric-sql/pglite-socket",
    () => import("@electric-sql/pglite-socket"),
  );
  const handle = await import("@composable-os/db/postgres");
  const { baselineFrom, migrationsFrom } = await import("@composable-os/db/postgres-files");
  const pglite = await PGlite.create();
  const server = new PGLiteSocketServer({ db: pglite, host: "127.0.0.1", port: 0 });
  await server.start();
  const pool = handle.createPostgresPool(`postgres://postgres@${server.getServerConn()}/postgres`, {
    max: 1,
  });
  const close = async () => {
    await pool.end().catch(() => {});
    await server.stop().catch(() => {});
    await pglite.close().catch(() => {});
  };
  try {
    await handle.prepareDatabase(pool);
    const client = await pool.connect();
    try {
      await client.query(`CREATE SCHEMA "${LOCAL_SCHEMA}"`);
      // The baseline, then the migrations after it (postgres/migrations/), as a client's schema
      // has them once `cos client add` has run.
      const files = baselineFiles(postgresDir);
      const statements = [
        ...baselineFrom(files).statements,
        ...migrationsFrom(files).flatMap((m) => m.queries),
      ];
      const path = `SET LOCAL search_path TO "${LOCAL_SCHEMA}", ${handle.EXTENSIONS_SCHEMA}`;
      for (let i = 0; i < statements.length; i += 40) {
        await client.query(["BEGIN", path, ...statements.slice(i, i + 40), "COMMIT"].join(";\n"));
      }
    } finally {
      client.release();
    }
  } catch (error) {
    await close();
    throw error;
  }
  const crm = handle.createPostgresCrmDb({ connection: pool, schema: LOCAL_SCHEMA });
  return {
    db: crm.query,
    batch: (statements) => crm.batch(statements),
    close,
  };
}
