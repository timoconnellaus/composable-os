// The e2e suite's web server: the host on Node as `pnpm dev` runs it (node/dev.mjs, stage 68
// step 7), its output passed through unchanged, watched for the dev
// server breaking under the tests. When workerd dies, Miniflare restarts it ("The Workers runtime
// crashed unexpectedly…") and the Vite plugin restarts the dev server; a request in flight gets
// Vite's HTML error page ("fetch failed") or a reset socket, so a test fails that says nothing
// about the product. Each such crash is appended to CRASH_LOG with its time, and on Linux (CI) with
// the memory left and any kernel OOM kill, so the cause can be read from the job's log; the
// reporter (dev-server-reporter.ts) names the failures that coincide with one.
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { DEV_SCHEMA_VARIABLE, devPostgresUrl, devSchemaName } from "../dev-database.ts";

const here = dirname(fileURLToPath(import.meta.url));
export const CRASH_LOG = join(here, ".dev-server", "crashes.jsonl");
/**
 * Everything the dev server printed, each line with its time: Playwright drops a web server's
 * stdout, where workerd's console goes, so a request that never answers left nothing in CI's log.
 * CI keeps it with a failed shard's report.
 */
export const SERVER_LOG = join(here, ".dev-server", "server.log");
const CRASH =
  /The Workers runtime crashed unexpectedly|\[vite\] Internal server error: fetch failed/;

/** What the machine says about memory just after a crash (Linux only; never fails the server). */
function evidence() {
  if (process.platform !== "linux") return {};
  const run = (cmd, args) => {
    try {
      return execFileSync(cmd, args, { encoding: "utf8", timeout: 5_000 }).trim();
    } catch {
      return null;
    }
  };
  const kernel = run("sudo", ["-n", "dmesg", "-T"]);
  return {
    memory: run("free", ["-m"]),
    oom: kernel
      ?.split("\n")
      .filter((line) => /out of memory|oom-kill|killed process/i.test(line))
      .slice(-5),
  };
}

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
  mkdirSync(dirname(CRASH_LOG), { recursive: true });
  writeFileSync(CRASH_LOG, "");
  writeFileSync(SERVER_LOG, "");
  const database = await postgresSchema();
  const vite = spawn(process.execPath, ["node/dev.mjs"], {
    stdio: ["ignore", "pipe", "pipe"],
    // No inspector for the e2e server (vite.config.ts says why).
    env: { ...process.env, COS_E2E_DEV_SERVER: "1", ...database },
  });
  let last = 0;
  for (const [stream, out] of [
    [vite.stdout, process.stdout],
    [vite.stderr, process.stderr],
  ]) {
    createInterface({ input: stream }).on("line", (line) => {
      out.write(`${line}\n`);
      appendFileSync(SERVER_LOG, `${new Date().toISOString()} ${line}\n`);
      if (!CRASH.test(line)) return;
      const at = Date.now();
      // One crash prints both lines; record it once.
      if (at - last < 5_000) return;
      last = at;
      const found = evidence();
      appendFileSync(CRASH_LOG, `${JSON.stringify({ at, line, ...found })}\n`);
      process.stderr.write(
        `\n[e2e] THE DEV SERVER BROKE at ${new Date(at).toISOString()}: workerd crashed and is ` +
          "restarting. A test failing now failed because of the dev server, not the product.\n" +
          (found.memory ? `[e2e] memory:\n${found.memory}\n` : "") +
          (found.oom?.length ? `[e2e] kernel OOM:\n${found.oom.join("\n")}\n` : "") +
          "\n",
      );
    });
  }
  const stop = (signal) => vite.kill(signal);
  process.on("SIGTERM", () => stop("SIGTERM"));
  process.on("SIGINT", () => stop("SIGINT"));
  vite.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
