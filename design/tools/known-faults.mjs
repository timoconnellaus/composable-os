// design/known-faults.json: the faults the screens and shared parts had when their checks began
// (screens-check.mjs, parts-a11y.mjs), so an old one stops nobody and a new one fails. It only
// shrinks: more of a fault than its line fails, and so does fewer until --update takes the line
// down, so a fault that is fixed does not come back.
//
//   { "<check>": { "<where>": { "<fault>": n } } }
//
// `where` is the view that draws the screen, a shared thing drawn round many (the staff shell, a
// toast), or a shared part. Rows drawn by the same code count once, and a view drawn in several
// states counts the state with the most, so a longer list or a new state with an old fault passes.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./harness.mjs";

const FILE = join(ROOT, "design/known-faults.json");

export const readKnown = () => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {});

const sorted = (object, each = (value) => value) =>
  Object.fromEntries(
    Object.keys(object)
      .sort()
      .map((key) => [key, each(object[key])]),
  );
const filled = (object) =>
  Object.fromEntries(Object.entries(object).filter(([, value]) => Object.keys(value).length));

/**
 * The list as it is written: in order, and without a place that has no fault left. A check keeps its
 * line when its last fault is fixed: --update takes a check with no line for a new one, and would
 * write down whatever it finds.
 */
export const tidy = (known) =>
  sorted(known, (places) => filled(sorted(places, (faults) => sorted(faults))));

export const writeKnown = (known) =>
  writeFileSync(FILE, `${JSON.stringify(tidy(known), null, 2)}\n`);

const sum = (faults = {}) => Object.values(faults).reduce((a, b) => a + b, 0);
export const total = (places = {}) => Object.values(places).reduce((n, f) => n + sum(f), 0);

/**
 * One check's findings, counted: `drawings` is `[{ where, findings: [{ fault, shared?, made? }] }]`,
 * one for each time something was drawn. Findings made the same (rows of one list) count once, and a
 * place drawn more than once counts the drawing with the most.
 */
export function count(drawings) {
  const out = {};
  for (const { where, findings } of drawings) {
    const here = {};
    const counted = new Set();
    for (const { fault, shared, made } of findings) {
      const place = shared ?? where;
      const one = JSON.stringify([place, fault, made]);
      if (made && counted.has(one)) continue;
      counted.add(one);
      here[place] ??= {};
      here[place][fault] = (here[place][fault] ?? 0) + 1;
    }
    for (const [place, faults] of Object.entries(here)) {
      out[place] ??= {};
      for (const [fault, n] of Object.entries(faults))
        out[place][fault] = Math.max(out[place][fault] ?? 0, n);
    }
  }
  return out;
}

/**
 * What is not as the list says: `more` than it (a new fault), and `fewer` (the list has to come
 * down), each `{ where, fault, now, was }`. A run of some screens alone (`whole` false) cannot tell
 * what is gone.
 */
export function compare(found, known, { whole = true } = {}) {
  const more = [];
  const fewer = [];
  for (const where of [...new Set([...Object.keys(found), ...Object.keys(known)])].sort()) {
    const faults = { ...found[where], ...known[where] };
    for (const fault of Object.keys(faults).sort()) {
      const now = found[where]?.[fault] ?? 0;
      const was = known[where]?.[fault] ?? 0;
      if (now > was) more.push({ where, fault, now, was });
      if (now < was && whole) fewer.push({ where, fault, now, was });
    }
  }
  return { more, fewer };
}

/**
 * The list after --update, never longer than it was. A place may swap one old fault for another (a
 * colour or a size changed) while its total does not rise, and a view that moved (its old name is
 * drawn no more: `drawn` has every name that is) takes its faults with it. The rest stays new.
 */
export function lowered(found, known, drawn) {
  const out = {};
  const gone = Object.keys(known).filter((where) => !drawn.has(where));
  const left = {};
  for (const where of gone)
    for (const [fault, n] of Object.entries(known[where])) left[fault] = (left[fault] ?? 0) + n;
  for (const [where, now] of Object.entries(found)) {
    const was = known[where];
    if (was && sum(now) <= sum(was)) {
      out[where] = now;
      continue;
    }
    out[where] = {};
    for (const [fault, n] of Object.entries(now)) {
      const kept = Math.min(n, was ? (was[fault] ?? 0) : (left[fault] ?? 0));
      if (!was && kept) left[fault] -= kept;
      if (kept) out[where][fault] = kept;
    }
  }
  return out;
}
