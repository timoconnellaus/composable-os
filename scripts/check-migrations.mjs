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

/** The statements of a migration's text, comments taken out. */
function statements(text) {
  return text
    .split("\n")
    .map((line) => line.replace(/--.*$/, ""))
    .join("\n")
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

/** Every unmarked change in the migrations `dir` holds from FIRST_CHECKED on. */
export function check(dir) {
  const problems = [];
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
  const problems = check(dir);
  for (const p of problems) console.error(p);
  if (problems.length) {
    console.error(
      `\n${problems.length} breaking change${problems.length === 1 ? "" : "s"} without the mark: make the migration additive, or mark it (docs/stages/70-deploy-to-aws.md, The deploy).`,
    );
    process.exit(1);
  }
}
