#!/usr/bin/env node
// Stage 67 step 5: the value codemod. Reads packages/db/postgres/types.tsv and moves core's reads of
// JSON and flag columns onto the overlap helpers (packages/db/postgres/README.md, "Core during the
// overlap"), which behave exactly as before on D1 and also take Postgres's values:
//
//   JSON.parse(row.x)       →  jsonColumn(row.x)    when some core table has a jsonb column x
//   row.flag === 1 / !== 1  →  flag(row.flag) / !flag(row.flag)   when every column flag is boolean
//   row.flag === 0 / !== 0  →  !flag(row.flag) / flag(row.flag)   and also NOT NULL everywhere
//
// `value` is left alone (core_settings.value can hold a bare string: `jsonColumnOf(db, …)`), and so
// is anything not a member expression ending in a column's name. Kept and re-run on each merge of
// main, as the fixtures codemod is; then `pnpm biome check --write` sorts the imports it adds.
//
//   node scripts/postgres-values-codemod.mjs [--dry-run] [<dir> ...]   (default packages/core/src, packages/core/test)
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const dirs = args.filter((a) => !a.startsWith("--"));
const targets = dirs.length ? dirs : ["packages/core/src", "packages/core/test"];

const types = new Map();
for (const line of readFileSync(join(ROOT, "packages/db/postgres/types.tsv"), "utf8").split("\n")) {
  if (!line || line.startsWith("#")) continue;
  const [, column, , pg] = line.split("\t");
  if (!types.has(column)) types.set(column, new Set());
  types.get(column).add(pg);
}
// Columns that may be null somewhere: any column line in baseline.sql without NOT NULL.
const nullable = new Set();
for (const line of readFileSync(join(ROOT, "packages/db/postgres/baseline.sql"), "utf8").split(
  "\n",
)) {
  const m =
    /^ {2}([a-z_][a-z0-9_]*) (?:boolean|bigint|text|jsonb|timestamptz|date|time|double precision|bytea)\b(.*)$/.exec(
      line,
    );
  if (m && !/NOT NULL|PRIMARY KEY/.test(m[2])) nullable.add(m[1]);
}
const isJson = (c) => c !== "value" && types.get(c)?.has("jsonb");
const isFlag = (c) => types.get(c)?.size === 1 && types.get(c).has("boolean");

const MEMBER = String.raw`[A-Za-z_$][\w$]*(?:\??\.[A-Za-z_$][\w$]*|\[[^\]\n]+\])*\??\.([a-z][a-z0-9_]*)`;
const PARSE = new RegExp(
  String.raw`JSON\.parse\(\s*(${MEMBER}(?:\s+as\s+string)?(?:\s*\?\?\s*(?:"[^"\n]*"|'[^'\n]*'))?)\s*\)`,
  "g",
);
const COMPARE = new RegExp(String.raw`(?<![\w$.!])(${MEMBER})\s*(===|!==)\s*([01])(?![\w.])`, "g");

function files(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== "node_modules" && name !== "postgres") out.push(...files(path));
    } else if (/\.tsx?$/.test(name) && !name.endsWith(".d.ts")) out.push(path);
  }
  return out;
}

function addImports(text, names) {
  const imported = [...text.matchAll(/import (?:type )?\{([^}]*)\} from "@composable-os\/db";/g)]
    .flatMap((m) => m[1].split(","))
    .map((p) => p.trim().replace(/^type /, ""));
  const needed = names.filter((n) => !imported.includes(n));
  if (!needed.length) return text;
  const existing = /import (type )?\{([^}]*)\} from "@composable-os\/db";/.exec(text);
  if (existing) {
    const parts = existing[2]
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    const typed = existing[1] ? parts.map((p) => (p.startsWith("type ") ? p : `type ${p}`)) : parts;
    const merged = `import { ${[...typed, ...needed].join(", ")} } from "@composable-os/db";`;
    return text.replace(existing[0], merged);
  }
  const imports = [...text.matchAll(/^import [^;]*?from "[^"]+";$/gms)];
  const last = imports.at(-1);
  const line = `import { ${needed.join(", ")} } from "@composable-os/db";\n`;
  if (!last) return line + text;
  const at = (last.index ?? 0) + last[0].length + 1;
  return text.slice(0, at) + line + text.slice(at);
}

let changedFiles = 0;
let parses = 0;
let flags = 0;
for (const target of targets) {
  for (const path of files(join(ROOT, target))) {
    const before = readFileSync(path, "utf8");
    let text = before.replace(PARSE, (all, expr, column) => {
      if (!isJson(column)) return all;
      parses += 1;
      return `jsonColumn(${expr})`;
    });
    text = text.replace(COMPARE, (all, expr, column, op, digit) => {
      if (!isFlag(column)) return all;
      // `x === 0` is false for a missing value and `!flag(x)` true: only for a column NOT NULL in
      // every table, read off a row that is there (no `?.`). An extension's field (`row.active`
      // of an x_ table) can still be missing: review each `=== 0` the run changes.
      if (digit === "0" && (nullable.has(column) || expr.includes("?."))) return all;
      flags += 1;
      const truthy = (op === "===") === (digit === "1");
      return `${truthy ? "" : "!"}flag(${expr})`;
    });
    if (text === before) continue;
    const names = [];
    if (/\bjsonColumn\(/.test(text)) names.push("jsonColumn");
    if (/\bflag\(/.test(text)) names.push("flag");
    text = addImports(text, names);
    changedFiles += 1;
    if (!dryRun) writeFileSync(path, text);
  }
}
console.log(
  `${dryRun ? "would change" : "changed"} ${changedFiles} files: ${parses} JSON.parse, ${flags} flag comparisons`,
);
