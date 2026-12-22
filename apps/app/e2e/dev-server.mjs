// The e2e suite's web server: the host on Node as `pnpm dev` runs it (node/dev.mjs, stage 68 steps
// 7 and 12), its output passed through unchanged and kept, each line with its time, in SERVER_LOG.
// The Workers runtime's crash watch went with workerd (stage 68 step 12): on Node the host is the
// server's own process, and if it exits the run stops there.
import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { DEV_SCHEMA_VARIABLE, devPostgresUrl, devSchemaName } from "../dev-database.ts";

const here = dirname(fileURLToPath(import.meta.url));
/**
 * Everything the dev server printed, each line with its time: Playwright drops a web server's
 * stdout, so a request that never answered left nothing in CI's log. CI keeps it with a failed
 * shard's report.
 */
export const SERVER_LOG = join(here, ".dev-server", "server.log");

/** The e2e run's schema on Postgres for the dev server on `port` (what local-database.ts writes to). */
export function e2eSchemaName(port) {
  return devSchemaName(join(here, "../.."), "e2e", port);
}

/**
 * A schema of this run's own (apps/app/dev-database.ts), named after the checkout and the port,
 * dropped and built fresh from the baseline before the server starts (Playwright starts the web
 * server before global setup).
 */
async function postgresSchema() {
  const { ensureContainer, prepareDevPostgres } = await import("../../../scripts/dev-postgres.mjs");
  ensureContainer();
  const schema = e2eSchemaName(Number(process.env.PORT ?? 5179));
  await prepareDevPostgres({ url: devPostgresUrl(process.env), schema, fresh: true });
  return { [DEV_SCHEMA_VARIABLE]: schema };
}

async function main() {
  mkdirSync(dirname(SERVER_LOG), { recursive: true });
  writeFileSync(SERVER_LOG, "");
  const database = await postgresSchema();
  const host = spawn(process.execPath, ["node/dev.mjs"], {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, COS_E2E_DEV_SERVER: "1", ...database },
  });
  for (const [stream, out] of [
    [host.stdout, process.stdout],
    [host.stderr, process.stderr],
  ]) {
    createInterface({ input: stream }).on("line", (line) => {
      out.write(`${line}\n`);
      appendFileSync(SERVER_LOG, `${new Date().toISOString()} ${line}\n`);
    });
  }
  const stop = (signal) => host.kill(signal);
  process.on("SIGTERM", () => stop("SIGTERM"));
  process.on("SIGINT", () => stop("SIGINT"));
  host.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
