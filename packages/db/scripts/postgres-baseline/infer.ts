// Works a Postgres type out for every column of every core table (stage 67 step 3, the spec's type
// mapping, decision 9). SQLite says INTEGER for a count and a flag alike and TEXT for a name, an
// instant, a date and JSON, so each column's type is read from what else is known about it:
//
//   its checks       IN (0, 1) is a flag; json_valid is JSON; a GLOB of a date or a time shape
//   its declaration  INTEGER PRIMARY KEY is a row id; REAL is a float; BLOB is bytes
//   the Kysely type  BoolColumn, JsonText, Timestamp and DateColumn, number, a union of words
//   its name         …_at is an instant, …_date a date, …_time a time of day, …_json JSON
//
// Every source that says something must agree. A column whose sources disagree, or that nothing
// places, is not guessed: it fails the run until a person writes a judgment for it in the map.
import type { KyselyColumn } from "./kysely.ts";
import { type ColumnDef, render, type Token } from "./sql.ts";

export const PG_TYPES = [
  "boolean",
  "bigint",
  "bigint identity",
  "double precision",
  "text",
  "jsonb",
  // JSON kept as written (key order, spacing): only by judgment, where the order is read.
  "json",
  "timestamptz",
  "date",
  "time",
  "bytea",
] as const;
export type PgType = (typeof PG_TYPES)[number];

export interface Evidence {
  source: "check" | "declared" | "kysely" | "comment" | "default" | "name";
  type: PgType;
  why: string;
}

export interface Placement {
  type: PgType;
  /** The rule that placed it (one word, counted in the report). */
  rule: string;
  evidence: Evidence[];
  /** Weaker sources that said something else, for the review. */
  note?: string;
}

export interface Unplaced {
  /** Why the generator would not choose. */
  problem: string;
  evidence: Evidence[];
}

const DATE_GLOB = "'[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'";
const TIME_GLOB = "'[0-2][0-9]:[0-5][0-9]'";

function checkEvidence(column: string, checks: Token[][]): Evidence[] {
  const out: Evidence[] = [];
  for (const check of checks) {
    const text = render(check);
    const c = column.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[ (])${c} IN \\(0, 1\\)`).test(text))
      out.push({ source: "check", type: "boolean", why: "IN (0, 1)" });
    if (new RegExp(`json_valid\\(${c}\\)`).test(text))
      out.push({ source: "check", type: "jsonb", why: "json_valid" });
    if (new RegExp(`(^|[ (])${c} GLOB ${DATE_GLOB.replace(/[[\]]/g, "\\$&")}`).test(text))
      out.push({ source: "check", type: "date", why: "GLOB of a date" });
    if (new RegExp(`(^|[ (])${c} GLOB ${TIME_GLOB.replace(/[[\]]/g, "\\$&")}`).test(text))
      out.push({ source: "check", type: "time", why: "GLOB of a time" });
  }
  return out;
}

function declaredEvidence(column: ColumnDef): Evidence[] {
  const declared = column.declared.toUpperCase();
  if (column.rowid)
    return [
      {
        source: "declared",
        type: "bigint identity",
        why: column.autoincrement
          ? "INTEGER PRIMARY KEY AUTOINCREMENT"
          : "INTEGER PRIMARY KEY (the rowid)",
      },
    ];
  if (declared === "REAL") return [{ source: "declared", type: "double precision", why: "REAL" }];
  if (declared === "BLOB") return [{ source: "declared", type: "bytea", why: "BLOB" }];
  return [];
}

/** Aliases in src/schema.ts that say what a column holds. */
const KYSELY_KINDS: [RegExp, PgType, string][] = [
  [/^(BoolColumn|boolean|0 \| 1)( \| null)?$/, "boolean", "a flag"],
  [/^JsonText( \| null)?$/, "jsonb", "JsonText"],
  [/^(Timestamp|DateColumn)( \| null)?$/, "timestamptz", "an instant"],
];

function kyselyEvidence(declared: string, kysely: KyselyColumn | undefined): Evidence[] {
  if (!kysely) return [];
  const select = kysely.select;
  for (const [pattern, type, why] of KYSELY_KINDS) {
    if (pattern.test(select)) return [{ source: "kysely", type, why: `${why} (${select})` }];
  }
  if (/^number( \| null)?$/.test(select)) {
    return [
      { source: "kysely", type: declared === "REAL" ? "double precision" : "bigint", why: select },
    ];
  }
  // A union of string literals, or a named union of them, is text (an enumeration).
  if (/^(\| )?"[^"]*"( \| ("[^"]*"|null))*$/.test(select) || /^[A-Z]\w*( \| null)?$/.test(select)) {
    return [{ source: "kysely", type: "text", why: `words (${select})` }];
  }
  return [];
}

/** Names that say what a column holds. */
const NAMES: [RegExp, PgType, string][] = [
  [/(^|_)at$/, "timestamptz", "…_at"],
  [/(^|_)since$/, "timestamptz", "…_since"],
  [/(^|_)date$/, "date", "…_date"],
  // A participle before _on (issued_on, due_on): depends_on and parts_on are not dates.
  [/(ed|due)_on$/, "date", "…ed_on"],
  [/(^|_)day$/, "date", "…_day"],
  [/(^|_)time$/, "time", "…_time"],
  [/_json$/, "jsonb", "…_json"],
];

/**
 * Names that suggest a time or a document without saying which: a TEXT column with one of these
 * and nothing else to go on is not placed as text by default; a person decides.
 */
const UNSURE_NAMES =
  /(^|_)(until|from|start|end|starts|ends|when|due|expires|period|week|payload|spec|input|output|result|data|details|meta|metadata|params|args|config|options|snapshot|conditions|steps|samples|content|manifest|answers|lines|items|fields|written|checks|draft|ids|list|state_json|value|values)$/;

function nameEvidence(name: string, declared: string): Evidence[] {
  const found = NAMES.find(([pattern]) => pattern.test(name));
  if (!found) return [];
  const [, type, why] = found;
  // An INTEGER named for a time is a time held as a number, which only the …_at names suggest.
  if ((declared === "INTEGER" || declared === "REAL") && type !== "timestamptz") return [];
  return [{ source: "name", type, why }];
}

/** What a column's comment in the migrations says it holds, if it says so plainly. */
function commentEvidence(comment: string, declared: string): Evidence[] {
  if (!comment) return [];
  const out: Evidence[] = [];
  if (declared === "INTEGER") {
    if (/unix (seconds|time|milliseconds)|epoch/i.test(comment))
      out.push({ source: "comment", type: "bigint", why: "unix time" });
    return out;
  }
  if (/\bJSON\b/.test(comment)) out.push({ source: "comment", type: "jsonb", why: "JSON" });
  if (
    /ISO[- ]?8601 (instant|timestamp)|ISO (instant|timestamp|datetime)|an instant|instants/i.test(
      comment,
    )
  )
    out.push({ source: "comment", type: "timestamptz", why: "an instant" });
  if (/YYYY-MM-DD(?![T ]?HH)/.test(comment) && !/instant/i.test(comment))
    out.push({ source: "comment", type: "date", why: "YYYY-MM-DD" });
  if (/(^|[^:])\bHH:MM\b/.test(comment) && !/YYYY/.test(comment))
    out.push({ source: "comment", type: "time", why: "HH:MM" });
  return out;
}

function defaultEvidence(column: ColumnDef): Evidence[] {
  const value = column.default?.[0];
  if (column.default?.length === 1 && value?.kind === "string" && /^[[{]/.test(value.value)) {
    return [{ source: "default", type: "jsonb", why: `DEFAULT ${value.text}` }];
  }
  return [];
}

/** Which rule a placement is counted under: the strongest source that said it. */
const RULE_ORDER: Evidence["source"][] = [
  "declared",
  "check",
  "kysely",
  "comment",
  "default",
  "name",
];
const STRONG = new Set<Evidence["source"]>(["declared", "check", "kysely"]);

/** A column's Postgres type from what is known about it, or why it cannot be placed. */
export function inferColumn(
  column: ColumnDef,
  kysely: KyselyColumn | undefined,
): Placement | Unplaced {
  const declared = column.declared.toUpperCase();
  const evidence = [
    ...declaredEvidence(column),
    ...checkEvidence(column.name, column.checks),
    ...kyselyEvidence(declared, kysely),
    ...commentEvidence([column.comment, kysely?.doc ?? ""].join(" "), declared),
    ...defaultEvidence(column),
    ...nameEvidence(column.name, declared),
  ];
  // A row id is a number whatever else is said of it.
  const rowid = evidence.find((e) => e.type === "bigint identity");
  if (rowid) return { type: rowid.type, rule: "declared-rowid", evidence };
  // The strong sources (the declaration, a check, the Kysely type) must agree. Kysely's "number"
  // for a flag with an IN (0, 1) check is how SQLite's flags are typed today, not a second kind.
  const flagByCheck = evidence.some((e) => e.source === "check" && e.type === "boolean");
  const strong = evidence.filter(
    (e) => STRONG.has(e.source) && !(flagByCheck && e.source === "kysely" && e.type === "bigint"),
  );
  const strongKinds = new Set(strong.map((e) => e.type));
  if (strongKinds.size > 1) {
    return {
      problem: `the declaration, checks and Kysely type disagree: ${[...strongKinds].join(" or ")}`,
      evidence,
    };
  }
  // A comment that names two kinds (a date or an instant) is a column that holds two kinds.
  const commentKinds = new Set(evidence.filter((e) => e.source === "comment").map((e) => e.type));
  if (strongKinds.size === 0 && commentKinds.size > 1) {
    return { problem: `its comment names two kinds: ${[...commentKinds].join(" and ")}`, evidence };
  }
  // Otherwise the strongest source that says anything decides; weaker ones that disagree are
  // kept as notes for the review.
  for (const source of RULE_ORDER) {
    const said = evidence.find(
      (e) => e.source === source && !(source === "kysely" && flagByCheck && e.type === "bigint"),
    );
    if (!said) continue;
    const type = said.type;
    const disagree = evidence.filter(
      (e) => e.type !== type && !(e.source === "kysely" && flagByCheck),
    );
    return {
      type,
      rule: `${source}-${RULE_NAMES[type]}`,
      evidence,
      ...(disagree.length
        ? {
            note: `also said: ${disagree.map((e) => `${e.source} ${e.type} (${e.why})`).join("; ")}`,
          }
        : {}),
    };
  }
  // Nothing says more than the declaration.
  if (declared === "INTEGER") {
    return kysely
      ? { problem: "an INTEGER whose Kysely type says neither a number nor a flag", evidence }
      : { problem: "an INTEGER with no Kysely type, no check and no telling name", evidence };
  }
  if (declared === "TEXT") {
    if (kysely && /^string( \| null)?$/.test(kysely.select)) {
      if (UNSURE_NAMES.test(column.name)) {
        return {
          problem: "TEXT whose name suggests a time or a document, and nothing says which",
          evidence,
        };
      }
      return {
        type: "text",
        rule: "kysely-text",
        evidence: [{ source: "kysely", type: "text", why: kysely.select }],
      };
    }
    return {
      problem: kysely
        ? `TEXT with a Kysely type the generator does not read: ${kysely.select}`
        : "TEXT with no Kysely type, no check and no telling name",
      evidence,
    };
  }
  return {
    problem: `declared ${column.declared || "(nothing)"}, and nothing else says what it holds`,
    evidence,
  };
}

const RULE_NAMES: Record<PgType, string> = {
  boolean: "boolean",
  bigint: "number",
  "bigint identity": "rowid",
  "double precision": "float",
  text: "text",
  jsonb: "json",
  json: "json-text",
  timestamptz: "instant",
  date: "date",
  time: "time",
  bytea: "bytes",
};

export function isPlaced(result: Placement | Unplaced): result is Placement {
  return "type" in result;
}
