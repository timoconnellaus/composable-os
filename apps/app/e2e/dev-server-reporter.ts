// In CI, a failure records what the local Postgres was doing then (ACTIVITY_LOG, kept with a
// failed shard's report): a request that never answers is often a session waiting on a lock, which
// is gone by the time the job's own steps can look. (It also named failures that coincided with a
// crash of the Workers runtime under `vite dev`, which went with workerd in stage 68 step 12.)
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import { SERVER_LOG } from "./dev-server.mjs";

const ACTIVITY_LOG = join(dirname(SERVER_LOG), "postgres-activity.log");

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

export default class DevServerReporter implements Reporter {
  onTestEnd(test: TestCase, result: TestResult) {
    if (result.status === "passed" || result.status === "skipped") return;
    if (process.env.CI) postgresActivity(test.titlePath().filter(Boolean).join(" › "));
  }

  printsToStdio() {
    return false;
  }
}
