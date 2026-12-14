#!/usr/bin/env node
// The packages moved off the Workers runtime stay off it (stage 68 step 2, ADR 1310 decision 25;
// part of stage 68's criteria 1 and 14). The host runs as Node processes, and its tests run in Node
// against a real Postgres; a file of a guarded package that imports `cloudflare:workers`,
// `cloudflare:workflows` or `cloudflare:test`, or a vitest config of one that runs on the Workers
// pool (`@cloudflare/vitest-plugin`, `defineWorkersTestConfig`), fails `pnpm lint`.
//
// A file that must stay until a later step replaces what it is about is listed in KEPT with that
// step, and goes from the list with it: a kept file that is gone, or no longer imports the runtime,
// fails too, so the list only shrinks. Stage 68 step 11 added `apps/app` and `apps/runner`: their
// test files still on the Workers pool are each app's `test/on-workers.ts` (read here, each with
// its stage), and their two-client suites are kept whole (KEPT_DIRS).
//
// Imports are read with TypeScript's pre-processor, so the module's name in a string or a comment
// is not an import, and every form (named, whole, side effect, type, re-export, dynamic) is.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/** The packages whose code and tests run in Node. */
export const GUARDED = ["packages/core", "packages/db", "apps/app", "apps/runner"];

/** The Workers runtime's modules. */
export const WORKERS_MODULES = ["cloudflare:workers", "cloudflare:workflows", "cloudflare:test"];

/**
 * The files of guarded packages still on the Workers runtime, each with the step that removes it
 * (stage 68's build order, docs/stages/68-host-on-node.md).
 */
export const KEPT = {
  "packages/db/test/client-bindings.test.ts":
    "stages 69 and 72 to 74: the Durable Object, Worker Loader and runner wrappers it tests go with the parts those stages replace (the queue and Workflow wrappers went in stage 68 step 8, the bucket's in step 9)",
  "packages/db/vitest.workers.config.ts":
    "stages 69 and 72 to 74: the Workers config of client-bindings.test.ts, deleted with it",
};

const S69 = "stage 69: the sandbox's host modules, the checks and Worker Loader";
const S72 = "stage 72: the assistant's and the builder's Durable Objects";
const S73 = "stage 73: connections, the integration host and the fake providers";
const S74 = "stage 74: the live room's Durable Object";
const S97 = "stage 97 step 4: a client web app on Cloudflare, bound to ClientApp";

Object.assign(KEPT, {
  "apps/app/src/server/assistant/job.ts": S72,
  "apps/app/src/server/live/index.ts": S74,
  "apps/app/src/server/live/room.ts": S74,
  "apps/app/src/server/http/bound.ts": S97,
  "apps/app/vitest.config.ts":
    "stages 72, 74 and 97: the Workers config of the files in test/on-workers.ts, deleted with the last",
  "apps/app/vitest.two-client.config.ts": S97,
  "apps/runner/src/executor/host.ts": S69,
  "apps/runner/src/checker/entry.ts": "stage 69 step 8: the checks in a Lambda function",
  "apps/runner/src/integrations/entrypoints.ts": S73,
  "apps/runner/src/integrations/fake.ts": S73,
  "apps/runner/src/integrations/host.ts": S73,
  "apps/runner/src/integrations/queue.ts": S73,
  "apps/runner/src/runner.ts": `${S73}: the runner's Workers suite binds its entry (test/worker.ts)`,
  "apps/app/test/deployment-env.ts":
    "stages 72, 74 and 97: the setup file of the app's Workers suites, deleted with the last",
  "apps/runner/test/workers-env.ts": `${S73}: the setup file of the runner's Workers suites`,
  "apps/runner/test/worker.ts": `${S73}: the main module of the runner's Workers suite`,
  "apps/runner/test/fake-connection.ts": S73,
  "apps/runner/test/products/runtime.ts": `${S73}: the products suite deploys through the integration host`,
  "apps/runner/vitest.two-client.config.ts": S73,
});

/** Directories kept on the Workers runtime whole, each with the stage that moves it. */
export const KEPT_DIRS = {
  "apps/app/test-two-clients/": S97,
  "apps/runner/test-two-clients/": S73,
};

/** Each app's test files still on the Workers pool: its `test/on-workers.ts`, read as text. */
export function onWorkersFiles(root) {
  const kept = new Set();
  for (const app of ["apps/app", "apps/runner"]) {
    const list = join(root, app, "test/on-workers.ts");
    if (!existsSync(list)) continue;
    for (const m of readFileSync(list, "utf8").matchAll(/^\s*"([^"]+\.tsx?)":/gm)) {
      kept.add(`${app}/${m[1]}`);
    }
  }
  return kept;
}

const SOURCE = /\.(?:[cm]?[jt]s|tsx)$/;
const SKIPPED_DIRS = new Set(["node_modules", "dist", ".turbo", ".wrangler", "coverage"]);

/** The Workers modules a file's text imports, by specifier (one entry per import). */
export function workersImports(text) {
  const { importedFiles } = ts.preProcessFile(text, true, true);
  return importedFiles
    .map((file) => file.fileName)
    .filter((name) => WORKERS_MODULES.includes(name));
}

/** Whether a vitest config's text runs its suite on the Workers pool. */
export function usesWorkersPool(text) {
  const { importedFiles } = ts.preProcessFile(text, true, true);
  if (importedFiles.some((file) => file.fileName.startsWith("@cloudflare/vitest-plugin"))) {
    return true;
  }
  return /\bdefineWorkersTestConfig\b/.test(text);
}

function* sourceFiles(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIPPED_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
      yield* sourceFiles(join(dir, entry.name));
    } else if (SOURCE.test(entry.name) && !entry.name.endsWith(".d.ts")) {
      yield join(dir, entry.name);
    }
  }
}

const isVitestConfig = (path) => /(?:^|\/)vitest\.[^/]*config\.[cm]?[jt]s$/.test(path);

/** What is wrong in the guarded packages under `root`: one line per finding. */
export function checkWorkersRuntime(root, { kept = KEPT, guarded = GUARDED } = {}) {
  const findings = [];
  const onRuntime = new Set();
  const listed = onWorkersFiles(root);
  const keptDir = (path) => Object.keys(KEPT_DIRS).some((dir) => path.startsWith(dir));
  for (const pkg of guarded) {
    for (const file of sourceFiles(join(root, pkg))) {
      const path = relative(root, file).split(sep).join("/");
      const text = readFileSync(file, "utf8");
      const reasons = workersImports(text).map((name) => `imports "${name}"`);
      if (isVitestConfig(path) && usesWorkersPool(text)) reasons.push("runs on the Workers pool");
      if (reasons.length === 0) continue;
      onRuntime.add(path);
      if (!(path in kept) && !listed.has(path) && !keptDir(path)) {
        findings.push(
          `${path}: ${reasons.join(", ")}; this package runs in Node (stage 68, ADR 1310 decision 25)`,
        );
      }
    }
  }
  for (const path of Object.keys(kept)) {
    if (!guarded.some((pkg) => path.startsWith(`${pkg}/`))) continue;
    if (!onRuntime.has(path)) {
      findings.push(
        `${path}: kept on the Workers runtime (scripts/check-workers-runtime.mjs KEPT) but ${existsSync(join(root, path)) ? "it no longer uses it" : "it is gone"}: take it off the list`,
      );
    }
  }
  return findings;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const findings = checkWorkersRuntime(root);
  if (findings.length > 0) {
    console.error("Off the Workers runtime (scripts/check-workers-runtime.mjs):");
    for (const finding of findings) console.error(`  ${finding}`);
    process.exit(1);
  }
}
