// The scenario runner (docs/factory/README.md, "Verify"). It runs an item's hidden scenarios as
// tests from a clean checkout of one commit, so a pass means "this commit does what the owner's
// examples say", not "it worked in the builder's worktree".
//
// The contract session writes $FACTORY_HOME/scenarios/<item>/ with the scenario files and a
// manifest.json:
//
//   {
//     "files": [{ "from": "setup.test.ts", "to": "packages/core/test/factory-s91-2.test.ts" }],
//     "commands": ["pnpm --filter @composable-os/core exec vitest run test/factory-s91-2.test.ts"],
//     "walkthrough": {                     // screens only
//       "command": "pnpm --filter @composable-os/app exec playwright test e2e/factory-s29-6.spec.ts",
//       "videos": "apps/app/test-results"  // copied to $FACTORY_HOME/walkthroughs/<item>/<sha>/
//     }
//   }
//
// `files[].to` is where each scenario goes in the checkout, and where it is committed as a
// regression test when the item merges.

import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { home, paths } from "./store.mjs";

export function readManifest(id) {
  const file = join(paths.scenarios(id), "manifest.json");
  if (!existsSync(file))
    throw new Error(`${id} has no scenarios (${file}): the contract writes them`);
  const m = JSON.parse(readFileSync(file, "utf8"));
  if (
    !Array.isArray(m.files) ||
    !m.files.length ||
    !Array.isArray(m.commands) ||
    !m.commands.length
  )
    throw new Error(`${file} needs files and commands`);
  for (const f of m.files)
    if (f.to.startsWith("/") || f.to.includes("..")) throw new Error(`bad target ${f.to}`);
  return m;
}

function run(cmd, cwd, logFile) {
  const r = spawnSync("sh", ["-c", cmd], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, CI: "1", E2E_PORT: String(5300 + Math.floor(Math.random() * 600)) },
    maxBuffer: 1 << 28,
  });
  writeFileSync(logFile, `$ ${cmd}\n${r.stdout ?? ""}${r.stderr ?? ""}\n[exit ${r.status}]\n`, {
    flag: "a",
  });
  return r.status === 0;
}

// Runs the item's scenarios at `sha` in a fresh worktree under the factory's home.
export function runScenarios({ id, sha, repoRoot, walkthrough = false, keep = false }) {
  const manifest = readManifest(id);
  const dir = join(home(), "runs", `${id}-${sha.slice(0, 12)}`);
  const log = join(home(), "runs", `${id}-${sha.slice(0, 12)}.log`);
  mkdirSync(dirname(dir), { recursive: true });
  rmSync(log, { force: true });
  if (existsSync(dir))
    execFileSync("git", ["worktree", "remove", "--force", dir], { cwd: repoRoot, stdio: "ignore" });
  execFileSync("git", ["fetch", "origin", sha], { cwd: repoRoot, stdio: "ignore" });
  execFileSync("git", ["worktree", "add", "--detach", dir, sha], {
    cwd: repoRoot,
    stdio: "ignore",
  });
  let passed = false;
  let videos = null;
  try {
    // A clean checkout has no .dev.vars and no local D1: set it up the way a contributor would.
    passed = run(
      "pnpm install --frozen-lockfile --prefer-offline && node scripts/dev-setup.mjs",
      dir,
      log,
    );
    for (const f of manifest.files) {
      const to = join(dir, f.to);
      mkdirSync(dirname(to), { recursive: true });
      cpSync(join(paths.scenarios(id), f.from), to);
    }
    for (const cmd of manifest.commands) if (passed) passed = run(cmd, dir, log);
    if (passed && walkthrough && manifest.walkthrough) {
      passed = run(`FACTORY_VIDEO=1 ${manifest.walkthrough.command}`, dir, log);
      videos = join(paths.walkthroughs(id), sha.slice(0, 12));
      const from = join(dir, manifest.walkthrough.videos);
      if (existsSync(from)) cpSync(from, videos, { recursive: true });
    }
  } finally {
    if (!keep)
      execFileSync("git", ["worktree", "remove", "--force", dir], {
        cwd: repoRoot,
        stdio: "ignore",
      });
  }
  return { sha, passed, at: new Date().toISOString(), log, videos };
}
