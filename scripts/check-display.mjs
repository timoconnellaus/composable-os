#!/usr/bin/env node
// Money, clock times and dates read one way everywhere (issue #577): `$99.00` and `6:00 am`, from
// the display helpers (packages/sdk/src/display.ts, re-exported by `@composable-os/client`). This check, run
// by `pnpm lint`, reads the screens' code (the app, the blocks, the packs' clients and blocks, the
// shared parts) and the host's Today lines, and refuses a formatter written beside the helpers:
//
// - a currency formatter: `style: "currency"` (Intl.NumberFormat, toLocaleString);
// - a date or clock formatter: `Intl.DateTimeFormat`, `toLocaleDateString`, `toLocaleTimeString`,
//   or `toLocaleString` on a Date.
//
// A count's `toLocaleString()` and a plain `Intl.NumberFormat` (a percentage, a number) are not
// money or a time, and pass.
//
// Times are the business's, and no zone is shown (UI rule U34.9; the page's zone is said once,
// `setDisplayZone`, and every helper reads it). So it also refuses, in the same code:
//
// - the device's clock: `getHours()`, `setDate()` and the rest of Date's local parts, and
//   `viewerTimeZone()` used as where times are shown;
// - the machine's clock: `toISOString().slice(0, 10)` for a day, `.slice(11, 16)` for a time;
// - a zone named to the reader: "Times are in …", a bare `{zone}` in a sentence, "… UTC".
//
//   node scripts/check-display.mjs    fails on a local money or clock formatter
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** The folders read, from the repository root. A pack's folders are found under `packs/<id>/`. */
export const ROOTS = [
  "apps/app/src",
  "blocks",
  "packages/client/src",
  "packages/ui/src",
  "packages/core/src/today",
  "packages/sdk/src",
];
const PACK_FOLDERS = ["client", "blocks"];

/**
 * Where a formatter may be written, with why. `file` is from the repository root; every rule is
 * allowed in it.
 * @type {{ file: string, why: string }[]}
 */
export const ALLOW = [
  {
    file: "packages/sdk/src/display.ts",
    why: "the display helpers themselves: the one definition of each format",
  },
  {
    file: "packages/ui/src/lib/places.ts",
    why: "a time zone's UTC offset (GMT+11) beside its name in the zone picker: no date or time is shown, and the display helpers have no offset",
  },
  {
    file: "packages/ui/src/components/place-inputs.tsx",
    why: "the time zone picker itself (Settings → General, a record's own zone): the one control whose options are zones, named as places",
  },
  {
    file: "apps/app/src/routes/_app/setup.tsx",
    why: "the setup wizard's guess at where the business is, from the device, before it has said: the one place the device's zone is right",
  },
];

/** What is refused, and what to use instead. */
export const RULES = [
  {
    name: "currency formatter",
    test: /style:\s*["']currency["']/,
    use: "formatMinor or formatMajor from @composable-os/client",
  },
  {
    name: "date or time formatter",
    test: /\bIntl\.DateTimeFormat\b/,
    use: "formatDay, formatClock, formatDayTime, dateIn or viewerTimeZone from @composable-os/client",
  },
  {
    name: "date or time formatter",
    test: /\.toLocale(?:Date|Time)String\s*\(/,
    use: "formatDay or formatClock from @composable-os/client",
  },
  {
    name: "date or time formatter",
    test: /\bDate\b[^;\n]*\)\s*\.toLocaleString\s*\(/,
    use: "formatDayTime from @composable-os/client",
  },
];

/** The same for a time: the business's, with no zone said (U34.9). Checked like the formatters. */
RULES.push(
  {
    name: "use of the device's clock",
    plain: true,
    test: /\.(?:get|set)(?:Hours|Minutes|Seconds|Date|Day|Month|FullYear)\s*\(/,
    use: "dateIn, timeIn, momentIn, addDays or weekOf from @composable-os/client: the business's day and time, wherever the device is",
  },
  {
    name: "use of the device's time zone",
    plain: true,
    test: /\b(?:viewerTimeZone|browserTimeZone)\s*\(|useMemo\(\s*(?:viewerTimeZone|browserTimeZone)\b/,
    use: "displayZone from @composable-os/client (the business's zone), or no zone at all: the helpers read it",
  },
  {
    name: "day or time read off the machine's clock (UTC)",
    plain: true,
    test: /\.toISOString\(\)\s*\.slice\(\s*(?:0,\s*10|11,\s*16)\s*\)/,
    use: "todayIn, dateIn or timeIn from @composable-os/client",
  },
  {
    name: "time zone named to the reader",
    plain: true,
    test: /\bTimes are in\b|(?:^|[^=])\{(?:zone|timeZone|timezone|tz)\}|[a-z0-9}] \(?UTC\b/,
    use: "nothing: times are the business's, and a screen never says a zone (formatClock, formatDayTime)",
  },
);

/** Comments blanked (kept as spaces, so line numbers hold): a comment may name what it refuses. */
function code(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
    .replace(
      /(^|[^:"'`\\])\/\/[^\n]*/g,
      (c, before) => before + " ".repeat(c.length - before.length),
    );
}

/** The local formatters in one file's text: `{ line, rule, use }`. */
export function localFormatters(source) {
  const found = [];
  code(source)
    .split("\n")
    .forEach((text, i) => {
      for (const rule of RULES) {
        if (rule.test.test(text))
          found.push({ line: i + 1, rule: rule.name, use: rule.use, plain: rule.plain === true });
      }
    });
  return found;
}

function walk(dir, out) {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry.startsWith(".")) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(entry) && !/\.(test|spec)\./.test(entry)) out.push(path);
  }
}

/** Every file the check reads, from the repository root. */
export function files(root) {
  const dirs = ROOTS.map((d) => join(root, d));
  const packs = join(root, "packs");
  if (existsSync(packs)) {
    for (const id of readdirSync(packs)) {
      for (const folder of PACK_FOLDERS) dirs.push(join(packs, id, folder));
    }
  }
  const out = [];
  for (const dir of dirs) if (existsSync(dir)) walk(dir, out);
  return out.map((p) => relative(root, p).split(sep).join("/")).sort();
}

export function check(root) {
  const allowed = new Set(ALLOW.map((a) => a.file));
  const problems = [];
  for (const file of files(root)) {
    if (allowed.has(file)) continue;
    for (const f of localFormatters(readFileSync(join(root, file), "utf8"))) {
      // A formatter is "a local …"; the clock and zone rules say themselves.
      problems.push(`${file}:${f.line}: ${f.plain ? "a" : "a local"} ${f.rule}; use ${f.use}`);
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const problems = check(root);
  if (problems.length) {
    console.error(
      `Money and times read one way (issue #577, U34.9): ${problems.length} problem(s).\n` +
        problems.map((p) => `  ${p}`).join("\n") +
        "\nUse the display helpers in @composable-os/client, or add the file to ALLOW in scripts/check-display.mjs with why.",
    );
    process.exit(1);
  }
  console.log(
    "Display check passed: money, clock times and dates use the shared helpers, in the business's time.",
  );
}
