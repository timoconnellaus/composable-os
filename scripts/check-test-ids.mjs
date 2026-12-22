#!/usr/bin/env node
// Element names replace test ids (ADR 1331 decision 5, stage 105): an element that means something
// carries `data-cos="kind:key"`, written from the metadata it draws, and the end-to-end specs find
// it by that name (`byName`, apps/app/e2e/names.ts). This check, run by `pnpm lint`, refuses a new
// `data-testid`: it counts them in every source file and fails where a file holds more than
// scripts/test-ids-baseline.json allows. The ones there before keep working until their specs are
// next touched; a file that holds fewer passes.
//
//   node scripts/check-test-ids.mjs           fails on a file with more data-testid than its baseline
//   node scripts/check-test-ids.mjs --write   writes the baseline from the files as they are (only
//                                             to lower it after moving test ids to names)
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const BASELINE = "scripts/test-ids-baseline.json";
const SOURCE = /\.(?:[cm]?[jt]sx?)$/;
const SKIP = new Set([
  "node_modules",
  "dist",
  "build",
  "coverage",
  "playwright-report",
  "test-results",
]);
/** This check and its test name the attribute to find it; they are not screens. */
const SELF = new Set(["scripts/check-test-ids.mjs", "scripts/check-test-ids.test.mjs"]);

/** How many times one file's text writes the attribute. */
export function countTestIds(source) {
  return source.match(/data-testid/g)?.length ?? 0;
}

function walk(dir, out) {
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry) || entry.startsWith(".")) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (SOURCE.test(entry)) out.push(path);
  }
}

/** Every source file under `root` that writes the attribute, with its count, by path. */
export function counts(root) {
  const paths = [];
  walk(root, paths);
  const out = {};
  for (const p of paths.sort()) {
    const file = relative(root, p).split(sep).join("/");
    if (SELF.has(file)) continue;
    const n = countTestIds(readFileSync(p, "utf8"));
    if (n > 0) out[file] = n;
  }
  return out;
}

/** The files holding more than the baseline allows: one line each. */
export function problems(found, baseline) {
  return Object.entries(found)
    .filter(([file, n]) => n > (baseline[file] ?? 0))
    .map(
      ([file, n]) =>
        `${file}: ${n} data-testid, ${baseline[file] ?? 0} allowed; name the element with data-cos ` +
        "from its metadata (packages/ui/src/lib/cos-name.ts) and find it with byName " +
        "(apps/app/e2e/names.ts), ADR 1331",
    );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const found = counts(root);
  if (process.argv.includes("--write")) {
    writeFileSync(join(root, BASELINE), `${JSON.stringify(found, null, 2)}\n`);
    const total = Object.values(found).reduce((a, b) => a + b, 0);
    console.log(`Wrote ${BASELINE}: ${total} data-testid in ${Object.keys(found).length} files.`);
  } else {
    const baseline = JSON.parse(readFileSync(join(root, BASELINE), "utf8"));
    const refused = problems(found, baseline);
    if (refused.length) {
      console.error(
        `New data-testid (ADR 1331: elements are named with data-cos): ${refused.length} file(s).\n` +
          refused.map((p) => `  ${p}`).join("\n"),
      );
      process.exit(1);
    }
    console.log("Test-id check passed: no new data-testid.");
  }
}
