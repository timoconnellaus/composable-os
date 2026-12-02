// scripts/check-display.mjs: a local money or clock formatter is refused; a count is not.
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { check, localFormatters } from "./check-display.mjs";

const rules = (source) => localFormatters(source).map((f) => `${f.line} ${f.rule}`);

test("refuses a currency formatter, by Intl or toLocaleString", () => {
  assert.deepEqual(
    rules(
      'const a = new Intl.NumberFormat("en", { style: "currency", currency }).format(n);\n' +
        'const b = n.toLocaleString(undefined, { style: "currency", currency: "USD" });',
    ),
    ["1 currency formatter", "2 currency formatter"],
  );
});

test("refuses a date or clock formatter", () => {
  assert.deepEqual(
    rules(
      'const f = new Intl.DateTimeFormat("en", { timeStyle: "short" });\n' +
        "d.toLocaleTimeString();\n" +
        "d.toLocaleDateString(undefined, { day: 'numeric' });\n" +
        "fetched {new Date(at).toLocaleString()}",
    ),
    [
      "1 date or time formatter",
      "2 date or time formatter",
      "3 date or time formatter",
      "4 date or time formatter",
    ],
  );
});

test("passes a count, a plain number, the helpers and a comment naming a formatter", () => {
  assert.deepEqual(
    rules(
      "const selected = rows.length.toLocaleString();\n" +
        'new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(n);\n' +
        'formatMinor(9900, "AUD");\n' +
        "// not Intl.DateTimeFormat, nor toLocaleTimeString()\n" +
        "/* style: 'currency' */",
    ),
    [],
  );
});

test("the repository has no local money or clock formatter", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  assert.deepEqual(check(root), []);
});

test("refuses the device's clock and zone: times are the business's (U34.9)", () => {
  assert.deepEqual(
    rules(
      "next.setHours(9, 0, 0, 0);\n" +
        "const day = (date.getDay() + 6) % 7;\n" +
        "const zone = viewerTimeZone();\n" +
        "const timezone = useMemo(browserTimeZone, []);\n" +
        "const utc = at.getUTCHours();\n" +
        "const zone2 = displayZone();",
    ),
    [
      "1 use of the device's clock",
      "2 use of the device's clock",
      "3 use of the device's time zone",
      "4 use of the device's time zone",
    ],
  );
});

test("refuses a day or a time sliced off the machine's clock", () => {
  assert.deepEqual(
    rules(
      "const day = new Date().toISOString().slice(0, 10);\n" +
        "const time = new Date(end).toISOString().slice(11, 16);\n" +
        "const stamp = new Date().toISOString();\n" +
        "const head = text.slice(0, 10);",
    ),
    [
      "1 day or time read off the machine's clock (UTC)",
      "2 day or time read off the machine's clock (UTC)",
    ],
  );
});

test("refuses a time zone named to the reader, not one passed along", () => {
  assert.deepEqual(
    rules(
      "<p>Times are in {zone}.</p>\n" +
        "<Text>{timeZone}</Text>\n" +
        "by the end of this day (UTC).\n" +
        "return `Waiting until ${time} UTC`;\n" +
        "<Desk date={date} timeZone={timeZone} zone={zone} />\n" +
        'const tz = shift.zone ?? zone ?? "UTC";\n' +
        "useDay({ date, timeZone });",
    ),
    [
      "1 time zone named to the reader",
      "2 time zone named to the reader",
      "3 time zone named to the reader",
      "4 time zone named to the reader",
    ],
  );
});

test("says a clock or zone problem plainly, not as a local formatter", () => {
  assert.ok(localFormatters("d.getHours();").every((f) => f.plain));
  assert.ok(localFormatters("d.toLocaleTimeString();").every((f) => !f.plain));
});
