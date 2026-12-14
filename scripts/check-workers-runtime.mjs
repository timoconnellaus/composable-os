#!/usr/bin/env node
// The packages moved off the Workers runtime stay off it (stage 68 step 2, ADR 1310 decision 25;
// part of stage 68's criteria 1 and 14). The host runs as Node processes, and its tests run in Node
// against a real Postgres; a file of a guarded package that imports `cloudflare:workers`,
// `cloudflare:workflows` or `cloudflare:test`, or a vitest config of one that runs on the Workers
// pool (`@cloudflare/vitest-plugin`, `defineWorkersTestConfig`), fails `pnpm lint`.
//
// A file that must stay until a later step replaces what it is about is listed in KEPT with that
// step, and goes from the list with it: a kept file that is gone, or no longer imports the runtime,
// fails too, so the list only shrinks. Stage 68 step 11 adds `apps/app` and `apps/runner`.
//
// Imports are read with TypeScript's pre-processor, so the module's name in a string or a comment
// is not an import, and every form (named, whole, side effect, type, re-export, dynamic) is.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/** The packages whose code and tests run in Node. */
export const GUARDED = ["packages/core", "packages/db"];

/** The Workers runtime's modules. */
export const WORKERS_MODULES = ["cloudflare:workers", "cloudflare:workflows", "cloudflare:test"];

/**
 * The files of guarded packages still on the Workers runtime, each with the step that removes it
 * (stage 68's build order, docs/stages/68-host-on-node.md).
 */
export const KEPT = {
  "packages/db/src/client-parking.ts":
    "stage 68 step 8: the parking ledger, a Durable Object, deleted with parking",
  "packages/db/test/client-bindings.test.ts":
    "stage 68 steps 8 and 9: the queue, Workflow, key-value and object wrappers it tests are deleted, and the bucket's becomes an S3 key prefix on MinIO",
  "packages/db/vitest.workers.config.ts":
    "stage 68 steps 8 and 9: the Workers config of client-bindings.test.ts, deleted with it",
};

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
  for (const pkg of guarded) {
    for (const file of sourceFiles(join(root, pkg))) {
      const path = relative(root, file).split(sep).join("/");
      const text = readFileSync(file, "utf8");
      const reasons = workersImports(text).map((name) => `imports "${name}"`);
      if (isVitestConfig(path) && usesWorkersPool(text)) reasons.push("runs on the Workers pool");
      if (reasons.length === 0) continue;
      onRuntime.add(path);
      if (!(path in kept)) {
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
