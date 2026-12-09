// What a spec writes straight into the dev server's database, for a row no operation makes (a
// personal link's token, which only routine mail mints): the e2e run's own schema in the local
// Postgres, which e2e/dev-server.mjs builds and names.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEV_SCHEMA_VARIABLE, e2ePort } from "../dev-database.ts";
import { e2eSchemaName } from "./dev-server.mjs";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The environment a command that writes the dev server's database runs with (its schema). */
function databaseEnv(): NodeJS.ProcessEnv {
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

/** Runs `sql` on the dev server's database, in the e2e run's schema. */
export function localSql(sql: string): void {
  const schema = e2eSchemaName(e2ePort(process.env));
  execFileSync(
    process.execPath,
    [join(APP, "../../scripts/dev-postgres.mjs"), "--sql", sql, "--schema", schema],
    { stdio: "pipe", env: databaseEnv() },
  );
}
