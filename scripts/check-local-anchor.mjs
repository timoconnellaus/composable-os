#!/usr/bin/env node
// A test that takes a local date from a time a whole number of days from now fails late in the
// evening in the organisation's zone (issue #779): now plus 5 days is still the clock time of now,
// which is already the next local date. This check, run by `pnpm lint`, reads every `*.test.ts`
// that calls `localDate(` and refuses:
//
// - `minuteFrom(` whose argument names `DAY`;
// - `Date.now()` plus or minus (`n *`) `DAY`.
//
// Use `atLocal(days, hour, zone)` from apps/runner/test/at-local.ts. A file that only defines
// `localDate`, without calling it, is out of scope.
//
//   node scripts/check-local-anchor.mjs    fails on a day-offset anchor in such a test
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const USE = "atLocal(days, hour, zone) from apps/runner/test/at-local.ts";

/**
 * Comments blanked, strings and templates kept (line numbers hold). Strings are matched first, so a
 * comment marker inside a string hides nothing.
 */
export function code(source) {
  const blank = (s) => s.replace(/[^\n]/g, " ");
  return source.replace(
    /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\[\s\S])*`|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    (m) => (m.startsWith("/*") || m.startsWith("//") ? blank(m) : m),
  );
}

/** The text of the balanced parentheses opened at `open` (index of "("). */
function balanced(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return text.slice(open + 1, i);
  }
  return text.slice(open + 1);
}

const lineOf = (text, index) => text.slice(0, index).split("\n").length;

/** The anchors refused in one file's text: `{ line, what }`; none if it does not call localDate. */
export function anchors(source) {
  const text = code(source);
  // Called, not defined: `const localDate = ...` and `function localDate(` do not count.
  const calls = [...text.matchAll(/(?<![\w$.])localDate\s*\(/g)].filter(
    (m) => !/(?:function\s+|const\s+|let\s+|var\s+)$/.test(text.slice(0, m.index)),
  );
  if (calls.length === 0) return [];
  const found = new Map();
  for (const m of text.matchAll(/\bminuteFrom\s*\(/g)) {
    const arg = balanced(text, m.index + m[0].length - 1);
    if (/\bDAY\b/.test(arg)) found.set(lineOf(text, m.index), "minuteFrom(n * DAY)");
  }
  for (const m of text.matchAll(
    /\bDate\.now\(\)\s*[+-]\s*(?:[\w.]+\s*\*\s*)*(?:[\w.]+\s*\*\s*)?DAY\b/g,
  )) {
    found.set(lineOf(text, m.index), "Date.now() plus or minus DAY");
  }
  return [...found].map(([line, what]) => ({ line, what })).sort((a, b) => a.line - b.line);
}

function walk(dir, out) {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry.startsWith(".")) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.test\.ts$/.test(entry)) out.push(path);
  }
}

export function check(root) {
  const paths = [];
  walk(root, paths);
  const problems = [];
  for (const p of paths.sort()) {
    const file = relative(root, p).split(sep).join("/");
    for (const a of anchors(readFileSync(p, "utf8"))) {
      problems.push(
        `${file}:${a.line}: ${a.what} gives a local date a day off late in the evening; use ${USE}`,
      );
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const problems = check(root);
  if (problems.length) {
    console.error(
      `Local dates from day-offset anchors (issue #779): ${problems.length} problem(s).\n` +
        problems.map((p) => `  ${p}`).join("\n"),
    );
    process.exit(1);
  }
  console.log("Local-anchor check passed: no test takes a local date from now plus whole days.");
}
