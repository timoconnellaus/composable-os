#!/usr/bin/env node
// CI's unit tests, split across runners. One list (SHARDS, below) is the layout: CI's matrix is
// generated from it (`--matrix`), each runner runs its shard by name (`--run`), and `--check`
// (part of `pnpm lint`) fails if a package with a `test` script is in no shard or in two.
//
//   node scripts/ci-unit-shards.mjs --run "core 2/3"   one shard, exactly as CI runs it
//   node scripts/ci-unit-shards.mjs --list             the shards' names
//   node scripts/ci-unit-shards.mjs --check            every package's tests run exactly once
//   node scripts/ci-unit-shards.mjs --matrix           the matrix for .github/workflows/ci.yml
//   git diff --name-only A...B | node scripts/ci-unit-shards.mjs --matrix --changed
//                                                      only the shards a change reaches (ADR 1170)
//   node scripts/ci-unit-shards.mjs --run "the rest" --only a,b   a shard, limited to packages
//
// A pull request runs only the unit tests its change can reach (`--changed`, ADR 1170): the
// packages turbo counts as affected (changed, and everything that depends on them), plus a package
// whose test task names a changed file outside it in turbo.json's `inputs`. A change outside every
// package, other than the few files no unit test reads (`OUTSIDE_SAFE`), runs every shard. A test
// that reads another package's files without depending on it can still be missed: the nightly
// full suite (.github/workflows/nightly.yml) is what catches that.
//
// A shard marked `critical` runs on CI's fast runner (the Namespace profile, ADR 0630); the others
// run on GitHub's runners. The profile runs only a few jobs at once, so only the shards that would
// otherwise finish after the e2e shards do go there (the runner's, Dec 2026).
//
// Each shard is `turbo run test --only` over some packages: the test tasks alone, not their
// `^typecheck` (the Typecheck job checks every package once; GENERATE writes first what those
// typechecks would have generated), and nothing is cached between runs (CI keeps no turbo cache).
// A package's own suite is split with vitest's `--shard=i/n` (it shards by test file, so one
// long file stays in one shard). The last shard takes every package the others do not name, so a
// new package is never left out; `--check` asks turbo what each shard really runs, so a filter
// that matches the wrong packages fails too.
//
// Balanced by measured time, not by count. On main (Nov 2026, the single job at --concurrency=2)
// core took 426-519 s, runner 222-288 s, app 138-222 s, the gatekeepers ~170 s and every other
// package ~190 s together. The runner
// grew to ~11 min on the fast lane by Dec 2026 and is split in three (apps/runner/scripts/test.mjs).
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * The shards. `critical` sends a shard to the fast runner (above). `filter` is turbo's `--filter` list; `args` go to the package's test script (a
 * sharded package's script must pass them to every vitest run, as apps/app/scripts/test.mjs does);
 * `group` names a package split across several shards; `after` runs once the tests pass.
 * `concurrency` caps how many packages run at once (as `pnpm test --concurrency=2` did).
 */
// Every shard but the gatekeepers' runs a Postgres suite (stage 67: Postgres the only database),
// and gets the local Postgres in .github/workflows/ci.yml.
/**
 * Core's shards, on the standard lane (GitHub's 4 vCPU, 16 GB), each running 3 files at once
 * (COS_POSTGRES_WORKERS in .github/workflows/ci.yml), each file in its own copy of the run's
 * template database (ADR 1190) in the shard's throwaway Postgres (`node scripts/postgres.mjs
 * --throwaway`).
 * Keep each under about 15 minutes; add one when a shard passes that.
 */
export const CORE_SHARDS = 4;

/**
 * How many shards the runner's suite is split into: three, or what COS_RUNNER_SHARDS says (3 to
 * 12). CI sets it to five when the fast lane is GitHub's runners (CI_FAST_RUNNER set to
 * `ubuntu-latest`, .github/workflows/ci.yml), where the same tests take about three times as long
 * as on Namespace's (22 Dec 2026): each shard then runs two files at once, not three, and the
 * two more shards make up for it. The job that makes the matrix and the jobs that run it are
 * given the same number.
 */
export function runnerShards(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 3 && n <= 12 ? n : 3;
}
export const RUNNER_SHARDS = runnerShards(process.env.COS_RUNNER_SHARDS);

const NAMED = [
  ...Array.from({ length: CORE_SHARDS }, (_, k) => ({
    name: `core ${k + 1}/${CORE_SHARDS}`,
    group: "core",
    filter: ["@composable-os/core"],
    args: [`--shard=${k + 1}/${CORE_SHARDS}`],
  })),
  // The runner in three (apps/runner/scripts/test.mjs), or more (RUNNER_SHARDS): the products
  // suite alone in the last, its main suite split by file across the others, and the two-client
  // suite in the last but one.
  // Whole, it took ~11 min on the fast lane and set the pace of every run (Dec 2026).
  ...Array.from({ length: RUNNER_SHARDS }, (_, k) => ({
    name: `runner ${k + 1}/${RUNNER_SHARDS}`,
    group: "runner",
    filter: ["@composable-os/runner"],
    args: [`--shard=${k + 1}/${RUNNER_SHARDS}`],
    critical: true,
  })),
  ...[1, 2].map((i) => ({
    name: `app ${i}/2`,
    group: "app",
    filter: ["@composable-os/app"],
    args: [`--shard=${i}/2`],
  })),
  {
    name: "gatekeepers",
    filter: ["./packages/gatekeeper-*"],
    // The gatekeepers' own packages (their provider code and rules, in Node since stage 73; the
    // vendored suites went in step 9), a few at once.
    concurrency: 2,
  },
];

/** Everything the named shards leave out: turbo with only `!` filters starts from every package. */
export function restShard(named) {
  const filter = [...new Set(named.flatMap((shard) => shard.filter))].map((f) => `!${f}`);
  return { name: "the rest", filter, concurrency: 2 };
}

export const SHARDS = [...NAMED, restShard(NAMED)];

/** CI's matrix: each shard by name, and whether it runs on the fast runner. */
export function matrix(shards = SHARDS) {
  return { include: shards.map((s) => ({ shard: s.name, critical: Boolean(s.critical) })) };
}

/**
 * Changed files outside every package that no unit test reads, so they never widen the run: the
 * documents, the agents' settings, the root package.json (its scripts; a
 * dependency change also changes pnpm-lock.yaml, which runs everything), Biome's config, and the
 * script tests that `pnpm lint` runs.
 */
export const OUTSIDE_SAFE = [
  /^docs\//,
  /^[^/]+\.md$/,
  /^\.(kim|claude)\//,
  // The design files (tokens, agreed pictures, the design tools) and the skills: no unit test
  // reads them (`check-skills-version` in `pnpm lint` checks the skills).
  /^design\//,
  /^skills\//,
  /^(package\.json|biome\.json|orca\.yaml|LICENSE|NOTICE)$/,
  /^scripts\/[^/]+\.test\.mjs$/,
];

/**
 * A change that only touches how things look: styles, pictures, documents, the docs site and the
 * screens' previews, tests and end-to-end specs, and components (`.tsx`) outside the packages that hold the rules (core, db,
 * auth, the runner) and outside server functions. Such a change runs only the tests of the packages
 * it touches, not of every package that depends on them (ADR 1170, amended 2026-12-11): a block's
 * or a shared part's look is not something core's, the runner's or the products' suites test, and
 * Typecheck still checks every package that uses it. The nightly and the release run everything.
 */
export const LOOK_ONLY = [
  /\.(css|png|jpe?g|gif|svg|webp|avif|ico|woff2?|md|mdx)$/,
  /^apps\/(docs|screens)\//,
];
const RULES_PACKAGES = /^(packages\/(core|db|auth)|apps\/runner)\//;
const SERVER_CODE = /(\.server\.|\.public\.|\/server\/|\/functions\/)/;

/** Whether `file` changes only how things look (LOOK_ONLY, above). */
export function lookOnly(file) {
  if (OUTSIDE_SAFE.some((re) => re.test(file))) return true;
  if (LOOK_ONLY.some((re) => re.test(file))) return true;
  // A test or an end-to-end spec: its own package's tests run, and nothing depends on it.
  if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(file) || /(^|\/)e2e\//.test(file)) return true;
  return file.endsWith(".tsx") && !RULES_PACKAGES.test(file) && !SERVER_CODE.test(file);
}

/**
 * Packages whose test task (turbo.json's `<package>#test`) reads files outside the package
 * (`$TURBO_ROOT$/…` in its `inputs`), as `[package, matches(file)]`.
 */
export function rootInputs(turbo) {
  const out = [];
  for (const [key, task] of Object.entries(turbo.tasks ?? {})) {
    const m = /^(.+)#test$/.exec(key);
    if (!m || !task.inputs) continue;
    const globs = task.inputs
      .filter((g) => g.startsWith("$TURBO_ROOT$/"))
      .map((g) => g.slice("$TURBO_ROOT$/".length));
    if (!globs.length) continue;
    const matches = (file) =>
      globs.some((g) => (g.endsWith("/**") ? file.startsWith(g.slice(0, -2)) : file === g));
    out.push([m[1], matches]);
  }
  return out;
}

/**
 * The packages whose tests a change can reach, or null when every shard must run. `files`: the
 * changed files (null when the diff is unknown); `packages`: every workspace package's path;
 * `affected`: what `turbo ls --affected` names; `turbo`: turbo.json; `names`: each package's
 * name by its path (without it, a look-only change is treated as any other).
 */
export function affectedTestPackages({ files, packages, affected, turbo, names }) {
  if (!files || files.length === 0) return null;
  const inPackage = (f) => packages.some((p) => f.startsWith(`${p}/`));
  if (files.some((f) => !inPackage(f) && !OUTSIDE_SAFE.some((re) => re.test(f)))) return null;
  // A change to how things look: only the packages it touches (`names`: path to package name).
  if (names && files.every(lookOnly)) {
    const owner = (f) =>
      packages.filter((p) => f.startsWith(`${p}/`)).sort((a, b) => b.length - a.length)[0];
    return [
      ...new Set(
        files
          .map(owner)
          .filter(Boolean)
          .map((p) => names[p] ?? p),
      ),
    ].sort();
  }
  const reached = new Set(affected);
  for (const [pkg, matches] of rootInputs(turbo)) {
    if (files.some(matches)) reached.add(pkg);
  }
  return [...reached].sort();
}

/**
 * The matrix for a change: each shard that runs one of `only`'s packages, with `only` cut to
 * the shard's own (`tested`: shard name to the packages it runs). `only` null: every shard, whole.
 */
export function changedMatrix(shards, tested, only) {
  if (only === null) return matrix(shards);
  const reached = new Set(only);
  const include = [];
  for (const s of shards) {
    const mine = (tested.get(s.name) ?? []).filter((p) => reached.has(p));
    if (mine.length)
      include.push({ shard: s.name, critical: Boolean(s.critical), only: mine.join(",") });
  }
  return { include };
}

/** `shard` limited to `only` (its own packages, from the matrix): those are its filters. */
export function limitShard(shard, only) {
  if (!only?.length) return shard;
  const after = shard.after && only.includes(shard.after[1]) ? shard.after : undefined;
  return { ...shard, filter: only, after };
}

/** `pnpm` arguments that run `shard`'s tests. */
export function turboArgs(shard, { dry = false } = {}) {
  return [
    "exec",
    "turbo",
    "run",
    "test",
    // Only the test tasks: not their `^typecheck`, which the Typecheck job runs once for the
    // whole repo (ADR 1170). The files a typecheck would generate come first (GENERATE).
    "--only",
    ...shard.filter.map((f) => `--filter=${f}`),
    ...(shard.concurrency ? [`--concurrency=${shard.concurrency}`] : []),
    ...(dry ? ["--dry=json"] : shard.args?.length ? ["--", ...shard.args] : []),
  ];
}

/**
 * What is wrong with a layout, given every package `turbo run test` runs (`all`) and what each
 * shard runs (`runs`: `{ shard, packages }`). Empty when every package runs in exactly one group
 * of shards and every split package's shards are 1/n to n/n.
 */
export function coverageProblems(all, runs) {
  const problems = [];
  const groups = new Map();
  for (const { shard, packages } of runs) {
    if (packages.length === 0) problems.push(`shard "${shard.name}" runs no tests`);
    const key = shard.group ?? shard.name;
    const group = groups.get(key) ?? { shards: [], packages: new Set(packages) };
    group.shards.push(shard);
    if ([...group.packages].sort().join() !== [...packages].sort().join()) {
      problems.push(`the shards of "${key}" do not all run the same packages`);
    }
    groups.set(key, group);
  }
  for (const [key, { shards }] of groups) {
    if (shards.length === 1 && !shards[0].group) continue;
    const parts = shards.map((s) =>
      (s.args ?? []).map((arg) => /^--shard=(\d+)\/(\d+)$/.exec(arg)).find(Boolean),
    );
    const count = shards.length;
    const seen = parts.map((m) => (m && Number(m[2]) === count ? Number(m[1]) : 0));
    if (
      seen.sort((a, b) => a - b).join() !== Array.from({ length: count }, (_, i) => i + 1).join()
    ) {
      problems.push(
        `"${key}" is split into ${count} shards but they are not --shard=1/${count} to ${count}/${count}`,
      );
    }
  }
  const owners = new Map();
  for (const [key, { packages }] of groups) {
    for (const pkg of packages) owners.set(pkg, [...(owners.get(pkg) ?? []), key]);
  }
  for (const pkg of all) {
    const keys = owners.get(pkg) ?? [];
    if (keys.length === 0) problems.push(`${pkg} has a test script but is in no shard`);
    if (keys.length > 1) {
      problems.push(`${pkg} is in more than one shard: ${keys.join(", ")}`);
    }
  }
  for (const pkg of owners.keys()) {
    if (!all.includes(pkg)) problems.push(`${pkg} is in a shard but \`pnpm test\` does not run it`);
  }
  return problems;
}

/**
 * Runs turbo with `args` (as given to pnpm: `exec turbo …`) and returns its output. Before
 * `pnpm install` (CI's "What changed" job) turbo comes from npx, at the root's pinned version.
 */
function turbo(args) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  let cmd = "pnpm";
  let full = args;
  if (!existsSync(`${root}node_modules/.bin/turbo`)) {
    const pkg = JSON.parse(readFileSync(`${root}package.json`, "utf8"));
    cmd = "npx";
    full = ["-y", `turbo@${pkg.devDependencies.turbo}`, ...args.slice(2)];
  }
  const run = spawnSync(cmd, full, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, cwd: root });
  if (run.status !== 0) throw new Error(`${cmd} ${full.join(" ")} failed:\n${run.stderr}`);
  // turbo (its version) or pnpm (an engines warning) may print lines before the JSON.
  return run.stdout.slice(run.stdout.search(/^\{/m));
}

/** The packages whose `test` task a turbo dry run would execute. */
function testedPackages(args) {
  const { tasks } = JSON.parse(turbo(args));
  return tasks
    .filter((t) => t.task === "test" && t.command && t.command !== "<NONEXISTENT>")
    .map((t) => t.package)
    .sort();
}

/**
 * What a package's typecheck generates that another package's tests may import (gitignored
 * build outputs). `--only` skips those typechecks, so a shard writes them first; each is quick.
 * A new generator run by a `typecheck` script and read by another package's tests goes here.
 */
export const GENERATE = [
  ["node", "packages/db/scripts/schema-version.mjs"],
  ["node", "scripts/gatekeeper-configurator-frames.mjs"],
  ["pnpm", "--filter", "@composable-os/runner", "run", "bundle"],
];

function run(cmd, args) {
  console.log(`$ ${cmd} ${args.join(" ")}`);
  const done = spawnSync(cmd, args, { stdio: "inherit" });
  if (done.error) throw done.error;
  if (done.status !== 0) process.exit(done.status ?? 1);
}

function pnpm(args) {
  console.log(`$ pnpm ${args.join(" ")}`);
  const run = spawnSync("pnpm", args, { stdio: "inherit" });
  if (run.error) throw run.error;
  if (run.status !== 0) process.exit(run.status ?? 1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, name, ...rest] = process.argv.slice(2);
  if (command === "--matrix" && name === "--changed") {
    // The changed files on stdin; turbo's own diff base from TURBO_SCM_BASE and TURBO_SCM_HEAD.
    const files = readFileSync(0, "utf8").split("\n").filter(Boolean);
    const ls = (extra) => JSON.parse(turbo(["exec", "turbo", "ls", ...extra, "--output=json"]));
    const items = ls([]).packages.items;
    const only = affectedTestPackages({
      files,
      packages: items.map((p) => p.path),
      names: Object.fromEntries(items.map((p) => [p.path, p.name])),
      affected: ls(["--affected"]).packages.items.map((p) => p.name),
      turbo: JSON.parse(readFileSync(new URL("../turbo.json", import.meta.url), "utf8")),
    });
    const tested = new Map(
      only === null ? [] : SHARDS.map((s) => [s.name, testedPackages(turboArgs(s, { dry: true }))]),
    );
    console.error(
      only === null ? "Every shard runs." : `The change reaches: ${only.join(", ") || "nothing"}`,
    );
    process.stdout.write(`${JSON.stringify(changedMatrix(SHARDS, tested, only))}\n`);
  } else if (command === "--matrix") {
    process.stdout.write(`${JSON.stringify(matrix())}\n`);
  } else if (command === "--list") {
    for (const shard of SHARDS) console.log(shard.name);
  } else if (command === "--run") {
    const named = SHARDS.find((s) => s.name === name);
    if (!named) {
      console.error(`No shard "${name}". The shards: ${SHARDS.map((s) => s.name).join(", ")}`);
      process.exit(1);
    }
    const only = rest[0] === "--only" ? (rest[1] ?? "").split(",").filter(Boolean) : [];
    const shard = limitShard(named, only);
    for (const [cmd, ...args] of GENERATE) run(cmd, args);
    pnpm(turboArgs(shard));
    if (shard.after) pnpm(shard.after);
  } else if (command === "--check") {
    const all = testedPackages(["exec", "turbo", "run", "test", "--dry=json"]);
    const runs = SHARDS.map((shard) => ({
      shard,
      packages: testedPackages(turboArgs(shard, { dry: true })),
    }));
    const problems = coverageProblems(all, runs);
    if (problems.length > 0) {
      console.error(`ci-unit-shards: ${problems.join("\n  ")}`);
      process.exit(1);
    }
    console.log(`ci-unit-shards: ${all.length} packages, each in one of ${SHARDS.length} shards`);
  } else {
    console.error(
      "Usage: ci-unit-shards.mjs --run <shard> [--only a,b] | --list | --check | --matrix [--changed]",
    );
    process.exit(2);
  }
}
