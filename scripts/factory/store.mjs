// Where the factory keeps things, outside every checkout, in two places:
//
//   $FACTORY_HOME (default ~/.composable-os-factory): hidden. The OS sandbox and the guard close it
//   to every session in an item's workspace (the contract session may write its own scenarios).
//     scenarios/<item>/     the item's executable scenarios and manifest.json, until merge
//     briefs/<item>.md      a private item's brief (one not on GitHub)
//     runs/                 scenario runs: clean checkouts and their logs
//
//   $FACTORY_SHARED (default ~/.local/share/composable-os-factory): open, so the `factory` command
//   loads even inside a sandbox, and the design check can read the walkthroughs.
//     bin/                  the installed factory (`factory install`)
//     state.json            items, their gates in kim, the owner's stage ranking, the line's state, parallelism, the kim factory
//     walkthroughs/<item>/  recorded walkthroughs: videos, scene pictures, their words and findings
//     kim/                  the snapshot as last pushed to kim, measures, the last batch of events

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

export function shared() {
  return resolve(
    process.env.FACTORY_SHARED ?? join(homedir(), ".local/share/composable-os-factory"),
  );
}

// The browser slots' folder (slots.mjs), beside the state.
export const browserSlots = () => join(shared(), "browser-slots");

export const paths = {
  state: () => join(shared(), "state.json"),
  scenarios: (id) => join(home(), "scenarios", id),
  walkthroughs: (id) => join(shared(), "walkthroughs", id),
  brief: (id) => join(home(), "briefs", `${id}.md`),
};

const empty = () => ({ version: 1, items: {}, ranking: [], line: "running", parallel: 1 });

export function load() {
  const file = paths.state();
  if (!existsSync(file)) return empty();
  return { ...empty(), ...JSON.parse(readFileSync(file, "utf8")) };
}

export function save(state) {
  mkdirSync(shared(), { recursive: true });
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
