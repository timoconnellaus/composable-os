#!/usr/bin/env node
// Whether a change can alter a drawn screen or a shared part, for CI's Screens job
// (.github/workflows/ci.yml). Reads the changed file paths, one per line, on stdin and prints
// `true` or `false`. An empty list is `true`: with nothing to judge by, run it. What this misses
// (a type or a helper from another package) the nightly's run finds.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SCREENS = [
  // The drawings, their list and tools, the tokens, and the list of known faults.
  /^apps\/screens\//,
  /^design\/(tools|tokens)\//,
  /^design\/[^/]+\.json$/,
  // What they draw: the shared parts, the blocks with their words, and the staff app's screens.
  /^packages\/(ui|client|sdk\/src)\//,
  /^blocks\//,
  /^packs\//,
  /^apps\/app\/(src\/|pack-blocks-plugin\.ts$)/,
  // What draws them (React, Vite, axe-core, Chromium), and the job itself.
  /^pnpm-(lock|workspace)\.yaml$/,
  /^\.github\/(workflows\/ci\.yml|actions\/)/,
  /^scripts\/ci-screens\.mjs$/,
];
/** Beside the code, and drawn by nothing. */
const NOT_DRAWN = /(\.md|\.test\.tsx?|\.test\.mjs)$/;

/** Whether any of `paths` can change what a screen looks like. */
export function touchesScreens(paths) {
  const changed = paths.map((path) => path.trim()).filter(Boolean);
  if (!changed.length) return true;
  return changed.some(
    (path) => !NOT_DRAWN.test(path) && SCREENS.some((pattern) => pattern.test(path)),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.stdout.write(`${touchesScreens(readFileSync(0, "utf8").split("\n"))}\n`);
