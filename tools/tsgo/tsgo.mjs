#!/usr/bin/env node
// TypeScript 7's compiler (written in Go, several times faster than TypeScript 6's), run as
// `tsgo`: every package's typecheck calls it. The repository's `typescript` dependency stays at 6
// because the extension check, the runner's bundle and the lint scripts use its JavaScript API,
// which TypeScript 7 does not have. This package holds 7 under its own name so the two `tsc`s
// never meet in node_modules/.bin.
//
// COS_TSGO_CHECKERS sets how many checkers each run uses (the compiler's own default is 4). Every
// checker keeps its own copy of the types it meets, so fewer need much less memory. CI sets it
// (ci.yml, the Typecheck job); unset, the compiler decides.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const bin = join(dirname(require.resolve("typescript/package.json")), "bin", "tsc");
const checkers = process.env.COS_TSGO_CHECKERS;
const args = [...(checkers ? ["--checkers", checkers] : []), ...process.argv.slice(2)];
const run = spawnSync(process.execPath, [bin, ...args], { stdio: "inherit" });
if (run.error) throw run.error;
process.exit(run.status ?? 1);
