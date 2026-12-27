#!/usr/bin/env node
// Stage 67's lint check (docs/stages/67-postgres.md): the SQLite-only forms in core's source and
// the apps, counted by area and file. Since the switch (step 14) none is left and `pnpm lint` runs
// it with `--fail`, so a form fails the lint.
//
//   node scripts/check-postgres-forms.mjs            the counts by form and by area
//   node scripts/check-postgres-forms.mjs --files    and every file, with its forms and lines
//   node scripts/check-postgres-forms.mjs --json     everything, as JSON
//   node scripts/check-postgres-forms.mjs --fail     exits 1 when any form is left (step 14)
//
// What it reads: packages/core/src and every app's src (apps/*/src), but tests and declarations.
// Each file is parsed with TypeScript. SQL forms are looked for in string and template literals only
// (so a comment or a word in code is not one); two forms are looked for in the code:
// - `JSON.parse(x.col)` where `col` is a `jsonb` column (packages/db/postgres/types.tsv): read it
//   with `jsonColumn` (packages/db/postgres/README.md, "How core reads and writes a column");
// - `x.col === 1` (or `0`, `!==`, `==`, `!=`) where `col` is a `boolean` column in every table
//   that has it: read it with `flag`.
// and in SQL, `col = 0` or `col = 1` (`<>`, `!=`) on such a column.
//
// Apart from those, it reports the forms that run on both databases but answer differently, with
// nothing thrown (the stage 67 sweep, docs/stages/67-postgres.md): `SILENT_FORMS`, read in packs/
// too. Each is a place to look at, not always a fault, so they are listed and counted on their own
// and never fail the run, `--fail` included.
//
// A form inside a fork is SQLite's half (none is left since the switch), and is counted apart
// ("kept in forks"), not as left: an arm of `dialectSql(…)` or `dialectValue(…)`, the other branch
// of `if (onPostgres(db))` (its `else`, or the statements after it when its branch returns), and
// the second arm of `onPostgres(db) ? … : …`.
//
// The areas are step 5's work list's (docs/stages/67-step-5-worklist.md, Areas); a file of
// packages/core/src no area names is `unassigned`, and an app's files are its own (`apps/<name>`).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/** The SQL forms, by name, as looked for in a string or template literal. */
export const SQL_FORMS = [
  ["json_extract", /\bjson_extract\s*\(/gi],
  ["json_each", /\bjson_each\s*\(/gi],
  ["INSERT OR", /\bINSERT\s+OR\s+(?:REPLACE|IGNORE|ABORT|FAIL|ROLLBACK)\b/gi],
  ["strftime", /\bstrftime\s*\(/gi],
  ["instr", /\binstr\s*\(/gi],
  ["ifnull", /\bifnull\s*\(/gi],
  ["group_concat", /\bgroup_concat\s*\(/gi],
  ["printf", /\bprintf\s*\(/gi],
  ["sqlite_master", /\bsqlite_(?:master|schema)\b/gi],
  ["PRAGMA", /\bPRAGMA\s+\w|\bpragma_\w+\s*\(/gi],
  ["GLOB", /\bGLOB\b/g],
  ["COLLATE NOCASE", /\bCOLLATE\s+NOCASE\b/gi],
  ["julianday", /\bjulianday\s*\(/gi],
  ["unixepoch", /\bunixepoch\s*\(/gi],
  ["randomblob", /\brandomblob\s*\(/gi],
  ["json_valid", /\bjson_valid\s*\(/gi],
  ["json_group_array", /\bjson_group_(?:array|object)\s*\(/gi],
];

/**
 * The comment that keeps a form out of the count, on its line or the line before, with the reason:
 * `// postgres-forms: <why>`. For what is not the database's: a Durable Object's own SQLite
 * storage (`ctx.storage.sql`), or a `JSON.parse` of a value that is not a `jsonb` column's.
 */
export const KEPT_MARK = /\/\/ postgres-forms: \S/;

/** Every form's name, in the order the report gives them. */
export const FORMS = [
  ...SQL_FORMS.map(([name]) => name),
  "flag = 0/1 in SQL",
  "flag === 0/1 in code",
  "JSON.parse of a jsonb column",
];

/**
 * Forms that run on both databases and answer differently there, silently (the stage 67 sweep):
 * - an unquoted camelCase alias (`AS fooBar`): Postgres folds it to `foobar`, so code reading
 *   `row.fooBar` gets undefined (quote it: `AS "fooBar"`);
 * - `LIKE` with no `lower(` in the same literal: SQLite's LIKE ignores ASCII case, Postgres's does
 *   not (lower both sides, or say it is an exact match);
 * - `JSON.stringify(a) === JSON.stringify(b)`: `jsonb` gives an object's keys back in its own
 *   order, so a value read from Postgres compares unequal to the same value written (`sortedJson`,
 *   packages/core/src/ai/sorted-json.ts, where a side can come from a `jsonb` column).
 */
export const SILENT_FORMS = [
  "unquoted camelCase alias",
  "LIKE without lower()",
  "JSON.stringify equality",
];

const CAMEL_ALIAS = /\bAS\s+[a-z][a-z0-9_]*[A-Z][A-Za-z0-9_]*\b/g;

/** The silent forms in one file's text: `{ form, line }` for each. */
export function silentFormsIn(text, fileName = "file.ts") {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
  const found = [];
  const record = (form, at) =>
    found.push({ form, line: source.getLineAndCharacterOfPosition(at).line + 1 });
  const isStringify = (node) => {
    let n = node;
    while (ts.isParenthesizedExpression(n)) n = n.expression;
    return (
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      ts.isIdentifier(n.expression.expression) &&
      n.expression.expression.text === "JSON" &&
      n.expression.name.text === "stringify"
    );
  };
  const visit = (node) => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      const raw = node.text;
      const start = node.getStart(source) + 1;
      if (/\b(SELECT|FROM)\b/i.test(raw) || /\bAS\s/.test(raw)) {
        for (const match of raw.matchAll(CAMEL_ALIAS)) {
          record("unquoted camelCase alias", start + match.index);
        }
      }
      if (/\bLIKE\b/.test(raw) && !/\blower\(|\bILIKE\b/i.test(raw)) {
        record("LIKE without lower()", start + raw.search(/\bLIKE\b/));
      }
    } else if (
      ts.isBinaryExpression(node) &&
      EQUALITY.has(node.operatorToken.kind) &&
      isStringify(node.left) &&
      isStringify(node.right)
    ) {
      record("JSON.stringify equality", node.getStart(source));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** The columns types.tsv makes boolean in every table that has them, and those jsonb in any. */
export function columnKinds(tsv) {
  const kinds = new Map();
  for (const line of tsv.split("\n")) {
    if (!line || line.startsWith("#") || line.startsWith("table\t")) continue;
    const [, column, , type] = line.split("\t");
    if (!column || !type) continue;
    const seen = kinds.get(column) ?? new Set();
    seen.add(type);
    kinds.set(column, seen);
  }
  const booleans = new Set();
  const jsonb = new Set();
  for (const [column, types] of kinds) {
    if (types.size === 1 && types.has("boolean")) booleans.add(column);
    if (types.has("jsonb")) jsonb.add(column);
  }
  return { booleans, jsonb };
}

/** `col = 0`, `t.col <> 1` and the like on a boolean column, in SQL. */
function flagInSql(booleans) {
  if (booleans.size === 0) return null;
  const names = [...booleans].sort((a, b) => b.length - a.length).join("|");
  return new RegExp(
    `(?<![\\w.])(?:\\w+\\.)?"?(?:${names})"?\\s*(?:==|=|<>|!=)\\s*[01](?![\\w.])`,
    "gi",
  );
}

const DIALECT_CALLS = new Set(["dialectSql", "dialectValue"]);

function callName(node) {
  const callee = node.expression;
  if (ts.isIdentifier(callee)) return callee.text;
  if (ts.isPropertyAccessExpression(callee)) return callee.name.text;
  return "";
}

/** Whether `node` is `onPostgres(…)` (in parentheses), or `!onPostgres(…)` (`negated`). */
function onPostgresTest(node) {
  let n = node;
  while (ts.isParenthesizedExpression(n)) n = n.expression;
  if (ts.isPrefixUnaryExpression(n) && n.operator === ts.SyntaxKind.ExclamationToken) {
    const inner = onPostgresTest(n.operand);
    return inner ? { negated: !inner.negated } : null;
  }
  if (ts.isCallExpression(n) && callName(n) === "onPostgres") return { negated: false };
  return null;
}

function returns(statement) {
  if (ts.isReturnStatement(statement) || ts.isThrowStatement(statement)) return true;
  if (ts.isBlock(statement)) {
    const last = statement.statements.at(-1);
    return last ? returns(last) : false;
  }
  return false;
}

/** The ranges of a file that are SQLite's half of a fork, as [start, end) offsets. */
function forkRanges(source) {
  const ranges = [];
  const add = (node) => ranges.push([node.getStart(source), node.getEnd()]);
  const visit = (node) => {
    if (ts.isCallExpression(node) && DIALECT_CALLS.has(callName(node))) {
      add(node);
      return;
    }
    if (ts.isIfStatement(node)) {
      const test = onPostgresTest(node.expression);
      if (test) {
        if (test.negated) add(node.thenStatement);
        else if (node.elseStatement) add(node.elseStatement);
      }
    }
    if (ts.isConditionalExpression(node)) {
      const test = onPostgresTest(node.condition);
      if (test) add(test.negated ? node.whenTrue : node.whenFalse);
    }
    if (ts.isBlock(node) || ts.isSourceFile(node)) {
      const list = node.statements;
      for (let i = 0; i < list.length; i += 1) {
        const statement = list[i];
        if (
          ts.isIfStatement(statement) &&
          !statement.elseStatement &&
          onPostgresTest(statement.expression)?.negated === false &&
          returns(statement.thenStatement) &&
          i + 1 < list.length
        ) {
          ranges.push([list[i + 1].getStart(source), list[list.length - 1].getEnd()]);
          break;
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return ranges;
}

/** The property a value is read from: `x.col`, `x?.col`, `x["col"]`, through casts and `String()`. */
function propertyName(node) {
  let n = node;
  for (;;) {
    if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n)) {
      n = n.expression;
    } else if (ts.isCallExpression(n) && callName(n) === "String" && n.arguments.length === 1) {
      n = n.arguments[0];
    } else break;
  }
  if (ts.isPropertyAccessExpression(n)) return n.name.text;
  if (ts.isElementAccessExpression(n) && ts.isStringLiteral(n.argumentExpression)) {
    return n.argumentExpression.text;
  }
  return null;
}

const EQUALITY = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
]);

function zeroOrOne(node) {
  return ts.isNumericLiteral(node) && (node.text === "0" || node.text === "1");
}

/**
 * The forms in one file's text: `{ form, line, forked }` for each. `kinds` is `columnKinds`'s
 * answer.
 */
export function formsIn(text, kinds, fileName = "file.ts") {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
  const forks = forkRanges(source);
  const flagSql = flagInSql(kinds.booleans);
  const found = [];
  const lines = text.split("\n");
  const record = (form, at) => {
    const forked = forks.some(([start, end]) => at >= start && at < end);
    const line = source.getLineAndCharacterOfPosition(at).line + 1;
    // A form a comment on its line or the line before says is not the database's (KEPT_MARK).
    if (KEPT_MARK.test(lines[line - 1] ?? "") || KEPT_MARK.test(lines[line - 2] ?? "")) return;
    found.push({ form, line, forked });
  };
  const literal = (node) => {
    const raw = node.text;
    const start = node.getStart(source);
    for (const [form, pattern] of SQL_FORMS) {
      // Postgres has `json_each` too (over a `json` object): one in SQL that reads with `->` or
      // `->>` is Postgres's.
      if (form === "json_each" && /->/.test(raw)) continue;
      for (const match of raw.matchAll(pattern)) record(form, start + 1 + match.index);
    }
    if (flagSql) {
      for (const match of raw.matchAll(flagSql))
        record("flag = 0/1 in SQL", start + 1 + match.index);
    }
  };
  const visit = (node) => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      literal(node);
    } else if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === "JSON" &&
      node.expression.name.text === "parse" &&
      node.arguments.length > 0
    ) {
      const name = propertyName(node.arguments[0]);
      if (name && kinds.jsonb.has(name))
        record("JSON.parse of a jsonb column", node.getStart(source));
    } else if (ts.isBinaryExpression(node) && EQUALITY.has(node.operatorToken.kind)) {
      const [value, other] = zeroOrOne(node.right)
        ? [node.left, node.right]
        : zeroOrOne(node.left)
          ? [node.right, node.left]
          : [null, null];
      const name = value && other ? propertyName(value) : null;
      if (name && kinds.booleans.has(name)) record("flag === 0/1 in code", node.getStart(source));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** What each area of step 5 owns in packages/core/src (the work list's Areas). */
export const AREAS = {
  foundation: {
    files: [
      "pipeline.ts",
      "pipeline/audit.ts",
      "pipeline/batch.ts",
      "pipeline/context.ts",
      "pipeline/dry-run.ts",
      "pipeline/outside.ts",
      "errors.ts",
      "operation.ts",
      "invoke.ts",
      "index.ts",
      "registry.ts",
      "settings.ts",
      "pack-roles.ts",
      "records/common.ts",
      "client-scope.ts",
      "log.ts",
      "ids.ts",
      "operations/index.ts",
    ],
  },
  records: {
    dirs: ["duplicates", "fields", "people-codes", "records", "views"],
    files: ["csv.ts", "diff.ts", "filter.ts", "list.ts", "purge.ts", "relative.ts", "updates.ts"],
    operations: [
      "activity",
      "affiliation",
      "audit",
      "code",
      "count",
      "duplicate",
      "erase-request",
      "erasure",
      "export",
      "field-options",
      "file",
      "import",
      "import-records",
      "note",
      "note-kind",
      "organisation",
      "party",
      "person",
      "person-basics",
      "person-code",
      "person-link",
      "person-with-record",
      "record",
      "record-import",
      "record-versions",
      "restricted",
      "search",
      "state-resolve",
      "suggestions",
      "summary",
      "task",
      "trash",
      "update",
      "view",
    ],
  },
  staffing: {
    dirs: ["occupancy", "practitioners", "staffing", "time"],
    files: ["carried-clock.ts", "principals.ts"],
    operations: [
      "carer",
      "practitioner",
      "staffing",
      "staffing-feed",
      "staffing-free",
      "staffing-hours",
      "staffing-leave",
      "staffing-pay",
      "staffing-screens",
      "staffing-time",
      "staffing-time-approve",
    ],
  },
  commerce: {
    dirs: ["discounts", "orders", "stock", "subscriptions"],
    files: ["currencies.ts", "entitlements.ts"],
    operations: ["discount", "order", "plan", "stock", "subscription", "subscription-offer"],
  },
  finance: {
    dirs: ["accounting", "finance", "invoices"],
    operations: ["accounting", "finance", "invoice", "invoice-orders", "quote"],
  },
  outside: {
    dirs: ["contact", "customers", "intake", "outside", "visibility"],
    files: ["audiences.ts", "client.ts", "invites.ts", "public-limits.ts", "users.ts"],
    operations: [
      "access",
      "access-mine",
      "connected-app",
      "contact",
      "customer",
      "customer-settings",
      "device",
      "device-session",
      "intake",
      "invite",
      "me",
      "me-attention",
      "me-calendar-feed",
      "me-phone",
      "me-portal",
      "my",
      "my-write",
      "outside",
      "public-read",
      "user",
      "user-email",
    ],
  },
  bookings: {
    dirs: [
      "agreements",
      "allowance",
      "capacity",
      "checklists",
      "locations",
      "occupies",
      "recurring",
    ],
    files: ["places.ts"],
    operations: [
      "ack",
      "agreement",
      "agreement-acceptance",
      "agreement-copy",
      "agreement-desk",
      "agreement-record",
      "agreement-retention",
      "allowance",
      "capacity",
      "checklist",
      "checklist-days",
      "location",
      "places",
      "recurring",
      "rooms",
      "timed-moves",
      "waitlist",
    ],
  },
  ai: {
    dirs: ["adjudicator", "ai", "assistant", "judge"],
    files: ["guesses.ts", "models.ts"],
    operations: [
      "a2ui",
      "adjudicator",
      "agent",
      "ai",
      "ai-cache",
      "assistant",
      "enrichment",
      "judge",
      "memory",
      "voice",
    ],
  },
  messaging: {
    dirs: [
      "automations",
      "devices",
      "feeds",
      "inbox",
      "integrations",
      "journeys",
      "live",
      "notifications",
      "routine-mail",
      "sync",
    ],
    files: ["digest.ts"],
    operations: [
      "automation",
      "automation-binding",
      "inbox",
      "inbox-settings",
      "integration",
      "journey",
      "notification",
      "notification-delivery",
      "routine",
      "routine-mail",
      "saved-reply",
    ],
  },
  extensions: {
    dirs: ["build", "content", "dashboards", "extensions", "http", "screen-versions"],
    files: [
      "pack-role-looks-after.ts",
      "pack-role-mine.ts",
      "pack-role-today.ts",
      "pack-role-writes.ts",
      "product.ts",
    ],
    operations: [
      "build",
      "build-extension",
      "build-preview",
      "build-usage",
      "content",
      "dashboard",
      "extension",
      "extension-authoring",
      "extension-ui",
      "media",
      "media-video",
      "query",
      "screen-versions",
      "screens",
    ],
  },
  platform: {
    dirs: ["approvals", "assignment", "today"],
    files: ["gate.ts", "rate-limit.ts", "retention.ts", "support.ts"],
    operations: [
      "approval",
      "assignment",
      "demo",
      "policy",
      "retention",
      "settings",
      "setup",
      "support",
      "today",
    ],
  },
};

const CORE_SRC = "packages/core/src/";

/** The area a file (relative to the repository's root) is in. */
export function areaOf(file) {
  if (file.startsWith("apps/")) return file.split("/").slice(0, 2).join("/");
  if (!file.startsWith(CORE_SRC)) return "unassigned";
  const path = file.slice(CORE_SRC.length);
  if (AREAS.foundation.files.includes(path)) return "foundation";
  for (const [name, area] of Object.entries(AREAS)) {
    if (name === "foundation") continue;
    if (area.files?.includes(path)) return name;
    if (area.operations?.some((op) => path === `operations/${op}.ts`)) return name;
    if (area.dirs?.some((dir) => path.startsWith(`${dir}/`))) return name;
  }
  return "unassigned";
}

const SKIP_DIR = new Set([
  "node_modules",
  "test",
  "tests",
  "e2e",
  "__tests__",
  "dist",
  "generated",
]);

function sourceFiles(root, dir, out = []) {
  const full = join(root, dir);
  if (!existsSync(full)) return out;
  for (const name of readdirSync(full).sort()) {
    const path = join(full, name);
    if (statSync(path).isDirectory()) {
      if (!SKIP_DIR.has(name) && !name.startsWith(".")) sourceFiles(root, join(dir, name), out);
    } else if (
      /\.(ts|tsx|mts)$/.test(name) &&
      !/\.(test|spec)\.tsx?$/.test(name) &&
      !name.endsWith(".d.ts")
    ) {
      out.push(relative(root, path));
    }
  }
  return out;
}

/** The files the check reads: core's source and every app's. */
export function scannedFiles(root) {
  const apps = existsSync(join(root, "apps"))
    ? readdirSync(join(root, "apps"))
        .sort()
        .map((app) => `apps/${app}/src`)
    : [];
  return ["packages/core/src", ...apps].flatMap((dir) => sourceFiles(root, dir));
}

/** The files the silent forms are looked for in: core's source, every app's and the packs'. */
export function silentScannedFiles(root) {
  return [...scannedFiles(root), ...sourceFiles(root, "packs")];
}

/** Every file's silent forms and their counts by form (reporting only, never `--fail`). */
export function silentReport(root) {
  const files = [];
  const byForm = Object.fromEntries(SILENT_FORMS.map((form) => [form, 0]));
  for (const file of silentScannedFiles(root)) {
    const found = silentFormsIn(readFileSync(join(root, file), "utf8"), file);
    if (!found.length) continue;
    files.push({ file, found });
    for (const f of found) byForm[f.form] += 1;
  }
  return { files, byForm, count: files.reduce((n, f) => n + f.found.length, 0) };
}

/** Every file's forms, the counts by form and by area, and the forks apart. */
export function report(root) {
  const kinds = columnKinds(readFileSync(join(root, "packages/db/postgres/types.tsv"), "utf8"));
  const files = [];
  for (const file of scannedFiles(root)) {
    const found = formsIn(readFileSync(join(root, file), "utf8"), kinds, file);
    if (found.length) files.push({ file, area: areaOf(file), found });
  }
  const byForm = Object.fromEntries(FORMS.map((form) => [form, 0]));
  const byArea = {};
  let left = 0;
  let forked = 0;
  for (const { area, found } of files) {
    const mine = found.filter((f) => !f.forked);
    forked += found.length - mine.length;
    left += mine.length;
    byArea[area] ??= { forms: 0, files: 0, forked: 0 };
    const entry = byArea[area];
    entry.forms += mine.length;
    entry.forked += found.length - mine.length;
    if (mine.length) entry.files += 1;
    for (const f of mine) byForm[f.form] += 1;
  }
  return { left, forked, files, byForm, byArea };
}

function print(result, { files: everyFile }) {
  const fileCount = result.files.filter((f) => f.found.some((x) => !x.forked)).length;
  console.log(
    `check-postgres-forms: ${result.left} SQLite-only forms left in ${fileCount} files (${result.forked} kept in forks)`,
  );
  const forms = Object.entries(result.byForm).filter(([, n]) => n > 0);
  console.log(`  by form: ${forms.map(([form, n]) => `${form} ${n}`).join(", ")}`);
  const areas = Object.entries(result.byArea).sort((a, b) => b[1].forms - a[1].forms);
  console.log(
    `  by area: ${areas.map(([area, a]) => `${area} ${a.forms} in ${a.files} files`).join(", ")}`,
  );
  if (result.silent) printSilent(result.silent, everyFile);
  if (!everyFile) return;
  const sorted = [...result.files].sort(
    (a, b) => a.area.localeCompare(b.area) || a.file.localeCompare(b.file),
  );
  for (const { file, area, found } of sorted) {
    const mine = found.filter((f) => !f.forked);
    if (!mine.length) continue;
    const counts = {};
    for (const f of mine) {
      counts[f.form] ??= [];
      counts[f.form].push(f.line);
    }
    const parts = Object.entries(counts).map(([form, lines]) => `${form} (${lines.join(", ")})`);
    console.log(`  ${area}  ${file}: ${mine.length}: ${parts.join("; ")}`);
  }
}

function printSilent(silent, everyFile) {
  const forms = Object.entries(silent.byForm).filter(([, n]) => n > 0);
  console.log(
    `  silent differences to look at (reporting only, never --fail): ${silent.count} in ${silent.files.length} files: ${forms.map(([form, n]) => `${form} ${n}`).join(", ")}`,
  );
  if (!everyFile) return;
  for (const { file, found } of silent.files) {
    const counts = {};
    for (const f of found) {
      counts[f.form] ??= [];
      counts[f.form].push(f.line);
    }
    const parts = Object.entries(counts).map(([form, lines]) => `${form} (${lines.join(", ")})`);
    console.log(`  silent  ${file}: ${parts.join("; ")}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = new Set(process.argv.slice(2));
  const root = fileURLToPath(new URL("..", import.meta.url));
  const result = { ...report(root), silent: silentReport(root) };
  if (args.has("--json")) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  else print(result, { files: args.has("--files") });
  if (args.has("--fail") && result.left > 0) process.exit(1);
}
