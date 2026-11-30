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
