// Bundle budget for cos-runner (ADR 0043): the main module must stay small and must not carry the
// TypeScript compiler, which lives in the checker's Dynamic Worker (a Text module, never parsed by
// cos-runner itself). Builds with scripts/build.mjs, the build that ships, into a temporary
// directory.
//
// Before ADR 0043 the main module was 10,348 KiB (the compiler, its declarations and the SDK
// bundle all inside it).
import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, extname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { MODULE_TYPES, moduleImportProblems } from "../../../scripts/release/module-imports.ts";
import { aliasArgs, buildRunner } from "./build.mjs";

// The history below is of wrangler's unminified main module, which is no longer what is measured.
// 4,096 KiB at ADR 0043. Raised to 5,120 KiB (2026-11-05): stage 5's automation engine (Workflows,
// queue consumer, rails) took it to 4,221 KiB, and stage 7a's AI SDK adds ~1.1 MB. The compiler
// check below is what the budget is really for, and it is unchanged. Raised to 5,632 KiB
// (2026-11-05): stage 6b (run-as, integration-event triggers, the outbox retry and notification
// delivery) on top of 7a and 8 took it to 5,124 KiB. Raised to 6,144 KiB (2026-11-06): stage 15's
// assignment rules, stage 16's duplicates and stage 17's A2UI catalogue, which each fit alone,
// took it to 5,741 KiB together. No React or compiler came with them. Raised to 6,656 KiB
// (2026-11-21): stages 22, 23, 25 and 26 (customers, the HTTP surface, orders and payments,
// capacity) took it to 6,146 KiB. No React or compiler came with them either. Measured
// 2026-11-21 when a release began to carry every pack (ADR 0420 as amended): 6,246 KiB with four
// packs (the shipped sources grew from 69 KiB to 120 KiB); not raised. Raised to 7,168 KiB
// (2026-11-22): stage 42's Courses pack (its shipped source, carried as text) with the video
// host and the access scope, on top of tax at checkout and publish requests, took it to 6,811 KiB.
// No React or compiler came with them. Raised to 7,680 KiB (2026-11-22) by stage 32b's Memberships
// pack, at 7,184 KiB, and lowered back to 7,168 KiB the same day: stage 31a measured the cause.
// What dominated the main module (esbuild's metafile, with eight packs at 7,192 KiB): packages/core
// 2,461 KiB, @cloudflare/computer 835, zod 832, kysely 578, sucrase 493, the AI SDK about 700, and
// the packs' sources as a JS literal (generated/shipped.ts) 359 KiB, growing by each pack's whole
// source. Packs were not duplicated (no blocks, clients or SDK copies in it). The packs' sources
// moved to a Text module (shipped.txt), as the SDK bundle's are: 6,874 KiB with all nine packs.
// Raised to 7,680 KiB (2026-11-23): 7,151 KiB on main after stage 44 step 1 (agreement documents);
// stage 45 step 1 (field exceptions in recurring) takes it to 7,170, routine mail adds about 37 and
// stage 44 step 2 more. All of it is packages/core and operation descriptions; no React or compiler
// came with them, and the compiler check below is unchanged. Raised once here, on main, so the
// branches in flight stop each failing on the others' growth.
//
// Measures what ships (2026-11-23, ADR 0043 as amended): the main module as scripts/build.mjs
// emits it, minified for whitespace only (no renaming, no syntax rewriting). On main at 57be31f8
// wrangler's unminified module was 7,578 KiB and the shipped one is 5,531 KiB. The budget is
// 7,168 KiB of the shipped module, about 1.6 MB of room. The experiment behind it: a scratch entry
// that re-exports src/index.ts and imports `typescript` took the shipped main module from 5,531
// to 13,002 KiB (+7,471 KiB; unminified, 7,578 to 18,409). That accident overshoots this budget by
// about 5.8 MB at today's size, and by 7.5 MB less whatever room is left at any later size, so it
// still fails clearly; the markers below catch it at any size.
// Raised to 7,680 KiB (2026-11-26, stage 52 step 4, PR #474): `origin/main` alone measured
// 7,161 KiB at 10f86c53, 7 KiB under the old budget, so the next change of any size would have
// failed it. This PR adds its own finance code (the payout read and the Payouts report, about
// 40 KiB shipped after its review: 7,201 KiB), no new dependency; no React or compiler came with
// it, and the compiler check below is unchanged. packages/core has doubled since 2026-11-22
// (2,461 to 4,956 KiB unminified on main, operations/ 2,237 of it): issue #475 tracks the growth,
// to measure (esbuild's metafile) before the next raise.
// Not raised (2026-12-01): main at baf90411 measured 7,645 KiB. sucrase became a module of its
// own, loaded on first use (src/sucrase.ts): 7,286 KiB, 394 KiB free (ADR 0043, amended
// 2026-12-01).
// Raised to 8,192 KiB (2026-12-03, issue #475): main at 9701d7f1 measured 7,679 KiB, 1 KiB under,
// so stage 89 step 3 (PR #683, about 1 KiB) failed it. Measured by attributing every byte of the
// shipped module to its source through its source map: packages/core 4,005 KiB (operations/
// 1,925, of which the 766 operations' descriptions are about 263), zod 630, packages/sdk 405,
// @cloudflare/computer with its git (isomorphic-git) and dofs 550, kysely 312, the AI SDK about
// 480, apps/runner 242, packages/db 158. Since fabb16f5 (2026-12-02, 7,390 KiB as measured now):
// +289 KiB, all first-party code (core operations +98, build +24, accounting +24, screen versions
// +17; packages/db +58, the SQL export and the client draft; sdk +29, parts), no dependency added
// or grown, nothing duplicated, demo data 45 KiB as #679 meant; no React or compiler, and the
// compiler check below is unchanged.
const MAIN_BUDGET_KIB = 8_192;
// Everything the runner uploads (the main module and its Text modules, not the source map), against
// the platform's limit on a Worker's size. Checked 2026-11-23 at
// https://developers.cloudflare.com/workers/platform/limits/: 64 MiB uncompressed on both plans,
// and no compressed limit (the gzip figure is for reference only). This budget is half of that.
// The startup limit (1 s of CPU to parse and run the global scope, error 10021) is checked below,
// locally (STARTUP_SCRIPT_BUDGET_MS).
const UPLOAD_BUDGET_KIB = 32 * 1024;
// The global scope's CPU at startup, measured locally (ADR 1230): `wrangler check startup` runs
// the bundle in workerd and writes a CPU profile of importing the main module; what is counted is
// its JavaScript and garbage collection (not the idle time, nor "(program)", the runtime's own
// parsing and set-up). v0.1.0-beta.32's runner, which ran all of packages/core at load, measured
// 285 to 476 ms of it on an M-series Mac (five runs) and was refused by Cloudflare at upload;
// beta.31's, 10 KiB smaller, passed with 260 to 380 ms. With the main module a set of shells that
// load src/runner.ts at the first event it is about 20 ms. 100 ms fails any change that puts the
// runner's code back in the global scope, at a quarter of what was refused.
const STARTUP_SCRIPT_BUDGET_MS = 100;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const MAP_GZIP_BUDGET_KIB = 7.5 * 1024;

const out = await mkdtemp(join(tmpdir(), "cos-runner-bundle-"));
try {
  const { main } = await buildRunner(out, [], { quiet: true });
  const kib = (await stat(main)).size / 1024;
  const code = await readFile(main, "utf8");
  // Modules wrangler found (find_additional_modules) sit under generated/, by path.
  const files = (await readdir(out, { recursive: true })).filter((f) => f.includes("."));
  let upload = 0;
  let uploadGzip = 0;
  for (const file of files) {
    if (file.endsWith(".map") || file === "README.md") continue;
    const bytes = await readFile(join(out, file));
    upload += bytes.length;
    uploadGzip += gzipSync(bytes).length;
  }
  const uploadKib = upload / 1024;
  const failures = [];
  if (kib > MAIN_BUDGET_KIB) {
    failures.push(
      `main module is ${kib.toFixed(0)} KiB as shipped, over the ${MAIN_BUDGET_KIB} KiB budget`,
    );
  }
  if (uploadKib > UPLOAD_BUDGET_KIB) {
    failures.push(
      `the upload is ${uploadKib.toFixed(0)} KiB, over the ${UPLOAD_BUDGET_KIB} KiB budget (the platform's limit is 64 MiB)`,
    );
  }
  // Markers of the compiler's own code (not of the checker's id or comments). Whitespace
  // minification renames nothing, so they survive in the shipped module.
  for (const marker of ["createProgram", "getSemanticDiagnostics", "createSourceFile("]) {
    if (code.includes(marker))
      failures.push(`main module contains the TypeScript compiler (${marker})`);
  }
  // React's element symbols: the host renders no React (blocks and client apps are client code).
  for (const marker of ["react.transitional.element", '"react.element"']) {
    if (code.includes(marker)) failures.push(`main module contains React (${marker})`);
  }
  if (!files.some((f) => f.endsWith("checker.txt"))) failures.push("no checker.txt Text module");
  if (!files.some((f) => f.endsWith("sdk-bundle.txt")))
    failures.push("no sdk-bundle.txt Text module");
  // sucrase is its own module, loaded on first use (src/sucrase.ts), not part of the main module.
  if (!files.some((f) => f.endsWith("sucrase.js"))) failures.push("no sucrase.js module");
  // Every relative import names a module of the upload, as Cloudflare resolves it from the
  // importing module (0.1.0-beta.22's upgrade was refused for "../generated/sdk-bundle.txt").
  const uploaded = [];
  for (const file of files) {
    if (file.endsWith(".map") || file === "README.md") continue;
    const type = MODULE_TYPES[extname(file)];
    uploaded.push({
      name: file.split(sep).join("/"),
      type,
      bytes: await readFile(join(out, file)),
    });
  }
  for (const problem of await moduleImportProblems(uploaded))
    failures.push(`unresolved import: ${problem}`);
  if (code.includes("isFlowEnabled")) failures.push("main module contains sucrase");
  // The source map scripts/deploy.mjs uploads: the platform takes up to 15 MiB gzipped and 60 MiB
  // uncompressed (https://developers.cloudflare.com/workers/observability/source-maps/, checked
  // 2026-11-23). Half of the gzipped limit.
  if (!files.includes("index.js.map")) failures.push("no source map (index.js.map)");
  else {
    const map = await readFile(join(out, "index.js.map"));
    const mapGzipKib = gzipSync(map).length / 1024;
    if (mapGzipKib > MAP_GZIP_BUDGET_KIB || map.length / 1024 > 30 * 1024)
      failures.push(
        `the source map is ${(map.length / 1024).toFixed(0)} KiB (gzip ${mapGzipKib.toFixed(0)} KiB), over the ${MAP_GZIP_BUDGET_KIB} KiB gzipped or 30 MiB budget`,
      );
  }
  // The main module (src/index.ts) is what the runtime instantiates and nothing else (ADR 1230):
  // it imports only `cloudflare:workers`, and src/runner.ts only as a type and by `import()`.
  failures.push(...(await entryImportProblems(join(root, "src/index.ts"))));
  const startup = await startupCpu(out);
  if (startup.scriptMs > STARTUP_SCRIPT_BUDGET_MS) {
    failures.push(
      `the global scope takes ${startup.scriptMs.toFixed(0)} ms of CPU at startup (JavaScript and garbage collection, measured locally), over the ${STARTUP_SCRIPT_BUDGET_MS} ms budget: something runs the runner's code at load (ADR 1230)`,
    );
  }
  if (failures.length) {
    console.error(`bundle budget failed:\n- ${failures.join("\n- ")}`);
    process.exit(1);
  }
  console.log(
    `bundle budget ok: main module ${kib.toFixed(0)} KiB as shipped (budget ${MAIN_BUDGET_KIB} KiB), upload ${uploadKib.toFixed(0)} KiB (budget ${UPLOAD_BUDGET_KIB} KiB; gzip ${(uploadGzip / 1024).toFixed(0)} KiB, for reference), compiler only in the checker worker's Text module; startup ${startup.scriptMs.toFixed(0)} ms of script (budget ${STARTUP_SCRIPT_BUDGET_MS} ms; ${startup.activeMs.toFixed(0)} ms active in all)`,
  );
} finally {
  await rm(out, { recursive: true, force: true });
}

/**
 * What is wrong with the main module's imports: anything but `cloudflare:workers` imported as a
 * value, or `import()` of anything but ./runner.ts. Type-only imports and re-exports are erased.
 */
async function entryImportProblems(path) {
  const source = await readFile(path, "utf8");
  const problems = [];
  const statements = /^(import|export)\s+(type\s+)?[^;]*?\sfrom\s+"([^"]+)";/gms;
  for (const [, , typeOnly, specifier] of source.matchAll(statements)) {
    if (!typeOnly && specifier !== "cloudflare:workers") {
      problems.push(
        `src/index.ts imports ${specifier} at load (only cloudflare:workers; the runner by import())`,
      );
    }
  }
  for (const [, specifier] of source.matchAll(/\bimport\(\s*"([^"]+)"\s*\)/g)) {
    if (specifier !== "./runner.ts")
      problems.push(`src/index.ts loads ${specifier} (only ./runner.ts)`);
  }
  if (/^import\s+"[^"]+";/m.test(source))
    problems.push("src/index.ts imports a module for its effects");
  return problems;
}

/**
 * The global scope's CPU at startup (ADR 1230): wrangler bundles the Worker as `buildRunner` does,
 * unminified (`deploy --dry-run --outfile`), and `check startup` profiles importing its main
 * module in workerd. `scriptMs` is the samples' JavaScript and garbage collection; `activeMs`
 * adds "(program)".
 */
async function startupCpu(dir) {
  const bundle = join(dir, "startup", "worker.bundle");
  const profile = join(dir, "startup", "startup.cpuprofile");
  const quiet = { cwd: root, stdio: ["ignore", "ignore", "inherit"] };
  execFileSync(
    "pnpm",
    ["exec", "wrangler", "deploy", "--dry-run", "--outfile", bundle, ...aliasArgs()],
    quiet,
  );
  execFileSync(
    "pnpm",
    ["exec", "wrangler", "check", "startup", "--worker", bundle, "--outfile", profile],
    quiet,
  );
  const { nodes, samples, timeDeltas } = JSON.parse(await readFile(profile, "utf8"));
  const kind = new Map(nodes.map((node) => [node.id, node.callFrame.functionName]));
  let script = 0;
  let program = 0;
  samples.forEach((id, i) => {
    const us = timeDeltas[i + 1] ?? 0;
    const name = kind.get(id);
    if (name === "(idle)" || name === "(root)") return;
    if (name === "(program)") program += us;
    else script += us;
  });
  return { scriptMs: script / 1000, activeMs: (script + program) / 1000 };
}
