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
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { takeSlot } from "./slots.mjs";
import { browserSlots, home, load, paths } from "./store.mjs";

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
  // The run's e2e takes a browser slot (slots.mjs) for as long as it runs.
  const slot = takeSlot(browserSlots(), load().browsers ?? 2, { label: `${id} scenarios` });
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
      shrinkVideos(videos, log);
    }
  } finally {
    slot.release();
    if (!keep)
      execFileSync("git", ["worktree", "remove", "--force", dir], {
        cwd: repoRoot,
        stdio: "ignore",
      });
  }
  return { sha, passed, at: new Date().toISOString(), log, videos };
}

// Walkthroughs are uploaded for the owner to watch, so each is made small first: H.264 at most
// 960 wide, 10 frames a second, no sound, and clips under 2 seconds dropped. App screens are
// mostly still, so a minute is about 200 KB. Without ffmpeg the recordings stay as they are.
export function shrinkVideos(dir, log) {
  if (!existsSync(dir)) return;
  const webms = readdirSync(dir, { recursive: true })
    .map(String)
    .filter((f) => f.endsWith(".webm"));
  for (const f of webms) {
    const from = join(dir, f);
    const to = from.replace(/\.webm$/, ".mp4");
    const r = spawnSync(
      "ffmpeg",
      [
        "-y",
        "-loglevel",
        "error",
        "-i",
        from,
        "-vf",
        "scale='min(960,iw)':-2,fps=10",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "30",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-an",
        to,
      ],
      { encoding: "utf8" },
    );
    if (r.status === 0) {
      rmSync(from);
      // A page that opened and closed (a sign-in, a second tab) leaves a blank second or so.
      const d = spawnSync(
        "ffprobe",
        ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", to],
        { encoding: "utf8" },
      );
      if (Number(d.stdout) < 2) rmSync(to);
    } else if (log)
      writeFileSync(log, `\nffmpeg left ${f} as it was: ${r.stderr ?? r.error}\n`, { flag: "a" });
  }
}

// Script tests (`node --test`) run only when `pnpm lint` names them, unlike vitest files, which
// their packages find on their own. Adds each such scenario file to that list; returns the new
// package.json text, or null when nothing changed.
export function registerScriptTests(pkgText, files) {
  const pkg = JSON.parse(pkgText);
  const lint = pkg.scripts?.lint;
  if (!lint) return null;
  const parts = lint.split(" && ");
  const at = parts.findIndex((p) => p.startsWith("node --test "));
  if (at < 0) return null;
  const listed = new Set(parts[at].split(" ").slice(2));
  const add = files.filter(
    (f) => /\.test\.(mjs|ts)$/.test(f) && /(^|\/)scripts\//.test(f) && !listed.has(f),
  );
  if (!add.length) return null;
  parts[at] = `${parts[at]} ${add.join(" ")}`;
  return pkgText.replace(JSON.stringify(lint), JSON.stringify(parts.join(" && ")));
}

// What a screen item's walkthrough must record (docs/factory/roles/contract.md): the owner
// watches it at both widths, so its command runs the desktop and phone projects. Null when fine.
export function walkthroughProblem(manifest) {
  const cmd = manifest?.walkthrough?.command;
  if (!cmd || !manifest.walkthrough.videos)
    return "a screen item's manifest needs a walkthrough block: { command, videos }";
  const missing = ["desktop", "phone"].filter((p) => !cmd.includes(`--project=${p}`));
  return missing.length
    ? `the walkthrough must record both widths: add ${missing.map((p) => `--project=${p}`).join(" ")} to its command`
    : null;
}
