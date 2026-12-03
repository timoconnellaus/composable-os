#!/usr/bin/env node
// Bundles the checks server (src/server.ts) into dist/server.mjs, as the cos command is bundled
// (packages/create-composable-os/build.mjs): Node runs the platform's TypeScript only through a
// bundler. The compiler, esbuild and the test toolchain stay outside, resolved from this package.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");

await build({
  entryPoints: [join(here, "src", "server.ts")],
  outfile: join(here, "dist", "server.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  logLevel: "warning",
  external: ["typescript", "esbuild", "vitest", "@cloudflare/*", "workerd", "miniflare"],
  // Bundled CommonJS (sucrase) calls require: give the module one.
  banner: {
    js: 'import { createRequire as __cosRequire } from "node:module"; const require = __cosRequire(import.meta.url);',
  },
});
