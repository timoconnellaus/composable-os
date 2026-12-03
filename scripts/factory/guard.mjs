#!/usr/bin/env node
// Claude Code PreToolUse hook for factory sessions (docs/factory/README.md, "Guards"). It acts
// only in an item's workspace, and only from what the factory's state says that item is doing:
//
// - No session may reach the factory's home (the hidden scenarios, the state file) except the
//   contract session, which writes the scenarios. The scenario runner is a script, not a session.
// - The CI fixer may not edit tests: assertions, rows-read budgets and scenarios stay as verified.
//
// Elsewhere, or when the factory has no state, it allows everything. Exit code 2 refuses the call
// and shows the reason to the session.

import { globSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { role } from "./machine.mjs";
import { home, isInside, itemAt, load, real } from "./store.mjs";

const CHECK_FILES =
  /apps\/app\/e2e\/(factory-checks\.ts|factory-scene\.ts|factory-known\.json|machinery-text\.ts)/;
// A shell command that could change a file: redirection, in-place edits, moves, copies, git
// checkouts and scripts.
const BASH_WRITE =
  /(>|\bsed\b|\btee\b|\bmv\b|\bcp\b|\brm\b|\bgit\s+(checkout|restore|apply)|\bnode\b|\bpython|\bperl\b|\bpatch\b)/;
const TEST_FILE =
  /(\.test\.[cm]?[jt]sx?|\.spec\.[cm]?[jt]sx?|\/e2e\/|\/test\/|\/tests\/|\/__tests__\/|\/acceptance\/)/;
const WRITE_TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);

// A wildcard path never names the home, so expand every wildcard in the call (with ~ and $HOME
// resolved) and refuse if anything it matches is inside it: `cat ~/.c*/sc*/*` is caught here, not
// only by the sandbox.
export function globsInto(text, factoryHome) {
  const tokens =
    text.match(/(?:~|\$HOME|\$\{HOME\}|\/)[^\s"'`;|&<>()]*[*?[][^\s"'`;|&<>()]*/g) ?? [];
  for (const raw of tokens) {
    const pattern = raw.replace(/^(~|\$HOME|\$\{HOME\})/, homedir());
    try {
      for (const hit of globSync(pattern)) if (isInside(hit, factoryHome)) return true;
      continue; // Expanded: it reaches only what it matched.
    } catch {}
    // A pattern too wide to expand safely, whose fixed prefix could still reach the home.
    const fixed = pattern.slice(0, pattern.search(/[*?[]/));
    if (
      fixed &&
      isInside(factoryHome, fixed.replace(/\/[^/]*$/, "") || "/") &&
      fixed.split("/").length <= homedir().split("/").length + 1
    )
      return true;
  }
  return false;
}

// `factory` and `gh` run outside the sandbox only when called plainly (no cd, pipe, redirect,
// `;`, `&&` or `$(...)`): in a compound call they run sandboxed and fail (EPERM on the state file,
// a TLS error from gh). Refuse those with the reason, so the session retries plainly.
export function compoundCall(command) {
  const bare = String(command ?? "")
    .replace(/'[^']*'/g, "''")
    .replace(/"(?:[^"\\]|\\.)*"/g, '""');
  if (!/(^|[;&|(`]\s*|\$\(\s*)(factory|gh)\s/.test(bare)) return null;
  const plain = /^\s*(factory|gh)\s/.test(bare) && !/[;&|<>`]|\$\(/.test(bare);
  return plain
    ? null
    : "Run `factory` and `gh` as a plain command, on their own: no cd, pipe, redirect, `;`, `&&` or `$(...)`. Only a plain call runs outside the sandbox; this one would fail inside it. The commands already run in this workspace.";
}

export function decide(input, state, factoryHome) {
  if (input.tool_name === "Bash") {
    const compound = compoundCall(input.tool_input?.command);
    if (compound) return compound;
  }
  const item = itemAt(state, input.cwd ?? process.cwd());
  if (!item) return null;
  const r = role(item);
  // Collapse repeated slashes so "a//b" can't slip past a match on "a/b".
  const text = JSON.stringify(input.tool_input ?? {}).replace(/\/{2,}/g, "/");
  const homeRefs = [factoryHome, real(factoryHome), ".composable-os-factory", "FACTORY_HOME"];
  if (r !== "contract" && (homeRefs.some((h) => text.includes(h)) || globsInto(text, factoryHome)))
    return `The factory's home (hidden scenarios and state) is closed to the ${r} of ${item.id}.`;
  const path = input.tool_input?.file_path ?? input.tool_input?.notebook_path ?? "";
  if (WRITE_TOOLS.has(input.tool_name) && /(^|\/)\.claude\//.test(path))
    return "A factory session may not change its own Claude settings.";
  // The screen checks and their list of known problems are the factory's, changed only by a
  // factory item: a builder can't make a finding pass by listing it or loosening a check.
  if (
    item.kind !== "factory" &&
    r !== "contract" &&
    CHECK_FILES.test(
      input.tool_name === "Bash" ? text : WRITE_TOOLS.has(input.tool_name) ? path : "",
    ) &&
    (input.tool_name !== "Bash" || BASH_WRITE.test(text))
  )
    return "The screen checks (apps/app/e2e/factory-*.ts, machinery-text.ts, factory-known.json) change only in a factory item. If a finding is wrong, stop and say so: the item goes back to the owner.";
  if (r === "ci-fixer" && WRITE_TOOLS.has(input.tool_name)) {
    if (TEST_FILE.test(path))
      return `The CI fixer may not change tests (${path}). If a test is wrong, stop and say so: the item goes back to the owner.`;
  }
  return null;
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, "utf8") || "{}");
  } catch {
    process.exit(0);
  }
  let reason = null;
  try {
    reason = decide(input, load(), home());
  } catch {
    reason = null; // A broken state file must not lock every session in the repo out.
  }
  if (reason) {
    process.stderr.write(`factory guard: ${reason}\n`);
    process.exit(2);
  }
}
