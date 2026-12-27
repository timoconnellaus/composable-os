#!/usr/bin/env node
// Stage 70's migration rule (docs/stages/70-deploy-to-aws.md, The deploy): a client's migrations
// are additive unless marked breaking, because `cos fleet rollback` runs the release before on the
// newer schema. A migration that drops a table, a column, a type or a schema, renames anything,
// changes a column's type or tightens a constraint (NOT NULL on a column that exists, a constraint
// added to a table that exists, a column added NOT NULL with no default) carries the line
// `-- cos: breaking` (BREAKING_MARK, packages/db/src/postgres-files.ts). Such a release stops the
// fleet's processes before it migrates, and a rollback will not cross it.
//
//   node scripts/check-migrations.mjs     lists each unmarked change, exits 1 when there is one
//
// Read: packages/db/postgres/migrations/*.sql numbered after FIRST_CHECKED's predecessors, those
// written before the rule (1758 and 1761 drop unmarked, on a fleet nobody rolls back over). Not
// counted: dropping a trigger, function, index, view or policy (each is made again by the files
// that own them), a DROP NOT NULL or DROP DEFAULT (looser), and what a CREATE TABLE of the same
// migration makes.
//
// And what no migration does, whatever its number:
// - take a number another has: they are applied, and `CORE_SCHEMA_VERSION` counted, by number;
// - name an `x_*` table: an extension's tables are the schema reconciler's;
// - make or change `rec_person`, `rec_organisation`, `rec_activity` or `rec_task`: the reconciler
//   writes those from the `core_base_*` views, which are what a migration changes;
// - name a schema (`public.core_x`): one file serves every client's schema.
// `baseline.sql` and `seeds.sql` are never edited: databases that exist never run them again.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The breaking mark, as packages/db/src/postgres-files.ts writes it (a test holds them equal). */
export const BREAKING_MARK = "-- cos: breaking";
/** The first migration the rule reads: those before it were written before it. */
export const FIRST_CHECKED = 1791;

const RULES = [
  [/\bDROP\s+(TABLE|SCHEMA|TYPE|DOMAIN|SEQUENCE|MATERIALIZED\s+VIEW)\b/i, "drops a $1"],
  [/\bDROP\s+COLUMN\b/i, "drops a column"],
  [
    /\bALTER\s+TABLE\b[^;]*\bDROP\s+(?!CONSTRAINT|DEFAULT|NOT\s+NULL|COLUMN|TRIGGER|POLICY)("?\w+"?)/i,
    "drops a column",
  ],
  [/\bRENAME\b/i, "renames"],
  [/\bALTER\s+COLUMN\s+\S+\s+(SET\s+DATA\s+)?TYPE\b/i, "changes a column's type"],
  [/\bSET\s+NOT\s+NULL\b/i, "makes a column NOT NULL"],
  [
    /\bADD\s+CONSTRAINT\b|\bADD\s+(UNIQUE|CHECK|PRIMARY\s+KEY|FOREIGN\s+KEY)\b/i,
    "adds a constraint to a table that exists",
  ],
  [
    /\bADD\s+(COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?"?\w+"?\s+[^,;]*\bNOT\s+NULL\b/i,
    "adds a NOT NULL column with no default",
    /\bDEFAULT\b/i,
  ],
];

/** What the files a new database starts from hold; a change to either is a migration. */
export const FIXED = {
  "baseline.sql": "5dbb017e64bedc6f0a6201bca2750b3a9a8f3459035e9458f0a40560bd595991",
  "seeds.sql": "13d9b1e60f0bce91c0f987c4837b01233497be0db1c78bd807d47df69f5a6554",
};

/** Two that shipped with one number before the rule. */
const SHARED_NUMBER = new Set([1960]);

const NEVER = [
  [
    /\b(?:TABLE|INTO|UPDATE|FROM|JOIN|ON|VIEW|INDEX|TRUNCATE|ON\s+COLUMN|REFERENCES|TRIGGER|ONLY|EXISTS)\s+"?(?:rec_)?x_[a-z]\w*|\b(?:DROP\s+(?:TABLE|VIEW|INDEX)|TRUNCATE)\b[^;]*[\s,"](?:rec_)?x_[a-z]\w*/i,
    "names an extension's table: its schema is the reconciler's (ADR 0024), so change the pack",
  ],
  [
    /\bVIEW\s+(?:IF\s+(?:NOT\s+)?EXISTS\s+)?"?rec_(?:person|organisation|activity|task)\b/i,
    "changes a view the schema reconciler writes: change its core_base_* view",
  ],
  [
    /\b(?:public|registry)"?\."?\w|\b(?:TABLE|INTO|UPDATE|FROM|JOIN|VIEW|REFERENCES|ONLY|EXISTS)\s+"?c_\w+"?\."?\w/i,
    "names a schema: one file serves every client's schema, so name the table alone",
  ],
];

/** The migrations that share a number, of a folder's file names. */
export function sharedNumbers(names) {
  const first = new Map();
  const problems = [];
  for (const name of [...names].sort()) {
    const number = Number(/^(\d{4})_/.exec(name)?.[1]);
    if (!number || SHARED_NUMBER.has(number)) continue;
    if (first.has(number))
      problems.push(
        `${name}: has the number of ${first.get(number)}: take a free one before either is on main (two that are both on main go in SHARED_NUMBER)`,
      );
    else first.set(number, name);
  }
  return problems;
}

/** What one migration's text names that no migration may. */
export function forbiddenNames(text) {
  const found = [];
  for (const statement of statements(text)) {
    // A string is a value, but where it is SQL that will be run: `EXECUTE 'ALTER TABLE …'`.
    const runs = /\bEXECUTE\s+(?!FUNCTION|PROCEDURE)|\bformat\s*\(/i.test(statement);
    const code = runs ? statement.replace(/'/g, " ") : statement.replace(/'(?:[^']|'')*'/g, "''");
    for (const [pattern, what] of NEVER) if (pattern.test(code)) found.push({ what, statement });
  }
  return found;
}

/** The statements of a migration's text, comments taken out. */
function statements(text) {
  return text
    .split("\n")
    .map((line) => line.replace(/--.*$/, ""))
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .split(";")
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** Each unmarked change of one migration's text: what it does, and the statement. */
export function unmarkedChanges(text) {
  if (text.split("\n").some((line) => line.trim() === BREAKING_MARK)) return [];
  const found = [];
  const all = statements(text);
  // Tables this migration makes: changing them in the same migration changes nothing that ran.
  const made = new Set(
    all
      .map(
        (st) =>
          /^CREATE\s+(?:UNLOGGED\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"?([\w.]+)"?/i.exec(st)?.[1],
      )
      .filter(Boolean),
  );
  for (const statement of all) {
    const altered = /^ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?"?([\w.]+)"?/i.exec(
      statement,
    )?.[1];
    if (altered && made.has(altered)) continue;
    for (const [pattern, what, unless] of RULES) {
      const match = pattern.exec(statement);
      if (!match || unless?.test(statement)) continue;
      found.push({ what: what.replace("$1", (match[1] ?? "").toLowerCase()), statement });
      break;
    }
  }
  return found;
}

/** Every file of `dir` that a new database starts from and that has changed. */
export function editedStart(dir) {
  return Object.entries(FIXED)
    .filter(
      ([name, hash]) =>
        createHash("sha256")
          .update(readFileSync(join(dir, name)))
          .digest("hex") !== hash,
    )
    .map(
      ([name]) =>
        `${name}: is edited: a database that exists never runs it again, so write a migration`,
    );
}

/** Every unmarked change in the migrations `dir` holds from FIRST_CHECKED on, and what none may do. */
export function check(dir) {
  const problems = sharedNumbers(readdirSync(dir).filter((name) => name.endsWith(".sql")));
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith(".sql")) continue;
    for (const { what, statement } of forbiddenNames(readFileSync(join(dir, name), "utf8")))
      problems.push(`${name}: ${what}: ${statement.slice(0, 160)}`);
  }
  for (const name of readdirSync(dir).sort()) {
    const number = Number(/^(\d{4})_/.exec(name)?.[1]);
    if (!name.endsWith(".sql") || !(number >= FIRST_CHECKED)) continue;
    for (const { what, statement } of unmarkedChanges(readFileSync(join(dir, name), "utf8"))) {
      problems.push(`${name}: ${what}, not marked ${BREAKING_MARK}: ${statement.slice(0, 160)}`);
    }
  }
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = fileURLToPath(new URL("../packages/db/postgres/migrations", import.meta.url));
  const problems = [...check(dir), ...editedStart(join(dir, ".."))];
  for (const p of problems) console.error(p);
  if (problems.length) {
    console.error(
      `\n${problems.length} migration problem${problems.length === 1 ? "" : "s"}. A breaking change is made additive, or marked (docs/stages/70-deploy-to-aws.md, The deploy).`,
    );
    process.exit(1);
  }
}
