#!/usr/bin/env node
// Issue #747: `pnpm lint` fails on a committed generated file that a change in another package
// made stale, and names the file and the command that fixes it. A builder runs lint before every
// `built`; it has no reason to run the products or core tests when it changed a pack, so a stale
// file used to surface only in CI, an hour later.
//
// The files it checks, each with its fix:
// - products/test/__snapshots__/expanded-objects.json, every shipped pack object as the host reads
//   it (stage 89, ADR 1140): `pnpm --filter @composable-os/products exec vitest run -u`.
// - packages/core/api/v1/<audience>.json, the API contract (stage 23, ADR 0417):
//   `pnpm --filter @composable-os/core api-contract`.
//
// It never writes either: the snapshot test runs with `--update=none`, and the contract is read
// from what its test prints and compared with the committed files.
//
//   node scripts/check-generated.mjs [--snapshot <file>] [--contract-dir <dir>]
//
// The flags point it at copies, for its own test (scripts/check-generated.test.mjs).
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export const SNAPSHOT = "products/test/__snapshots__/expanded-objects.json";
export const SNAPSHOT_FIX = "pnpm --filter @composable-os/products exec vitest run -u";
export const CONTRACT_DIR = "packages/core/api/v1";
export const CONTRACT_FIX = "pnpm --filter @composable-os/core api-contract";
// What scripts/write-api-contract.mjs in packages/core writes.
export const CONTRACT_FILES = ["staff", "customer", "public", "practitioner", "roles"];

function run(cmd, args, options) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    // Read as text, not as bytes joined chunk by chunk: a character of several bytes (the "…" in
    // a description) that falls across two chunks would otherwise arrive as two broken halves,
    // and the contract would read as stale.
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (d) => {
      out += d;
    });
    child.stderr.on("data", (d) => {
      out += d;
    });
    child.on("error", (error) => resolve({ code: 1, out: `${out}\n${error.message}` }));
    child.on("close", (code) => resolve({ code: code ?? 1, out }));
  });
}

const tail = (text, lines = 30) => text.trimEnd().split("\n").slice(-lines).join("\n");
const shown = (file) => {
  const rel = relative(root, file);
  return rel.startsWith("..") ? file : rel;
};

// The expanded-objects snapshot: its test, never updating. Returns the problems found.
export async function checkSnapshot({ snapshot = join(root, SNAPSHOT) } = {}) {
  const { code, out } = await run(
    "pnpm",
    ["exec", "vitest", "run", "test/expanded-objects.test.ts", "--update=none"],
    {
      cwd: join(root, "products"),
      env: { ...process.env, NO_COLOR: "1", EXPANDED_OBJECTS_SNAPSHOT: snapshot },
    },
  );
  if (code === 0) return [];
  const stale = /snapshot/i.test(out) && /mismatch|failed|obsolete|missing/i.test(out);
  return [
    {
      file: shown(snapshot),
      what: stale
        ? "is stale: the packs' expanded objects differ from it"
        : `could not be checked: its test failed\n${tail(out)}`,
      fix: SNAPSHOT_FIX,
    },
  ];
}

// The API contract as the registry makes it, read from what its test prints (as
// packages/core/scripts/write-api-contract.mjs reads it). Returns { audience: contract }, or an
// error with the test's output.
export async function computeContract() {
  const { out } = await run(
    "pnpm",
    ["exec", "vitest", "run", "test/api-contract.test.ts", "--silent=false", "--update=none"],
    {
      cwd: join(root, "packages/core"),
      env: { ...process.env, NO_COLOR: "1", PRINT_API_CONTRACT: "1" },
    },
  );
  const marker = "API_CONTRACT ";
  const contract = {};
  for (const line of out.split("\n")) {
    const at = line.indexOf(marker);
    if (at < 0) continue;
    const rest = line.slice(at + marker.length);
    const space = rest.indexOf(" ");
    try {
      contract[rest.slice(0, space)] = JSON.parse(rest.slice(space + 1));
    } catch {
      // A line cut short: the count below says so.
    }
  }
  if (!CONTRACT_FILES.every((name) => name in contract)) {
    return { error: `its test did not print the contract\n${tail(out)}` };
  }
  return { contract };
}

// The committed contract files against the computed contract. Returns the problems found.
export async function checkContract({ contractDir = join(root, CONTRACT_DIR), contract } = {}) {
  const computed = contract ? { contract } : await computeContract();
  if (computed.error) {
    return [
      {
        file: `${shown(contractDir)}/`,
        what: `could not be checked: ${computed.error}`,
        fix: CONTRACT_FIX,
      },
    ];
  }
  const problems = [];
  for (const name of CONTRACT_FILES) {
    const file = join(contractDir, `${name}.json`);
    let committed;
    try {
      committed = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
    } catch {
      committed = undefined;
    }
    if (!isDeepStrictEqual(committed, computed.contract[name])) {
      problems.push({
        file: shown(file),
        what:
          committed === undefined
            ? "is missing or not JSON"
            : "is stale: the registry's API contract differs from it",
        fix: CONTRACT_FIX,
      });
    }
  }
  return problems;
}

export async function checkGenerated(options = {}) {
  const [snapshot, contract] = await Promise.all([checkSnapshot(options), checkContract(options)]);
  return [...snapshot, ...contract];
}

export function report(problems) {
  if (!problems.length)
    return "Generated files are current (expanded-objects snapshot, API contract).\n";
  const lines = ["A committed generated file is stale. Regenerate it, then commit it:"];
  for (const p of problems) lines.push(`- ${p.file} ${p.what}\n  Fix: ${p.fix}`);
  return `${lines.join("\n")}\n`;
}

function flag(args, name) {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  // CI's quick check on a pull request that reaches neither core's nor the products' tests (the
  // "What changed" job decides): nothing it changed can make these files stale.
  if (process.env.COS_SKIP_GENERATED === "1") {
    process.stdout.write(
      "Generated files: not checked (the change reaches neither core nor the products).\n",
    );
    process.exit(0);
  }
  const args = process.argv.slice(2);
  const snapshot = flag(args, "--snapshot");
  const contractDir = flag(args, "--contract-dir");
  const problems = await checkGenerated({
    ...(snapshot ? { snapshot: resolve(snapshot) } : {}),
    ...(contractDir ? { contractDir: resolve(contractDir) } : {}),
  });
  (problems.length ? process.stderr : process.stdout).write(report(problems));
  process.exit(problems.length ? 1 : 0);
}
