#!/usr/bin/env node
// The packages moved off the Workers runtime stay off it (stage 68 step 2, ADR 1310 decision 25;
// part of stage 68's criteria 1 and 14). The host runs as Node processes, and its tests run in Node
// against a real Postgres; a file of a guarded package that imports a `cloudflare:` module
// (`cloudflare:workers`, `cloudflare:sockets`, any of them), or a vitest config of one that runs on
// the Workers pool (`@cloudflare/vitest-plugin`, `defineWorkersTestConfig`), fails `pnpm lint`.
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
export const GUARDED = [
  "packages/core",
  "packages/db",
  "packages/agent-core",
  "apps/app",
  "apps/runner",
  "packages/booking-system",
  "packages/gatekeeper-accounting",
  "packages/gatekeeper-email",
  "packages/gatekeeper-email-send",
  "packages/gatekeeper-google",
  "packages/gatekeeper-microsoft",
  "packages/gatekeeper-payments",
  "packages/gatekeeper-push",
  "packages/gatekeeper-doors",
  "packages/gatekeeper-text",
  "packages/gatekeeper-webhook",
];

/** What the name of every module of the Workers runtime starts with. */
const WORKERS_MODULE = "cloudflare:";

/**
 * The files of guarded packages still on the Workers runtime, each with the step that removes it
 * (stage 68's build order, docs/stages/68-host-on-node.md).
 */
export const KEPT = {
  "packages/db/test/client-bindings.test.ts":
    "stages 73 and 74: the Durable Object and runner wrappers it tests go with the parts those stages replace (its sandbox wrapper test is plain code, stage 69) (the queue and Workflow wrappers went in stage 68 step 8, the bucket's in step 9)",
  "packages/db/vitest.workers.config.ts":
    "stages 73 and 74: the Workers config of client-bindings.test.ts, deleted with it",
};

const S97 = "stage 97 step 4: a client web app on Cloudflare, bound to ClientApp";
// The runner's products and two-client suites still run on the Workers pool, with no connections
// process; stage 73 step 9 deleted the integration host and left them for stage 97 step 4.
const S97R =
  "stage 97 step 4: the runner's products and two-client suites, still on the Workers pool";

Object.assign(KEPT, {
  "apps/app/src/server/http/bound.ts": S97,
  "apps/app/vitest.config.ts":
    "stage 97: the Workers config of the files in test/on-workers.ts (stage 72 step 3 moved the assistant's and the builder's), deleted with the last",
  "apps/app/vitest.two-client.config.ts": S97,
  "apps/runner/src/executor/host.ts": `${S97R}: RunHost is an RpcTarget for the Workers pool's Worker Loader, which those suites run packs on (stage 69 step 6 deleted it everywhere else)`,
  "apps/runner/src/checker/entry.ts": `${S97R}: a WorkerEntrypoint for the Workers pool's Worker Loader, as RunHost is (the sandbox's entry shims cloudflare:workers)`,
  "apps/runner/src/runner.ts": `${S97R}: they bind its entry (test/worker.ts)`,
  "apps/app/test/deployment-env.ts":
    "stage 97: the setup file of the app's Workers suites, deleted with the last",
  "apps/runner/test/workers-env.ts": `${S97R}: their setup file`,
  "apps/runner/test/worker.ts": `${S97R}: their main module`,
  "apps/runner/test/products/runtime.ts": S97R,
  "apps/runner/vitest.two-client.config.ts": S97R,
});

/** Directories kept on the Workers runtime whole, each with the stage that moves it. */
export const KEPT_DIRS = {
  "apps/app/test-two-clients/": S97,
  "apps/runner/test-two-clients/": S97R,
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
    .filter((name) => name.startsWith(WORKERS_MODULE));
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
