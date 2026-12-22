#!/usr/bin/env node
// Bundles the checks function's entry (src/lambda.ts, the image's command) into bundle/lambda.mjs,
// the development server (src/server.ts) into bundle/server.mjs, and a run's job (src/job.ts) into
// bundle/job.mjs, as the cos command is bundled
// (packages/create-composable-os/build.mjs): Node runs the platform's TypeScript only through a
// bundler. The compiler, esbuild and the test toolchain stay outside, resolved from this package.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");

await build({
  entryPoints: {
    lambda: join(here, "src", "lambda.ts"),
    server: join(here, "src", "server.ts"),
    job: join(here, "src", "job.ts"),
  },
  outdir: join(here, "bundle"),
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  logLevel: "warning",
  external: ["typescript", "esbuild", "vitest"],
  // Bundled CommonJS (sucrase) calls require: give the module one.
  banner: {
    js: 'import { createRequire as __cosRequire } from "node:module"; const require = __cosRequire(import.meta.url);',
  },
});
