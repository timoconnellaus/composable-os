// Tells a failure the dev server caused from one the product (or the test) did. dev-server.mjs
// records each time workerd crashes under `vite dev`; a test that fails while that happens is named
// here as the dev server's, in the run's output and its summary, so nobody debugs the product for
// it. Every other failure is left as it is: the product or the test is wrong.
//
// In CI, a failure also records what the local Postgres was doing then (ACTIVITY_LOG, kept with a
// failed shard's report): a request that never answers is often a session waiting on a lock, which
// is gone by the time the job's own steps can look.
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import { CRASH_LOG } from "./dev-server.mjs";

const ACTIVITY_LOG = join(dirname(CRASH_LOG), "postgres-activity.log");

const ACTIVITY = `SELECT pid, state, wait_event_type, wait_event, now() - xact_start AS in_transaction,
  now() - query_start AS in_query, left(query, 300) AS query
  FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()
  AND state <> 'idle' ORDER BY xact_start NULLS LAST`;

/** The local container's sessions, through docker (CI's scripts/postgres.mjs container). */
function postgresActivity(name: string) {
  const run = spawnSync(
    "docker",
    ["exec", "cos-postgres", "psql", "-U", "postgres", "-d", "cos", "-c", ACTIVITY],
    { encoding: "utf8", timeout: 10_000 },
  );
  const text = run.status === 0 ? run.stdout : `(could not read: ${run.stderr || run.error})`;
  appendFileSync(ACTIVITY_LOG, `== ${new Date().toISOString()} ${name}\n${text}\n`);
}

/** How long after a crash the restarted dev server may still answer with errors. */
const RESTART_MS = 30_000;

function crashes(): { at: number }[] {
  if (!existsSync(CRASH_LOG)) return [];
  return readFileSync(CRASH_LOG, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as { at: number });
}

export default class DevServerReporter implements Reporter {
  #broken: string[] = [];
  #failed = 0;

  onTestEnd(test: TestCase, result: TestResult) {
    if (result.status === "passed" || result.status === "skipped") return;
    this.#failed++;
    if (process.env.CI) postgresActivity(test.titlePath().filter(Boolean).join(" › "));
    const start = result.startTime.getTime();
    const end = start + result.duration;
    const crash = crashes().find((c) => c.at <= end && c.at + RESTART_MS >= start);
    if (!crash) return;
    const name = `${test.titlePath().filter(Boolean).join(" › ")}${result.retry ? ` (retry #${result.retry})` : ""}`;
    this.#broken.push(name);
    console.error(
      `\n[e2e] DEV SERVER, NOT PRODUCT: "${name}" failed while the dev server's Workers runtime ` +
        `crashed (${new Date(crash.at).toISOString()}); see "THE DEV SERVER BROKE" in the output.\n`,
    );
  }

  onEnd(_result: FullResult) {
    if (!this.#broken.length) return;
    console.error(
      `\n[e2e] ${this.#broken.length} of ${this.#failed} failure(s) happened while the dev server ` +
        `crashed, not because of the product:\n${this.#broken.map((n) => `  - ${n}`).join("\n")}\n` +
        (this.#failed > this.#broken.length
          ? `[e2e] The other ${this.#failed - this.#broken.length} failure(s) are the product's or the test's.\n`
          : ""),
    );
  }

  printsToStdio() {
    return false;
  }
}
