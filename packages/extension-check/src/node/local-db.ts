// An empty local database with the core schema applied, for the dry-run reconcile of
// `cos ext check`: Node's built-in SQLite behind the two D1 methods the Kysely dialect in
// @composable-os/db uses, so the reconciler runs the same queries it runs on D1. With `--postgres`
// (stage 67 step 7), PGlite: Postgres compiled to WebAssembly, in this process, built from the
// Postgres baseline and reached through the host's own Postgres handle over PGlite's socket
// server, so the reconciler runs the statements it runs on Neon.
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { type CoreDatabase, createDb } from "@composable-os/db";
import type { CompiledQuery, Kysely } from "kysely";

function param(value: unknown): SQLInputValue {
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value === undefined) return null;
  return value as SQLInputValue;
}

export interface LocalDb {
  db: Kysely<CoreDatabase>;
  /** Runs statements as one transaction, as a D1 batch does. */
  batch(statements: readonly CompiledQuery[]): void | Promise<void>;
  close(): void | Promise<void>;
}

/** node:sqlite, loaded without its "experimental feature" warning on every run of the command. */
async function openMemoryDatabase(): Promise<DatabaseSync> {
  const emitWarning = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    const text = typeof warning === "string" ? warning : warning.message;
    if (text.includes("SQLite is an experimental feature")) return;
    (emitWarning as (...args: unknown[]) => void).call(process, warning, ...rest);
  }) as typeof process.emitWarning;
  try {
    const { DatabaseSync } = await import("node:sqlite");
    return new DatabaseSync(":memory:");
  } finally {
    process.emitWarning = emitWarning;
  }
}

export async function createLocalDb(migrationsDir: string): Promise<LocalDb> {
  const sqlite = await openMemoryDatabase();
  for (const file of readdirSync(migrationsDir).sort()) {
    if (file.endsWith(".sql")) sqlite.exec(readFileSync(join(migrationsDir, file), "utf8"));
  }
  const d1 = {
    prepare(sql: string) {
      let params: SQLInputValue[] = [];
      const statement = {
        bind(...values: unknown[]) {
          params = values.map(param);
          return statement;
        },
        async all() {
          const prepared = sqlite.prepare(sql);
          if (prepared.columns().length) {
            return { results: prepared.all(...params), meta: { changes: 0 } };
          }
          const { changes, lastInsertRowid } = prepared.run(...params);
          return {
            results: [],
            meta: { changes: Number(changes), last_row_id: Number(lastInsertRowid) },
          };
        },
      };
      return statement;
    },
  };
  return {
    // The dialect calls only prepare().bind().all(); the rest of D1Database is not needed here.
    db: createDb(d1 as unknown as D1Database),
    batch(statements) {
      sqlite.exec("BEGIN");
      try {
        for (const statement of statements) {
          sqlite.prepare(statement.sql).run(...statement.parameters.map(param));
        }
        sqlite.exec("COMMIT");
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
    close: () => sqlite.close(),
  };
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
      `--postgres needs ${name} installed (add @electric-sql/pglite and @electric-sql/pglite-socket to devDependencies): ${(error as Error).message}`,
    );
  }
}

/**
 * The core schema on Postgres in PGlite, in memory: the baseline in `postgresDir` (tables, seed
 * rows, search, views, triggers), built in transactions of 40 statements as a client's schema is,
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
  const { baselineFrom } = await import("@composable-os/db/postgres-files");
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
      const statements = baselineFrom(baselineFiles(postgresDir)).statements;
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
