// Query SQL on Postgres (stage 67 step 8; ADR 0020's validator, ADR 1101): one read-only SELECT
// over a client's rec_* views, from a person, the assistant or a dashboard. Two boundaries, each
// enough on its own for what it covers:
//
// 1. **The validator** (`validateQuerySql`) lexes the SQL as Postgres does and checks it against
//    allow-lists, failing closed: one SELECT or WITH; no statement words that write, lock, set or
//    change the session; tables only the client's rec_* views, its own CTEs and a few set-returning
//    functions; functions, operators, casts and typed literals each from a list; no schema-qualified
//    name, no reserved name (pg_*, core_*, x_*, cos_*, registry, information_schema); no `::`,
//    dollar-quoted or escape strings; `$1…$n` parameters only.
//
// 2. **The database** (`runAsQueryReader`) runs the checked SQL as the client's query reader, a
//    role made with the client's schema (`queryReaderStatements`, in createClientSchema) that may
//    use that schema and SELECT its rec_* views and nothing else, in a READ ONLY transaction with a
//    transaction-local statement timeout, which cancels the query in the server.
//
// **How the one login role becomes the reader, and why a query cannot become anything else.** The
// role is not set on the session: under `SET LOCAL ROLE` a query could call
// `set_config('role', 'none', true)` and then a function that runs SQL, such as `query_to_xml`, as
// the login role, which reaches every client's schema (test-postgres/query-sql.test.ts shows it).
// The query runs inside `cos_query(text)`, a SECURITY DEFINER function in the client's schema owned
// by the reader, which runs it with `RETURN QUERY EXECUTE`. Inside a security-definer function
// Postgres refuses to change `role` or `session_authorization` at all ("cannot set parameter
// role within security-definer function"), so neither the SQL nor a function it calls can leave the
// reader. EXECUTE takes one statement. The function releases any session-level advisory lock the
// query took, and the unit ends with `RESET ALL`, so nothing a query sets outlives it.
//
// A unit is the handle's own (postgres.ts: one message group, one Sync, READ ONLY, the path set
// transaction-local). A query costs two: the first parses and describes the SQL as the reader
// (`set_config('role', …, true)` before a Parse, which runs nothing), which gives its columns and
// their types; the second calls `cos_query` with that column list, so every value comes back in the
// handle's own types (an instant as its ISO string, a bigint as a checked number). Parameters are
// written into the SQL as literals (`inlineParameters`), since the function takes the SQL as one
// text value. That is safe because the SQL runs only as the reader: a literal the lexer misread
// could change only a query that is already confined.
//
// Exported as `@composable-os/db/query-sql`; core's query.sql, dashboards and Today items call it
// once core runs on Postgres (stage 67 step 9).
import type { QueryResult } from "pg";
import { DatabaseError, databaseFailure } from "./database-error.ts";
import {
  assertSchemaName,
  type PostgresPlace,
  postgresPlaceOf,
  runReadOnlyUnit,
  type UnitStatement,
} from "./postgres.ts";

/** Every rec_* view's name starts with this (the SDK's VIEW_PREFIX). */
export const QUERY_VIEW_PREFIX = "rec_";

/** The function in every client's schema that runs query SQL as its reader. */
export const QUERY_FUNCTION = "cos_query";

/** A query SQL the validator refused: why, for its author. */
export class QuerySqlRefused extends Error {
  override name = "QuerySqlRefused";
  readonly reason: string;
  readonly details: Record<string, unknown>;
  constructor(reason: string, details: Record<string, unknown> = {}) {
    super(`query SQL refused: ${reason}`);
    this.reason = reason;
    this.details = details;
  }
}

const refuse = (reason: string, details?: Record<string, unknown>): never => {
  throw new QuerySqlRefused(reason, details);
};

// --- The lexer ---------------------------------------------------------------------------------
// Postgres's own rules (src/backend/parser/scan.l), with standard_conforming_strings on (every
// query unit sets it): what it cannot lex the same way it refuses.

export type TokenKind = "word" | "quoted" | "string" | "number" | "param" | "op" | "comment";

export interface Token {
  kind: TokenKind;
  /** The source text. */
  text: string;
  /** A word lower-cased (ASCII, as Postgres folds it); a quoted name as written; else "". */
  value: string;
  start: number;
}

/** Postgres's whitespace: ASCII only (a non-ASCII character is part of a name). */
const isSpace = (c: string) =>
  c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f" || c === "\v";
const isIdentStart = (c: string) => /[A-Za-z_]/.test(c) || c.charCodeAt(0) >= 0x80;
const isIdentPart = (c: string) => /[A-Za-z0-9_$]/.test(c) || c.charCodeAt(0) >= 0x80;
/** Characters an operator is made of (scan.l's op_chars). */
const OP_CHARS = "~!@#^&|`?+-*/%<>=";
/** An operator may end in + or - only when it holds one of these (scan.l). */
const OP_SPECIAL = "~!@#^&|`?%";
const NUMBER =
  /^(?:0[xX](?:_?[0-9a-fA-F])+|0[oO](?:_?[0-7])+|0[bB](?:_?[01])+|(?:\d(?:_?\d)*(?:\.(?:\d(?:_?\d)*)?)?|\.\d(?:_?\d)*)(?:[eE][-+]?\d(?:_?\d)*)?)/;

const asciiLower = (s: string) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());

/** Splits SQL into tokens as Postgres does. Throws QuerySqlRefused on anything it does not know. */
export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  const push = (kind: TokenKind, start: number, end: number, value = "") => {
    tokens.push({ kind, text: source.slice(start, end), value, start });
  };
  /** The index just past a quote that closes at `close`, a doubled one being inside. */
  const quoted = (start: number, close: string, what: string): number => {
    let j = start + 1;
    for (;;) {
      const k = source.indexOf(close, j);
      if (k < 0) refuse(`unterminated ${what}`, { at: start });
      if (source[k + 1] === close) {
        j = k + 2;
        continue;
      }
      return k + 1;
    }
  };
  let i = 0;
  while (i < source.length) {
    const c = source[i] as string;
    const next = source[i + 1] ?? "";
    if (isSpace(c)) {
      i++;
    } else if (c === "-" && next === "-") {
      let j = i + 2;
      while (j < source.length && source[j] !== "\n" && source[j] !== "\r") j++;
      push("comment", i, j);
      i = j;
    } else if (c === "/" && next === "*") {
      // Block comments nest in Postgres.
      let depth = 1;
      let j = i + 2;
      while (depth > 0) {
        if (j >= source.length) refuse("unterminated comment", { at: i });
        if (source.startsWith("/*", j)) {
          depth++;
          j += 2;
        } else if (source.startsWith("*/", j)) {
          depth--;
          j += 2;
        } else {
          j++;
        }
      }
      push("comment", i, j);
      i = j;
    } else if (c === "'") {
      const end = quoted(i, "'", "string");
      push("string", i, end);
      i = end;
    } else if (c === '"') {
      const end = quoted(i, '"', "quoted name");
      const inner = source.slice(i + 1, end - 1).replaceAll('""', '"');
      if (inner === "") refuse("an empty quoted name", { at: i });
      push("quoted", i, end, inner);
      i = end;
    } else if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(next))) {
      const match = NUMBER.exec(source.slice(i));
      const end = i + (match?.[0].length ?? 1);
      if (end < source.length && isIdentPart(source[end] as string)) {
        refuse("a number runs into a name", { at: i });
      }
      push("number", i, end);
      i = end;
    } else if (c === "$") {
      if (!/[0-9]/.test(next)) refuse("dollar-quoted strings are not allowed; use '…'", { at: i });
      let j = i + 1;
      while (j < source.length && /[0-9]/.test(source[j] as string)) j++;
      if (j < source.length && isIdentPart(source[j] as string)) {
        refuse("a parameter runs into a name", { at: i });
      }
      push("param", i, j);
      i = j;
    } else if (isIdentStart(c)) {
      let j = i + 1;
      while (j < source.length && isIdentPart(source[j] as string)) j++;
      const word = source.slice(i, j);
      const after = source[j];
      // E'…', B'…', X'…', N'…' and U&'…' / U&"…" are strings or names of their own kind.
      if (after === "'" && /^[ebxnEBXN]$/.test(word)) {
        refuse(`${word.toUpperCase()}'…' strings are not allowed; use a plain '…' string`, {
          at: i,
        });
      }
      if (/^[uU]$/.test(word) && after === "&") {
        refuse("U&'…' and U&\"…\" escapes are not allowed", { at: i });
      }
      push("word", i, j, asciiLower(word));
      i = j;
    } else if (c === ":") {
      const end = next === ":" || next === "=" ? i + 2 : i + 1;
      push("op", i, end);
      i = end;
    } else if (",()[].;".includes(c)) {
      push("op", i, i + 1);
      i++;
    } else if (OP_CHARS.includes(c)) {
      // The longest run of operator characters, cut where a comment starts, and without trailing
      // + or - unless it holds a character that allows them: Postgres's own rule.
      let j = i;
      while (j < source.length && OP_CHARS.includes(source[j] as string)) j++;
      let text = source.slice(i, j);
      const cuts = [text.indexOf("--"), text.indexOf("/*")].filter((k) => k > 0);
      if (cuts.length) text = text.slice(0, Math.min(...cuts));
      if (text.length > 1 && /[+-]$/.test(text)) {
        const head = text.slice(0, -1);
        if (![...head].some((ch) => OP_SPECIAL.includes(ch))) {
          while (text.length > 1 && /[+-]$/.test(text)) text = text.slice(0, -1);
        }
      }
      push("op", i, i + text.length);
      i += text.length;
    } else {
      refuse(`unexpected character ${JSON.stringify(c)}`, { at: i });
    }
  }
  return tokens;
}

// --- The validator -----------------------------------------------------------------------------

/** Words that may not appear at all: they write, lock, set, change the session or name the role. */
const FORBIDDEN_WORDS = new Set([
  "insert",
  "update",
  "delete",
  "merge",
  "upsert",
  "returning",
  "into",
  "create",
  "drop",
  "alter",
  "truncate",
  "grant",
  "revoke",
  "comment",
  "security",
  "copy",
  "do",
  "call",
  "execute",
  "prepare",
  "deallocate",
  "set",
  "reset",
  "show",
  "discard",
  "begin",
  "commit",
  "rollback",
  "abort",
  "savepoint",
  "release",
  "start",
  "transaction",
  "lock",
  "share",
  "nowait",
  "locked",
  "listen",
  "unlisten",
  "notify",
  "vacuum",
  "analyze",
  "analyse",
  "cluster",
  "reindex",
  "refresh",
  "checkpoint",
  "load",
  "import",
  "declare",
  "fetch",
  "move",
  "close",
  "recursive",
  "table",
  "only",
  "tablesample",
  "explain",
  "user",
  "current_user",
  "session_user",
  "current_role",
  "system_user",
  "current_schema",
  "current_catalog",
]);

/** Names no query may use, as a word or a quoted name: catalogues, core's and extensions' tables. */
const RESERVED_PREFIXES = [
  "pg_",
  "core_",
  "x_",
  "cos_",
  "registry",
  "information_schema",
  "extensions",
  "sqlite_",
];

/**
 * Functions a query may call (an allow-list, ADR 0020 as stage 67 amends it): aggregates, window
 * functions, numbers, text, dates and times, JSON and arrays. None runs SQL, reads a file, sets a
 * setting, sleeps or takes a lock.
 */
export const QUERY_FUNCTIONS: ReadonlySet<string> = new Set([
  // aggregates
  "count",
  "sum",
  "avg",
  "min",
  "max",
  "string_agg",
  "array_agg",
  "jsonb_agg",
  "json_agg",
  "jsonb_object_agg",
  "bool_and",
  "bool_or",
  "every",
  "stddev",
  "stddev_pop",
  "stddev_samp",
  "variance",
  "var_pop",
  "var_samp",
  "percentile_cont",
  "percentile_disc",
  "mode",
  "grouping",
  // window functions
  "row_number",
  "rank",
  "dense_rank",
  "percent_rank",
  "cume_dist",
  "ntile",
  "lag",
  "lead",
  "first_value",
  "last_value",
  "nth_value",
  // numbers
  "abs",
  "ceil",
  "ceiling",
  "floor",
  "round",
  "trunc",
  "sign",
  "mod",
  "power",
  "sqrt",
  "exp",
  "ln",
  "log",
  "div",
  "width_bucket",
  "num_nulls",
  "num_nonnulls",
  // text
  "lower",
  "upper",
  "initcap",
  "length",
  "char_length",
  "character_length",
  "substr",
  "strpos",
  "replace",
  "translate",
  "btrim",
  "ltrim",
  "rtrim",
  "lpad",
  "rpad",
  "left",
  "right",
  "concat",
  "concat_ws",
  "split_part",
  "reverse",
  "repeat",
  "starts_with",
  "regexp_replace",
  "regexp_match",
  "regexp_like",
  "regexp_count",
  "format",
  "md5",
  "to_char",
  "to_number",
  // dates and times
  "now",
  "date_trunc",
  "date_part",
  "date_bin",
  "age",
  "make_date",
  "make_time",
  "make_timestamp",
  "make_timestamptz",
  "make_interval",
  "justify_days",
  "justify_hours",
  "justify_interval",
  "isfinite",
  "to_date",
  "to_timestamp",
  "timezone",
  "date_add",
  "date_subtract",
  // JSON
  "jsonb_array_length",
  "jsonb_extract_path",
  "jsonb_extract_path_text",
  "jsonb_typeof",
  "jsonb_build_object",
  "jsonb_build_array",
  "json_build_object",
  "json_build_array",
  "jsonb_array_elements",
  "jsonb_array_elements_text",
  "jsonb_each",
  "jsonb_each_text",
  "jsonb_object_keys",
  "jsonb_strip_nulls",
  "to_jsonb",
  "to_json",
  // arrays and sets
  "array_length",
  "cardinality",
  "array_to_string",
  "string_to_array",
  "array_position",
  "array_remove",
  "array_append",
  "unnest",
  "generate_series",
]);

/**
 * SQLite's functions a query written before the move may still use, and what to write instead
 * (stage 67: saved SQL with them fails validation and says which function to change).
 */
const SQLITE_FUNCTIONS: Readonly<Record<string, string>> = {
  strftime: "use to_char(x, 'YYYY-MM-DD') or date_trunc('month', x)",
  date: "use CAST(x AS date), date_trunc('day', x) or x + interval '1 day'",
  datetime: "use CAST(x AS timestamptz) or x + interval '1 hour'",
  julianday: "subtract dates, or use extract(epoch FROM x)",
  unixepoch: "use extract(epoch FROM x)",
  printf: "use format('%s', x), to_char(n, '00') or lpad(x, 2, '0')",
  ifnull: "use coalesce(a, b)",
  iif: "use CASE WHEN … THEN … ELSE … END",
  instr: "use strpos(text, part)",
  group_concat: "use string_agg(x, ',')",
  json_extract: "use x ->> 'key' or x #>> '{a,b}'",
  json_each: "use jsonb_array_elements(x) or jsonb_each(x)",
  json_array_length: "use jsonb_array_length(x)",
  json_group_array: "use jsonb_agg(x)",
  json_object: "use jsonb_build_object(…)",
  total: "use coalesce(sum(x), 0)",
};

/** Set-returning functions a query may name in FROM. */
const TABLE_FUNCTIONS = new Set([
  "generate_series",
  "unnest",
  "jsonb_array_elements",
  "jsonb_array_elements_text",
  "jsonb_each",
  "jsonb_each_text",
  "jsonb_object_keys",
]);

/** Words of SQL's own grammar that may stand before a parenthesis: not function calls. */
const SYNTAX_BEFORE_PAREN = new Set([
  "in",
  "exists",
  "any",
  "all",
  "some",
  "as",
  "from",
  "join",
  "on",
  "using",
  "values",
  "filter",
  "over",
  "within",
  "group",
  "and",
  "or",
  "not",
  "select",
  "where",
  "when",
  "then",
  "else",
  "case",
  "by",
  "lateral",
  "materialized",
  "cast",
  "extract",
  "position",
  "substring",
  "overlay",
  "trim",
  "array",
  "row",
  "coalesce",
  "nullif",
  "greatest",
  "least",
  "distinct",
  "having",
  "limit",
  "offset",
  "partition",
  "order",
  "union",
  "intersect",
  "except",
  "is",
  "between",
  "like",
  "ilike",
  "similar",
  "escape",
  "to",
  "zone",
  "rollup",
  "cube",
  "sets",
  "with",
]);

/** Parentheses whose FROM is not a table list: extract(x FROM y), substring(x FROM n), … */
const FROM_FUNCTIONS = new Set(["extract", "substring", "trim", "position", "overlay"]);

/** Words a CAST may name its type with, and a typed literal (`date '2026-12-08'`) its type. */
const TYPE_WORDS = new Set([
  "text",
  "varchar",
  "character",
  "varying",
  "char",
  "integer",
  "int",
  "int2",
  "int4",
  "int8",
  "smallint",
  "bigint",
  "numeric",
  "decimal",
  "real",
  "double",
  "precision",
  "float",
  "float4",
  "float8",
  "boolean",
  "bool",
  "date",
  "time",
  "timestamp",
  "timestamptz",
  "with",
  "without",
  "zone",
  "interval",
  "jsonb",
  "json",
  "year",
  "month",
  "day",
  "hour",
  "minute",
  "second",
  "to",
]);

/** Words a plain string may follow (where a word before a string is not a typed literal). */
const WORDS_BEFORE_STRING = new Set([
  "select",
  "like",
  "ilike",
  "similar",
  "escape",
  "then",
  "else",
  "when",
  "case",
  "and",
  "or",
  "not",
  "by",
  "is",
  "in",
  "distinct",
  "from",
  "to",
  "values",
  "between",
  "where",
  "having",
  "on",
  "limit",
  "offset",
  "all",
  "any",
  "some",
  "both",
  "leading",
  "trailing",
]);

/** Operators and punctuation a query may use. */
const OPERATORS = new Set([
  "+",
  "-",
  "*",
  "/",
  "%",
  "^",
  "=",
  "<",
  ">",
  "<=",
  ">=",
  "<>",
  "!=",
  "||",
  "->",
  "->>",
  "#>",
  "#>>",
  "@>",
  "<@",
  "?",
  "?|",
  "?&",
  "~",
  "~*",
  "!~",
  "!~*",
  "[",
  "]",
  ",",
  ".",
  ";",
]);

/** Words that end a FROM clause's list of tables at its depth. */
const FROM_END = new Set([
  "where",
  "group",
  "having",
  "order",
  "limit",
  "offset",
  "window",
  "union",
  "except",
  "intersect",
  "select",
  "values",
  "fetch",
  "for",
]);

/** Words that cannot be a table's alias (the query goes on with them). */
const NOT_AN_ALIAS = new Set([
  ...FROM_END,
  "on",
  "using",
  "join",
  "inner",
  "left",
  "right",
  "full",
  "cross",
  "natural",
  "outer",
  "lateral",
  "with",
]);

/** The longest a name may be: Postgres cuts a longer one to 63 bytes, which could make it another. */
const MAX_NAME_BYTES = 63;
export const MAX_QUERY_SQL_LENGTH = 20_000;
/** The longest SQL the host puts together itself from checked parts (ADR 0874). */
export const MAX_COMBINED_QUERY_SQL_LENGTH = 90_000;
/** The most parameters a query may have. */
export const MAX_QUERY_PARAMETERS = 100;

export interface CheckedQuerySql {
  /** The SQL without its trailing semicolons and comments. */
  sql: string;
  /** The parameters it expects ($1 … $n). */
  parameterCount: number;
  /** The rec_* views it reads. */
  views: string[];
  /** Its tokens over `sql`, comments included (for `inlineParameters`). */
  tokens: Token[];
}

const isName = (t: Token | undefined): t is Token => t?.kind === "word" || t?.kind === "quoted";
const encoder = new TextEncoder();

/**
 * Checks query SQL for Postgres against the client's rec_* views (`views`: its schema's views
 * whose names start rec_). Throws QuerySqlRefused with the reason; returns what it read.
 */
export function validateQuerySql(
  source: string,
  views: ReadonlySet<string>,
  options: { maxLength?: number } = {},
): CheckedQuerySql {
  const maxLength = Math.min(
    options.maxLength ?? MAX_QUERY_SQL_LENGTH,
    MAX_COMBINED_QUERY_SQL_LENGTH,
  );
  if (source.length > maxLength) refuse("the query is too long");
  const all = tokenize(source);
  const tokens = all.filter((t) => t.kind !== "comment");
  // Trailing semicolons are allowed; any other starts a second statement.
  let end = tokens.length;
  while (end > 0 && tokens[end - 1]?.text === ";") end--;
  const body = tokens.slice(0, end);
  if (!body.length) refuse("the query is empty");
  if (body.some((t) => t.text === ";")) refuse("only one statement is allowed");
  const first = body[0] as Token;
  if (first.kind !== "word" || (first.value !== "select" && first.value !== "with")) {
    refuse("only a SELECT or WITH query is allowed");
  }
  const recordViews = new Set([...views].filter((v) => v.startsWith(QUERY_VIEW_PREFIX)));

  // Every word and operator on its own first: what may not appear at all.
  for (const t of body) {
    if (t.kind === "op" && t.text !== "(" && t.text !== ")") {
      if (t.text === "::") refuse("casts with :: are not allowed; use CAST(x AS type)");
      if (!OPERATORS.has(t.text)) {
        refuse(`the operator ${t.text} is not allowed`, { operator: t.text });
      }
    }
    if (t.kind !== "word" && t.kind !== "quoted") continue;
    const name = t.value;
    if (encoder.encode(name).length > MAX_NAME_BYTES) refuse("a name is too long", { name });
    if (t.kind === "word" && FORBIDDEN_WORDS.has(name)) {
      refuse(`${name.toUpperCase()} is not allowed`, { keyword: name });
    }
    const lower = name.toLowerCase();
    if (RESERVED_PREFIXES.some((p) => lower.startsWith(p))) {
      refuse(`${name} is not readable; query the rec_* views`, { name });
    }
  }

  // CTEs: their names, and where each is defined (a name and its column list there is no call).
  const ctes = new Set<string>();
  const defined = new Set<number>();
  for (const [index, t] of body.entries()) {
    if (t.kind !== "word" || t.value !== "with") continue;
    if (index !== 0 && body[index - 1]?.text !== "(") continue; // `with time zone`, `with ordinality`
    let j = index + 1;
    for (;;) {
      const name = body[j];
      if (!isName(name)) return refuse("a WITH clause is malformed");
      defined.add(j);
      ctes.add(name.value);
      j++;
      if (body[j]?.text === "(") j = closingParen(body, j) + 1;
      if (body[j]?.value !== "as") refuse("a WITH clause is malformed");
      j++;
      if (body[j]?.value === "not") j++;
      if (body[j]?.value === "materialized") j++;
      if (body[j]?.text !== "(") refuse("a WITH clause is malformed");
      j = closingParen(body, j) + 1;
      if (body[j]?.text !== ",") break;
      j++;
    }
  }

  // Tables: every item of a FROM list and every JOIN is a rec_* view, a CTE, a subquery or an
  // allowed set-returning function; an alias and its column list are names, not calls.
  const read = new Set<string>();
  const aliases = new Set<number>();
  const alias = (index: number) => {
    let j = index;
    if (body[j]?.value === "as") j++;
    const t = body[j];
    if (!isName(t) || (t.kind === "word" && NOT_AN_ALIAS.has(t.value))) return;
    aliases.add(j);
    // Its column list: names only.
    if (body[j + 1]?.text === "(") {
      const close = closingParen(body, j + 1);
      for (let k = j + 2; k < close; k++) {
        if (!isName(body[k]) && body[k]?.text !== ",") {
          refuse("a table alias's column list holds names only");
        }
      }
    }
  };
  const tableItem = (start: number) => {
    let index = start;
    if (body[index]?.value === "lateral") index++;
    const t = body[index];
    if (!t) return refuse("a FROM or JOIN names no table");
    if (t.text === "(") {
      // A subquery, or a parenthesised join whose first table is checked like any other.
      const inner = body[index + 1];
      const query = inner?.kind === "word" && ["select", "with", "values"].includes(inner.value);
      if (!query) tableItem(index + 1);
      return alias(closingParen(body, index) + 1);
    }
    if (!isName(t)) return refuse("expected a table name after FROM or JOIN");
    const name = t.value;
    if (body[index + 1]?.text === ".") refuse("schema-qualified names are not allowed", { name });
    if (body[index + 1]?.text === "(") {
      if (t.kind !== "word" || !TABLE_FUNCTIONS.has(name)) {
        refuse(`${name}() cannot be read as a table`, { function: name });
      }
      let after = closingParen(body, index + 1) + 1;
      if (body[after]?.value === "with" && body[after + 1]?.value === "ordinality") after += 2;
      return alias(after);
    }
    if (ctes.has(name)) return alias(index + 1);
    if (name.startsWith(QUERY_VIEW_PREFIX) && recordViews.has(name)) {
      read.add(name);
      return alias(index + 1);
    }
    return refuse(
      name.startsWith(QUERY_VIEW_PREFIX)
        ? `there is no view named ${name}`
        : `${name} is not readable; query the rec_* views`,
      { name },
    );
  };

  // One walk: parentheses and what opened them, FROM lists, each token's own rule.
  const owners: string[] = []; // the word before each open parenthesis ("" for none)
  const fromDepths: number[] = [];
  let brackets = 0;
  let maxParam = 0;
  let castDepth = -1; // the depth of the CAST( whose AS is naming a type
  for (const [index, t] of body.entries()) {
    const prev = body[index - 1];
    const following = body[index + 1];
    const depth = owners.length;
    if (t.text === "(") {
      owners.push(prev?.kind === "word" ? prev.value : "");
      continue;
    }
    if (t.text === ")") {
      if (!owners.length) refuse("unbalanced parentheses");
      while (fromDepths.length && (fromDepths.at(-1) as number) >= depth) fromDepths.pop();
      owners.pop();
      if (castDepth === depth) castDepth = -1;
      continue;
    }
    if (t.kind === "op") {
      if (t.text === "[") brackets++;
      if (t.text === "]" && --brackets < 0) refuse("unbalanced brackets");
      if (t.text === "," && fromDepths.at(-1) === depth) tableItem(index + 1);
      continue;
    }
    if (t.kind === "param") {
      const n = Number(t.text.slice(1));
      if (n < 1 || n > MAX_QUERY_PARAMETERS) refuse(`there is no parameter ${t.text}`);
      maxParam = Math.max(maxParam, n);
      continue;
    }
    if (t.kind === "string") {
      if (
        prev?.kind === "word" &&
        !TYPE_WORDS.has(prev.value) &&
        !WORDS_BEFORE_STRING.has(prev.value)
      ) {
        refuse(
          `${prev.value} '…' is not allowed: a string may follow only a type such as date, timestamptz or interval`,
          { name: prev.value },
        );
      }
      continue;
    }
    if (t.kind === "number") continue;

    // A word or a quoted name (each already checked on its own).
    const name = t.value;
    // a.b.c: a schema, a table and a column.
    if (prev?.text === "." && body[index - 3]?.text === ".") {
      refuse("schema-qualified names are not allowed", { name });
    }
    if (castDepth >= 0 && castDepth === depth) {
      if (t.kind !== "word" || !TYPE_WORDS.has(name)) {
        refuse(`CAST to ${name} is not allowed`, { type: name });
      }
      continue;
    }
    if (t.kind === "word" && name === "as" && owners.at(-1) === "cast") {
      castDepth = depth;
      continue;
    }
    if (t.kind === "word" && (name === "from" || name === "join")) {
      const inFunction = name === "from" && FROM_FUNCTIONS.has(owners.at(-1) ?? "");
      const distinctFrom = name === "from" && prev?.value === "distinct";
      if (!inFunction && !distinctFrom) {
        tableItem(index + 1);
        if (name === "from") fromDepths.push(depth);
      }
      continue;
    }
    if (t.kind === "word" && FROM_END.has(name) && fromDepths.at(-1) === depth) fromDepths.pop();
    if (following?.text === "(") {
      if (prev?.text === ".") refuse("schema-qualified names are not allowed", { name });
      if (defined.has(index) || aliases.has(index)) continue;
      if (t.kind === "quoted") refuse(`"${name}"() is not allowed`, { function: name });
      if (SYNTAX_BEFORE_PAREN.has(name)) continue;
      if (!QUERY_FUNCTIONS.has(name)) {
        const instead = SQLITE_FUNCTIONS[name];
        refuse(`${name}() is not allowed${instead ? `: on Postgres, ${instead}` : ""}`, {
          function: name,
        });
      }
    }
  }
  if (owners.length) refuse("unbalanced parentheses");
  if (brackets !== 0) refuse("unbalanced brackets");

  const last = body.at(-1) as Token;
  const sql = source.slice(0, last.start + last.text.length);
  return {
    sql,
    parameterCount: maxParam,
    views: [...read].sort(),
    tokens: all.filter((t) => t.start < sql.length),
  };
}

function closingParen(tokens: readonly Token[], open: number): number {
  let depth = 0;
  for (let i = open; i < tokens.length; i++) {
    if (tokens[i]?.text === "(") depth++;
    if (tokens[i]?.text === ")" && --depth === 0) return i;
  }
  return refuse("unbalanced parentheses");
}

// --- Parameters --------------------------------------------------------------------------------

export type QueryParameter = string | number | boolean | null;

/** A value as a Postgres literal (standard_conforming_strings on: a quote doubled, nothing else). */
export function literal(value: QueryParameter): string {
  if (value === null) return "NULL";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return refuse("a parameter is not a finite number");
    return value < 0 || Object.is(value, -0) ? `(${String(value)})` : String(value);
  }
  if (typeof value !== "string") {
    return refuse("a parameter is not a string, a number, a boolean or null");
  }
  if (value.includes("\x00")) refuse("a parameter holds a NUL character");
  return `'${value.replaceAll("'", "''")}'`;
}

/** The checked SQL with each `$n` written as its value's literal. */
export function inlineParameters(
  checked: CheckedQuerySql,
  params: readonly QueryParameter[],
): string {
  if (params.length !== checked.parameterCount) {
    refuse(`the query has ${checked.parameterCount} parameter(s) but ${params.length} were given`, {
      field: "params",
    });
  }
  let out = "";
  let at = 0;
  for (const t of checked.tokens) {
    if (t.kind !== "param") continue;
    out += checked.sql.slice(at, t.start);
    out += literal(params[Number(t.text.slice(1)) - 1] as QueryParameter);
    at = t.start + t.text.length;
  }
  return out + checked.sql.slice(at);
}

// --- The query reader --------------------------------------------------------------------------

/** The reader's name for a schema: `cos_q_` and a hash of the database's and the schema's names. */
const readerName = (schema: string) =>
  `'cos_q_' || left(md5(current_database() || '/' || '${schema}'), 24)`;

/** The role that owns a schema's query function, its reader (else a name no role has). */
const readerOf = (schema: string) => `coalesce((SELECT r.rolname FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
  WHERE n.nspname = ${schema} AND p.proname = '${QUERY_FUNCTION}' AND p.prosecdef), 'cos_q_none')`;

/**
 * The statements that give a client's schema its query reader, run in the batch that makes the
 * schema (createClientSchema), after its views: a role that cannot log in, may use the schema and
 * SELECT its rec_* views and nothing else; and `cos_query(text)`, a SECURITY DEFINER function it
 * owns, which runs one query as it and which only the connecting role may call. The connecting role
 * needs CREATEROLE (Neon's owner role has it); it becomes a member of the reader with SET (to hand
 * it the function) and without INHERIT. A role of the name left behind by a schema dropped some
 * other way is taken over only if it is plainly a reader: no login, no attribute, a member of
 * nothing.
 */
export function queryReaderStatements(schema: string): string[] {
  const s = assertSchemaName(schema);
  return [
    `DO $do$
DECLARE
  reader text := ${readerName(s)};
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = reader) THEN
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = reader AND (rolcanlogin
        OR rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
      OR EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members m
        JOIN pg_catalog.pg_roles r ON r.oid = m.member WHERE r.rolname = reader) THEN
      RAISE EXCEPTION 'cos_query_reader_taken %', reader;
    END IF;
  ELSE
    EXECUTE format('CREATE ROLE %I NOLOGIN', reader);
  END IF;
  EXECUTE format('GRANT %I TO CURRENT_USER WITH INHERIT FALSE, SET TRUE', reader);
  EXECUTE format('GRANT USAGE ON SCHEMA %I TO %I', '${s}', reader);
  -- Made here and handed to the reader, which may own it only with CREATE on the schema, for now.
  EXECUTE format('GRANT CREATE ON SCHEMA %I TO %I', '${s}', reader);
  EXECUTE format($f$CREATE FUNCTION %I.${QUERY_FUNCTION}(q text) RETURNS SETOF record
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = %I, extensions
    AS $body$
    BEGIN
      RETURN QUERY EXECUTE q;
      PERFORM pg_catalog.pg_advisory_unlock_all();
    EXCEPTION WHEN query_canceled OR others THEN
      PERFORM pg_catalog.pg_advisory_unlock_all();
      RAISE;
    END
    $body$$f$, '${s}', '${s}');
  EXECUTE format('REVOKE ALL ON FUNCTION %I.${QUERY_FUNCTION}(text) FROM PUBLIC', '${s}');
  EXECUTE format('ALTER FUNCTION %I.${QUERY_FUNCTION}(text) OWNER TO %I', '${s}', reader);
  EXECUTE format('REVOKE CREATE ON SCHEMA %I FROM %I', '${s}', reader);
  -- Only the connecting role may call it, granted by its owner.
  PERFORM pg_catalog.set_config('role', reader, true);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %I.${QUERY_FUNCTION}(text) TO %I', '${s}', session_user);
  PERFORM pg_catalog.set_config('role', 'none', true);
END
$do$`,
    queryReaderGrants(s),
  ];
}

/**
 * Grants a schema's reader SELECT on every rec_* view the schema has now. A view made again loses
 * its grants: the reconciler runs this after it remakes the rec_* views (stage 67 step 7).
 */
export function queryReaderGrants(schema: string): string {
  const s = assertSchemaName(schema);
  return `DO $do$
DECLARE
  reader text := ${readerOf(`'${s}'`)};
  v text;
BEGIN
  FOR v IN SELECT c.relname FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = '${s}' AND c.relkind IN ('v', 'm') AND c.relname LIKE 'rec\\_%'
  LOOP
    EXECUTE format('GRANT SELECT ON %I.%I TO %I', '${s}', v, reader);
  END LOOP;
END
$do$`;
}

/**
 * `queryReaderGrants` for the schema a unit's path names (`current_schema()`), for a statement
 * that does not know its schema's name: the reconciler's plan, which remakes the rec_* views and
 * so loses their grants (stage 67 step 7). A schema with no reader (a test's, PGlite's in
 * `cos ext check`) is left as it is.
 */
export function queryReaderGrantsHere(): string {
  return `DO $do$
DECLARE
  reader text := ${readerOf("current_schema()")};
  v text;
BEGIN
  IF reader = 'cos_q_none' THEN
    RETURN;
  END IF;
  FOR v IN SELECT c.relname FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = current_schema() AND c.relkind IN ('v', 'm') AND c.relname LIKE 'rec\\_%'
  LOOP
    EXECUTE format('GRANT SELECT ON %I.%I TO %I', current_schema(), v, reader);
  END LOOP;
END
$do$`;
}

/**
 * A schema's reader is found while its function is there (`before`, ahead of the DROP SCHEMA) and
 * dropped once the schema is gone (`after`), in the batch that drops the schema.
 */
export function dropQueryReaderStatements(schema: string): { before: string; after: string } {
  const s = assertSchemaName(schema);
  return {
    before: `SELECT pg_catalog.set_config('cos.dropping_reader', ${readerOf(`'${s}'`)}, true)`,
    after: `DO $do$
DECLARE
  reader text := current_setting('cos.dropping_reader', true);
BEGIN
  IF reader IS NOT NULL AND reader <> 'cos_q_none'
    AND EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = reader) THEN
    EXECUTE format('DROP OWNED BY %I', reader);
    EXECUTE format('DROP ROLE %I', reader);
  END IF;
END
$do$`,
  };
}

function placeOf(handle: object): PostgresPlace {
  const place = postgresPlaceOf(handle);
  if (!place)
    throw new Error("query SQL on Postgres needs a Postgres handle (createPostgresCrmDb)");
  return place;
}

/** The rec_* views of a handle's schema (what the validator allows), from the catalogue. */
export async function queryViews(handle: object): Promise<Set<string>> {
  const place = placeOf(handle);
  const [result] = await runReadOnlyUnit(place, [
    {
      sql: `SELECT c.relname AS name FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = $1 AND c.relkind IN ('v', 'm') AND c.relname LIKE 'rec\\_%'`,
      parameters: [place.schema],
    },
  ]);
  return new Set((result?.rows ?? []).map((row) => String(row.name)));
}

export interface QuerySqlLimits {
  /** At most this many rows come back; `truncated` says there were more. */
  maxRows: number;
  /** The statement timeout: the server cancels the query after this many milliseconds. */
  timeoutMs: number;
}

export interface QuerySqlRows {
  /** The query's columns in order (a name given twice, once). */
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  truncated: boolean;
}

export interface QuerySqlResult extends QuerySqlRows {
  /** The rec_* views the query read. */
  views: string[];
}

/** Both query units' settings, transaction-local: how strings are read, and the timeout. */
const QUERY_SETTINGS =
  "SELECT pg_catalog.set_config('standard_conforming_strings', 'on', true), pg_catalog.set_config('statement_timeout', $1, true)";
/** The describing unit's role: the reader, for a Parse that runs nothing. */
const AS_READER = `SELECT pg_catalog.set_config('role', ${readerOf("$1")}, true)`;

/** Type names by OID for the column list, kept for Postgres's own types (the same everywhere). */
const typeNames = new Map<number, string>();
/** OIDs below this are Postgres's own (FirstNormalObjectId). */
const FIRST_NORMAL_OID = 16384;

const quoteName = (name: string) => `"${name.replaceAll('"', '""')}"`;

/**
 * The database's own enforcement, without the validator: runs `sql` (one SELECT, its parameters
 * written in) as the schema's query reader inside `cos_query`, READ ONLY, under the statement
 * timeout. What runQuerySql runs once the validator has passed the SQL; the tests call it directly
 * to show what the database refuses on its own.
 */
export async function runAsQueryReader(
  handle: object,
  sql: string,
  limits: QuerySqlLimits,
): Promise<QuerySqlRows> {
  const place = placeOf(handle);
  const schema = assertSchemaName(place.schema);
  const timeout = String(Math.max(1, Math.floor(limits.timeoutMs)));
  // The newline before ")" ends a trailing "--" comment.
  const wrapped = `SELECT * FROM (\n${sql}\n) AS q LIMIT ${Math.floor(limits.maxRows) + 1}`;
  const settings: UnitStatement = { sql: QUERY_SETTINGS, parameters: [timeout] };

  // 1. Its columns and their types, parsed as the reader; nothing of it runs.
  const described = await runReadOnlyUnit(place, [
    settings,
    { sql: AS_READER, parameters: [schema] },
    { sql: wrapped, parameters: [], describe: true },
  ]);
  const fields = (described[2] as QueryResult | undefined)?.fields ?? [];
  if (!fields.length) refuse("the query returns no columns");
  const types = await typeNamesOf(
    place,
    fields.map((f) => f.dataTypeID),
  );

  // 2. Its rows, as the reader, in the types the describe gave.
  const list = fields.map((f, i) => `c${i + 1} ${types.get(f.dataTypeID)}`).join(", ");
  const select = fields.map((f, i) => `c${i + 1} AS ${quoteName(f.name)}`).join(", ");
  const [, result] = await runReadOnlyUnit(place, [
    settings,
    {
      sql: `SELECT ${select} FROM ${quoteName(schema)}.${QUERY_FUNCTION}($1) AS q(${list})`,
      parameters: [wrapped],
    },
    // Whatever the query set for the session goes with the unit.
    { sql: "RESET ALL", parameters: [] },
  ]);
  const rows = (result?.rows ?? []) as Record<string, unknown>[];
  const page = rows.slice(0, limits.maxRows);
  return {
    columns: [...new Set(fields.map((f) => f.name))],
    rows: page,
    rowCount: page.length,
    truncated: rows.length > limits.maxRows,
  };
}

async function typeNamesOf(place: PostgresPlace, oids: number[]): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  const missing: number[] = [];
  for (const oid of new Set(oids)) {
    const known = typeNames.get(oid);
    if (known) out.set(oid, known);
    else missing.push(oid);
  }
  if (missing.length) {
    const [result] = await runReadOnlyUnit(place, [
      {
        sql: "SELECT t.oid::bigint AS oid, pg_catalog.format_type(t.oid, NULL) AS name FROM pg_catalog.pg_type t WHERE t.oid = ANY($1::oid[])",
        parameters: [missing],
      },
    ]);
    for (const row of result?.rows ?? []) {
      const oid = Number(row.oid);
      const name = String(row.name);
      out.set(oid, name);
      if (oid < FIRST_NORMAL_OID) typeNames.set(oid, name);
    }
  }
  for (const oid of oids) {
    if (!out.has(oid))
      refuse(`the query returns a value of a type the database does not know (${oid})`);
  }
  return out;
}

/**
 * Validates query SQL against the schema's rec_* views and runs it as the reader: query.sql's,
 * dashboards' and Today items' path on Postgres. `params` are `$1…$n`.
 */
export async function runQuerySql(
  handle: object,
  source: string,
  params: readonly QueryParameter[],
  limits: QuerySqlLimits,
  options: { views?: ReadonlySet<string>; maxLength?: number } = {},
): Promise<QuerySqlResult> {
  const checked = validateQuerySql(source, options.views ?? (await queryViews(handle)), {
    maxLength: options.maxLength,
  });
  const rows = await runAsQueryReader(handle, inlineParameters(checked, params), limits);
  return { ...rows, views: checked.views };
}

/** Whether a failed query was cancelled by its statement timeout (or a cancel request). */
export function isQueryTimeout(error: unknown): boolean {
  return error instanceof DatabaseError && databaseFailure(error).kind === "timeout";
}
