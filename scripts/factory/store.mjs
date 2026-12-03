// Where the factory keeps its state: outside every checkout, so no session working in a repo can
// read the hidden scenarios by accident, and the Orca plugin can read one file.
//
//   $FACTORY_HOME (default ~/.composable-os-factory)
//     state.json            items, the owner's stage ranking, the line's state, parallelism
//     scenarios/<item>/     the item's executable scenarios and manifest.json, until merge
//     walkthroughs/<item>/  recorded walkthrough videos
//     briefs/<item>.md      a private item's brief (one not on GitHub)

import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";

export function home() {
  return resolve(process.env.FACTORY_HOME ?? join(homedir(), ".composable-os-factory"));
}

export const paths = {
  state: () => join(home(), "state.json"),
  scenarios: (id) => join(home(), "scenarios", id),
  walkthroughs: (id) => join(home(), "walkthroughs", id),
  brief: (id) => join(home(), "briefs", `${id}.md`),
};

const empty = () => ({ version: 1, items: {}, ranking: [], line: "running", parallel: 1 });

export function load() {
  const file = paths.state();
  if (!existsSync(file)) return empty();
  return { ...empty(), ...JSON.parse(readFileSync(file, "utf8")) };
}

export function save(state) {
  mkdirSync(home(), { recursive: true });
  const file = paths.state();
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`);
  renameSync(tmp, file); // atomic, so the plugin never reads half a file
}

// A path with symlinks resolved as far as it exists (/tmp and /private/tmp are one place).
export function real(path) {
  let p = resolve(path);
  const rest = [];
  while (!existsSync(p) && p !== resolve(p, "..")) {
    rest.unshift(p.slice(resolve(p, "..").length + 1));
    p = resolve(p, "..");
  }
  try {
    p = realpathSync(p);
  } catch {}
  return resolve(p, ...rest);
}

// The item whose workspace holds this path, if any.
export function itemAt(state, path) {
  return Object.values(state.items).find((i) => i.worktree && isInside(path, i.worktree)) ?? null;
}

export function isInside(path, dir) {
  const p = real(path);
  const d = real(dir);
  return p === d || p.startsWith(d + sep);
}
