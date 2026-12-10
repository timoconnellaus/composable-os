// COS-20: the member's History, Progress and training session on a phone write a day in words and
// an amount with its unit spaced ("57.5 kg", "45 s", "90 s rest", "+30 s"), never a raw
// `YYYY-MM-DD` or "57.5kg" / "45s" (agreed example 10). These read the three blocks' sources.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const blocks = {
  "programs-native-history": "history-screen.tsx",
  "programs-native-progress": "progress-screen.tsx",
  "programs-native-session": "session-screen.tsx",
};
const sources = Object.entries(blocks).map(([block, file]) => ({
  block,
  text: readFileSync(join(root, "packs", "programs", "blocks", block, file), "utf8"),
}));

/** Lines where a number, or a `{…}` / `${…}` that writes one, has "s" or "kg" glued to it. */
export function gluedUnits(text) {
  return text
    .split("\n")
    .map((line, i) => ({ line: i + 1, text: line.trim() }))
    .filter((l) => /(\d|\})(s|kg)\b/.test(l.text));
}

/**
 * Lines that show a record's `date` as it is: in a template's `${…}`, a JSX child or prop `{…}`
 * or a list of words joined for a title, without `formatDay` (or `shortDay`, which calls it). A
 * date compared, looked up or given to a view that formats it (`day=`, `date=`, `at=`) is not.
 */
export function rawDates(text) {
  return text
    .split("\n")
    .map((line, i) => ({ line: i + 1, text: line.trim() }))
    .filter((l) => {
      const shown = l.text.replace(/(formatDay|shortDay)\([^)]*\.date\)/g, "");
      return (
        /\$\{[^}]*\.date\b/.test(shown) ||
        [...shown.matchAll(/(\b[\w-]+=)?\{[^{}]*\.date\b[^{}]*\}/g)].some(
          (m) => !/^(day|date|at)=$/.test(m[1] ?? ""),
        ) ||
        /\[[^\]]*\.date\b[^\]]*\]\.(filter|join)/.test(shown)
      );
    });
}

// The samples write a template placeholder as `#{…}`, so they read as source text, not templates.
const src = (text) => text.replaceAll("#{", "${");

test("the check finds the glued forms the screens used to write", () => {
  assert.equal(gluedUnits(src("<Text>{restFor}s rest</Text>")).length, 1);
  assert.equal(gluedUnits(src('label="+30s"')).length, 1);
  assert.equal(gluedUnits(src("`#{seconds}s ■`")).length, 1);
  assert.equal(gluedUnits(src("`#{s.actual.load}kg`")).length, 1);
  assert.equal(gluedUnits(src("`#{restFor} s rest` · `#{load} kg` · +30 s")).length, 0);
  assert.equal(rawDates(src('title={`#{s.date ?? ""} · #{s.name}`}')).length, 1);
  assert.equal(rawDates(src("[session.programTitle, formatDay(session.date)]")).length, 0);
  // A JSX child or a prop that shows it is the date as it is; a view that formats it is given it.
  assert.equal(rawDates(src("<span>{row.date}</span>")).length, 1);
  assert.equal(rawDates(src("<Row title={row.date} />")).length, 1);
  assert.equal(rawDates(src("<DayView day={row.date} />")).length, 0);
  assert.equal(rawDates(src("<Stamp at={row.date} date={row.date} />")).length, 0);
  assert.equal(rawDates(src("if (row.date < monday) continue;")).length, 0);
});

for (const { block, text } of sources) {
  test(`${block}: no "kg" or "s" glued to its number`, () => {
    assert.deepEqual(gluedUnits(text), []);
  });
  test(`${block}: every date it shows goes through formatDay`, () => {
    assert.deepEqual(rawDates(text), []);
  });
}
