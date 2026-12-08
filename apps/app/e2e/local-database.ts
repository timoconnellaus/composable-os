// What a spec writes straight into the dev server's database, for a row no operation makes (a
// personal link's token, which only routine mail mints): the local D1, as scripts/dev-setup.mjs
// writes it; on Postgres (COS_DEV_DATABASE=postgres, stage 67 step 12) the e2e run's own schema,
// which e2e/dev-server.mjs builds and names.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEV_SCHEMA_VARIABLE, devDatabase, e2ePort } from "../dev-database.ts";
import { e2eSchemaName } from "./dev-server.mjs";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The environment a command that writes the dev server's database runs with (its schema, on Postgres). */
function databaseEnv(): NodeJS.ProcessEnv {
  if (devDatabase(process.env) !== "postgres") return process.env;
  return { ...process.env, [DEV_SCHEMA_VARIABLE]: e2eSchemaName(e2ePort(process.env)) };
}

/** The deterministic demo seed (packages/db/scripts/seed.ts, idempotent) into the dev server's database. */
export function seedLocal(): void {
  execFileSync("pnpm", ["--filter", "@composable-os/db", "seed"], {
    cwd: join(APP, "../.."),
    stdio: "ignore",
    env: databaseEnv(),
  });
}

/** Runs `sql` (statements in the form both databases read) on the dev server's database. */
export function localSql(sql: string): void {
  if (devDatabase(process.env) === "postgres") {
    const schema = e2eSchemaName(e2ePort(process.env));
    execFileSync(
      process.execPath,
      [join(APP, "../../scripts/dev-postgres.mjs"), "--sql", sql, "--schema", schema],
      { stdio: "pipe", env: databaseEnv() },
    );
    return;
  }
  execFileSync("pnpm", ["exec", "wrangler", "d1", "execute", "DB", "--local", "--command", sql], {
    cwd: APP,
    stdio: "pipe",
    env: { ...process.env, CI: "true" },
  });
}
