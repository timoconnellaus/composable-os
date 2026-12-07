// scripts/check-local-anchor.mjs: a local date taken from now plus whole days is refused; and
// atLocal (apps/runner/test/at-local.ts), which replaces it, is right at any hour and zone.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { atLocal } from "../apps/runner/test/at-local.ts";
import { anchors, check } from "./check-local-anchor.mjs";

const lines = (source) => anchors(source).map((a) => `${a.line} ${a.what}`);
const calls = "const d = localDate(at);\n";

test("refuses minuteFrom anchored by DAY, and names the helper", () => {
  assert.deepEqual(
    lines(`${calls}const at = minuteFrom(-4 * DAY);\nconst b = minuteFrom(-20 * DAY + HOUR);`),
    ["2 minuteFrom(n * DAY)", "3 minuteFrom(n * DAY)"],
  );
  const root = mkdtempSync(join(tmpdir(), "anchor-"));
  writeFileSync(join(root, "a.test.ts"), `${calls}const at = minuteFrom(5 * DAY);\n`);
  assert.match(check(root)[0], /^a\.test\.ts:2: .*atLocal/);
});

test("refuses Date.now() plus or minus DAY, with or without a factor", () => {
  assert.deepEqual(
    lines(
      `${calls}a(Date.now() - 20 * DAY);\nb(Date.now() + DAY);\nc(Date.now() - 3 * DAY + HOUR);`,
    ),
    [
      "2 Date.now() plus or minus DAY",
      "3 Date.now() plus or minus DAY",
      "4 Date.now() plus or minus DAY",
    ],
  );
});

test("passes minuteFrom in hours and minutes, and Date.now() alone", () => {
  assert.deepEqual(
    lines(`${calls}minuteFrom(-20 * MINUTE); minuteFrom(-HOUR * 3); localDate(Date.now());`),
    [],
  );
});

test("a comment is ignored; a comment marker inside a string hides nothing", () => {
  assert.deepEqual(lines(`${calls}// minuteFrom(-4 * DAY)\n/* Date.now() - DAY */`), []);
  assert.deepEqual(lines(`${calls}const u = "http://x"; const at = minuteFrom(-4 * DAY);`), [
    "2 minuteFrom(n * DAY)",
  ]);
  assert.deepEqual(
    lines(`${calls}const s = "/*"; const at = minuteFrom(-4 * DAY); const t = "*/";`),
    ["2 minuteFrom(n * DAY)"],
  );
});

test("a file that only defines localDate is out of scope", () => {
  const source =
    "const localDate = (ms) => f(ms);\nconst at = minuteFrom(-4 * DAY);\nfunction localDate(x) {}";
  assert.deepEqual(lines(source), []);
});

test("walks test files only, skipping node_modules and dot-folders", () => {
  const root = mkdtempSync(join(tmpdir(), "anchor-"));
  const bad = `${calls}minuteFrom(DAY);\n`;
  for (const d of ["x", "node_modules", ".hidden"]) mkdirSync(join(root, d));
  writeFileSync(join(root, "x", "a.test.ts"), bad);
  writeFileSync(join(root, "x", "helper.ts"), bad);
  writeFileSync(join(root, "node_modules", "b.test.ts"), bad);
  writeFileSync(join(root, ".hidden", "c.test.ts"), bad);
  assert.equal(check(root).length, 1);
});

test("the repository is clean", () => {
  assert.deepEqual(check(join(dirname(fileURLToPath(import.meta.url)), "..")), []);
});

// atLocal: the wall clock it lands on, read back in the zone.
const wall = (ms, zone) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date(ms))
    .replace(", ", "T");

const SYDNEY = "Australia/Sydney";
function at(t, now, fn) {
  t.mock.timers.reset();
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(now) });
  return fn();
}

test("atLocal is the fixed local time at 22:30 and 00:30 Sydney", (t) => {
  // 22:30 Sydney (AEDT, +11) on 2026-12-07 is 11:30 UTC; 00:30 on 2026-12-08 is 13:30 UTC the day before.
  at(t, "2026-12-07T11:30:00Z", () => {
    assert.equal(wall(atLocal(0, 12, SYDNEY), SYDNEY), "2026-12-07T12:00");
    assert.equal(wall(atLocal(5, 12, SYDNEY), SYDNEY), "2026-12-12T12:00");
    assert.equal(wall(atLocal(-4, 9, SYDNEY), SYDNEY), "2026-12-03T09:00");
  });
  at(t, "2026-12-07T13:30:00Z", () => {
    assert.equal(wall(atLocal(0, 12, SYDNEY), SYDNEY), "2026-12-08T12:00");
    assert.equal(wall(atLocal(-4, 12, SYDNEY), SYDNEY), "2026-12-04T12:00");
  });
  at(t, "2026-12-07T11:30:00Z", () =>
    assert.equal(wall(atLocal(1, undefined, SYDNEY), SYDNEY), "2026-12-08T12:00"),
  );
});

test("atLocal is right on both Sydney daylight-saving change days", (t) => {
  // 2026: DST ends Sun 5 Apr (03:00 -> 02:00) and starts Sun 4 Oct (02:00 -> 03:00).
  for (const [now, days, hour, want] of [
    ["2026-04-03T11:30:00Z", 2, 12, "2026-04-05T12:00"],
    ["2026-04-04T00:00:00Z", 1, 2, "2026-04-05T02:00"],
    ["2026-04-04T00:00:00Z", 1, 12, "2026-04-05T12:00"],
    ["2026-04-05T14:30:00Z", 0, 12, "2026-04-06T12:00"],
    ["2026-10-03T00:00:00Z", 1, 12, "2026-10-04T12:00"],
    ["2026-10-03T00:00:00Z", 2, 12, "2026-10-05T12:00"],
    ["2026-10-03T14:30:00Z", -1, 12, "2026-10-03T12:00"],
    // An hour that falls just before the change, whose UTC reading falls after it.
    ["2026-10-03T00:00:00Z", 0, 20, "2026-10-03T20:00"],
    ["2026-04-04T00:00:00Z", 0, 20, "2026-04-04T20:00"],
  ]) {
    at(t, now, () => {
      const got = wall(atLocal(days, hour, SYDNEY), SYDNEY);
      assert.equal(got, want, `${now} ${days} ${hour}`);
    });
  }
});

test("atLocal is right in Kolkata and New York", (t) => {
  at(t, "2026-12-07T20:00:00Z", () => {
    // Kolkata is +05:30: 01:30 on the 8th. New York is -05:00: 15:00 on the 7th.
    assert.equal(wall(atLocal(0, 12, "Asia/Kolkata"), "Asia/Kolkata"), "2026-12-08T12:00");
    assert.equal(atLocal(0, 12, "Asia/Kolkata"), Date.parse("2026-12-08T06:30:00Z"));
    assert.equal(wall(atLocal(3, 12, "America/New_York"), "America/New_York"), "2026-12-10T12:00");
    assert.equal(atLocal(3, 12, "America/New_York"), Date.parse("2026-12-10T17:00:00Z"));
  });
  at(t, "2026-03-07T23:00:00Z", () => {
    // New York spring forward is 8 Mar 2026: noon on the 9th is EDT (-04:00).
    assert.equal(atLocal(2, 12, "America/New_York"), Date.parse("2026-03-09T16:00:00Z"));
  });
});
