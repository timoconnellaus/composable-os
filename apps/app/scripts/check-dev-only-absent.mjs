// A production build (`vite build`, what a release ships: scripts/release/build-release.ts builds
// cos-app the same way) holds none of local development's one-click sign-in
// (src/components/dev-quick-sign-in.tsx): not its module, not its buttons, not the accounts or
// passwords it signs in with. The sign-in page imports it only behind `import.meta.env.DEV`, which
// the build replaces with false; this check is what shows the import was dropped, in the browser's
// assets and in the Worker alike.
//
// It reads the build `check-built-server-fns.mjs` made (`test:built` runs both), or builds one.
//
//   node scripts/check-dev-only-absent.mjs [--skip-build]
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** What only the dev sign-in holds: a build with any of these ships it. */
export const DEV_ONLY_MARKERS = [
  // Its test id, quoted, and its path: never a checkout's own folder name (a worktree may be named
  // for the feature), which a build can hold in an absolute path.
  '"dev-quick-sign-in"',
  "components/dev-quick-sign-in",
  "Local development only",
  "coach-password-not-secret",
  "e2e-password-not-secret",
];

/** What the sign-in page itself holds: a build without it was not the app's (an empty dist). */
export const SIGN_IN_MARKER = "Email me a code";

function filesUnder(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...filesUnder(path));
    else out.push(path);
  }
  return out;
}

/**
 * Every file of `dist` (its `client` and `server`) named for, or holding, a dev-only marker; and
 * whether the sign-in page was found at all, so an empty or partial build never passes.
 */
export function devOnlyFindings(dist) {
  const findings = [];
  let signInPage = false;
  for (const part of ["client", "server"]) {
    const dir = join(dist, part);
    if (!existsSync(dir)) {
      findings.push(`${part}/ is missing: build the app first`);
      continue;
    }
    for (const file of filesUnder(dir)) {
      const name = relative(dist, file);
      if (name.includes("dev-quick-sign-in")) findings.push(`${name}: the module's own chunk`);
      // The code and pages a build runs, not its source maps: a map holds the sign-in page's own
      // source text, which names the module in the branch the build dropped.
      if (!/\.(m?js|html|css|json)$/.test(file)) continue;
      const text = readFileSync(file, "utf8");
      if (text.includes(SIGN_IN_MARKER)) signInPage = true;
      for (const marker of DEV_ONLY_MARKERS) {
        if (text.includes(marker)) findings.push(`${name}: holds "${marker}"`);
      }
    }
  }
  if (!signInPage) findings.push(`no file holds the sign-in page ("${SIGN_IN_MARKER}")`);
  return findings;
}

function main() {
  if (!process.argv.includes("--skip-build")) {
    const build = spawnSync("pnpm", ["exec", "vite", "build"], { cwd: APP, stdio: "inherit" });
    if (build.status !== 0) process.exit(build.status ?? 1);
  }
  const findings = devOnlyFindings(join(APP, "dist"));
  if (findings.length) {
    for (const finding of findings) console.error(`FAIL ${finding}`);
    console.error("\nThe production build holds local development's one-click sign-in.");
    process.exit(1);
  }
  console.log("The production build holds no part of local development's one-click sign-in.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
