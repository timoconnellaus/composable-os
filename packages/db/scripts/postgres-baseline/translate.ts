// SQLite expressions to Postgres (stage 67 step 3): the checks, defaults and index expressions of
// the baseline, rewritten by rule for the types the map gives each column. Anything the rules do
// not cover throws, naming the expression, so that the generator fails rather than emit SQL that
// means something else on Postgres.
import type { PgType } from "./infer.ts";
import { closing, isWord, lex, render, type Token } from "./sql.ts";

/** Postgres keywords that cannot be a bare column or table name everywhere: quoted when used. */
const RESERVED = new Set(
  `all analyse analyze and any array as asc asymmetric authorization between bigint binary bit
  boolean both case cast char character check coalesce collate collation column concurrently
  constraint create cross current_catalog current_date current_role current_schema current_time
  current_timestamp current_user dec decimal default deferrable desc distinct do else end except
  exists extract false fetch float for foreign freeze from full grant greatest group grouping having
  ilike in initially inner inout int integer intersect interval into is isnull join json lateral
  leading least left like limit localtime localtimestamp national natural nchar none normalize not
  notnull null nullif numeric offset on only or order out outer overlaps overlay placing position
  precision primary real references returning right row select session_user setof similar smallint
  some substring symmetric system_user table tablesample then time timestamp to trailing treat trim
  true union unique user using values varchar variadic verbose when where window with xmlattributes
  xmlconcat xmlelement xmlexists xmlforest xmlnamespaces xmlparse xmlpi xmlroot xmlserialize
  xmltable`.split(/\s+/),
);

/** An identifier as Postgres takes it: bare when it can be, quoted when it must be. */
export function ident(name: string): string {
  return /^[a-z_][a-z0-9_]*$/.test(name) && !RESERVED.has(name)
    ? name
    : `"${name.replace(/"/g, '""')}"`;
}

export class Untranslatable extends Error {
  override name = "Untranslatable";
}

const DATE_GLOB = "[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]";
const TIME_GLOB = "[0-2][0-9]:[0-5][0-9]";

/** A GLOB pattern as an anchored POSIX regular expression. */
export function globToRegex(glob: string): string {
  let out = "^";
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i] as string;
    if (ch === "*") out += ".*";
    else if (ch === "?") out += ".";
    else if (ch === "[") {
      const end = glob.indexOf("]", i + 2);
      if (end === -1) throw new Untranslatable(`an unclosed [ in GLOB '${glob}'`);
      out += glob.slice(i, end + 1);
      i = end;
    } else if (/[.+()|{}$^\\]/.test(ch)) out += `\\${ch}`;
    else out += ch;
  }
  return `${out}$`;
}

const T = (kind: Token["kind"], text: string): Token => ({ kind, text, value: text });
const TRUE = (): Token => T("ident", "TRUE");

/** The start of the operand that ends at `end` (a name, a literal, a call or a parenthesis). */
function operandStart(tokens: Token[], end: number): number {
  const last = tokens[end];
  if (last?.kind !== ")") return end;
  let depth = 0;
  for (let i = end; i >= 0; i--) {
    if (tokens[i]?.kind === ")") depth += 1;
    if (tokens[i]?.kind === "(") {
      depth -= 1;
      if (depth === 0)
        return tokens[i - 1]?.kind === "ident" &&
          !KEYWORDS.has((tokens[i - 1] as Token).value.toUpperCase())
          ? i - 1
          : i;
    }
  }
  throw new Error("unbalanced parentheses");
}

const KEYWORDS = new Set([
  "AND",
  "OR",
  "NOT",
  "IN",
  "IS",
  "NULL",
  "CASE",
  "WHEN",
  "THEN",
  "ELSE",
  "END",
  "BETWEEN",
  "LIKE",
  "GLOB",
  "EXISTS",
  "TRUE",
  "FALSE",
  "ESCAPE",
  "COLLATE",
  "DISTINCT",
  "FROM",
]);

/** The type of a bare column operand, when the tokens from `start` to `end` are one. */
function columnType(
  tokens: Token[],
  start: number,
  end: number,
  types: ReadonlyMap<string, PgType>,
): PgType | undefined {
  if (start !== end) return undefined;
  const t = tokens[start];
  return t && (t.kind === "ident" || t.kind === "quoted") ? types.get(t.value) : undefined;
}

/**
 * `tokens`, a SQLite expression over a table whose columns have `types`, as Postgres SQL.
 * `where` says what it is, for the message when it cannot be translated.
 */
export function translateExpression(
  tokens: Token[],
  types: ReadonlyMap<string, PgType>,
  where: string,
): string {
  let out = [...tokens];
  // Rewrites run to a fixed point; each finds one pattern and replaces it.
  for (let guard = 0; guard < 1000; guard++) {
    const next = rewriteOnce(out, types, where);
    if (!next) break;
    out = next;
  }
  for (let i = 0; i < out.length; i++) {
    const t = out[i] as Token;
    if (
      t.kind === "ident" &&
      FAILING_FUNCTIONS.has(t.value.toLowerCase()) &&
      out[i + 1]?.kind === "("
    ) {
      throw new Untranslatable(`${where}: SQLite's ${t.value}() in ${render(tokens)}`);
    }
    if (
      t.kind === "ident" &&
      (t.value.toUpperCase() === "GLOB" ||
        t.value.toUpperCase() === "REGEXP" ||
        t.value.toUpperCase() === "MATCH")
    ) {
      throw new Untranslatable(`${where}: ${t.value} in ${render(tokens)}`);
    }
  }
  // Identifiers: columns are quoted when Postgres needs it.
  return render(
    out.map((t) =>
      t.kind === "quoted" || (t.kind === "ident" && types.has(t.value))
        ? T("ident", ident(t.value))
        : t,
    ),
  );
}

const FAILING_FUNCTIONS = new Set([
  "json_extract",
  "json_each",
  "json_tree",
  "json_object",
  "json_array",
  "json_group_array",
  "json_valid",
  "json_type",
  "json_array_length",
  "strftime",
  "julianday",
  "datetime",
  "date",
  "time",
  "unixepoch",
  "printf",
  "typeof",
  "changes",
  "last_insert_rowid",
  "random",
  "randomblob",
  "hex",
  "unicode",
  "char",
  "glob",
  "like",
  "iif",
  "total",
  "group_concat",
]);

function rewriteOnce(
  tokens: Token[],
  types: ReadonlyMap<string, PgType>,
  where: string,
): Token[] | null {
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] as Token;
    const upper = t.kind === "ident" ? t.value.toUpperCase() : "";
    // A function SQLite has under another name.
    if (t.kind === "ident" && tokens[i + 1]?.kind === "(") {
      const name = t.value.toLowerCase();
      const close = closing(tokens, i + 1);
      const args = tokens.slice(i + 2, close);
      const argType = args.length === 1 ? columnType(args, 0, 0, types) : undefined;
      if (name === "ifnull")
        return [...tokens.slice(0, i), T("ident", "coalesce"), ...tokens.slice(i + 1)];
      if (name === "instr")
        return [...tokens.slice(0, i), T("ident", "strpos"), ...tokens.slice(i + 1)];
      const json = argType === "jsonb" || argType === "json";
      if (name === "json_valid") {
        // Both types refuse text that is not JSON on the way in.
        if (!json) throw new Untranslatable(`${where}: json_valid() of a column that is not jsonb`);
        return [...tokens.slice(0, i), TRUE(), ...tokens.slice(close + 1)];
      }
      if (name === "json_type" || name === "json_array_length") {
        if (!json) throw new Untranslatable(`${where}: ${name}() of a column that is not jsonb`);
        const after = tokens.slice(close + 1);
        if (
          name === "json_type" &&
          !(
            after[0]?.text === "=" &&
            after[1]?.kind === "string" &&
            ["array", "object"].includes(after[1].value)
          )
        ) {
          throw new Untranslatable(
            `${where}: json_type() compared with something other than 'array' or 'object'`,
          );
        }
        return [
          ...tokens.slice(0, i),
          T(
            "ident",
            argType === "json"
              ? name === "json_type"
                ? "json_typeof"
                : "json_array_length"
              : name === "json_type"
                ? "jsonb_typeof"
                : "jsonb_array_length",
          ),
          ...tokens.slice(i + 1),
        ];
      }
      if (name === "length" && json) {
        // A size limit on stored JSON holds its text.
        return [
          ...tokens.slice(0, i + 2),
          T("ident", "CAST"),
          T("(", "("),
          ...args,
          T("ident", "AS"),
          T("ident", "text"),
          T(")", ")"),
          ...tokens.slice(close),
        ];
      }
      if (
        name === "length" &&
        (argType === "date" || argType === "time" || argType === "timestamptz")
      ) {
        // length() of a typed date or time stood for its shape, which the type now holds: the
        // comparison it is in is true.
        const op = tokens[close + 1];
        const value = tokens[close + 2];
        if (op?.kind === "op" && value?.kind === "number")
          return [...tokens.slice(0, i), TRUE(), ...tokens.slice(close + 3)];
        throw new Untranslatable(`${where}: length() of a ${argType}`);
      }
    }
    // x IN (0, 1) of a flag is what the boolean type is.
    if (upper === "IN" && tokens[i + 1]?.kind === "(") {
      const close = closing(tokens, i + 1);
      const list = render(tokens.slice(i + 2, close));
      const start = operandStart(tokens, i - 1);
      const type = columnType(tokens, start, i - 1, types);
      if (type === "boolean" && (list === "0, 1" || list === "1, 0")) {
        return [...tokens.slice(0, start), TRUE(), ...tokens.slice(close + 1)];
      }
      if (type === "boolean") throw new Untranslatable(`${where}: a flag IN (${list})`);
    }
    // A flag compared with 0 or 1.
    if (
      t.kind === "op" &&
      ["=", "==", "!=", "<>"].includes(t.text) &&
      tokens[i + 1]?.kind === "number" &&
      (tokens[i + 1]?.text === "0" || tokens[i + 1]?.text === "1")
    ) {
      const start = operandStart(tokens, i - 1);
      if (columnType(tokens, start, i - 1, types) === "boolean") {
        const truthy = (t.text === "=" || t.text === "==") === (tokens[i + 1]?.text === "1");
        const operand = tokens.slice(start, i);
        const replacement = truthy
          ? [T("(", "("), ...operand, T(")", ")")]
          : [T("(", "("), T("ident", "NOT"), ...operand, T(")", ")")];
        return [...tokens.slice(0, start), ...replacement, ...tokens.slice(i + 2)];
      }
    }
    if (t.kind === "op" && t.text === "==")
      return [...tokens.slice(0, i), T("op", "="), ...tokens.slice(i + 1)];
    // x [NOT] GLOB 'pattern'
    if (upper === "GLOB") {
      const negated = isWord(tokens[i - 1], "NOT");
      const operandEnd = negated ? i - 2 : i - 1;
      const start = operandStart(tokens, operandEnd);
      const pattern = tokens[i + 1];
      if (pattern?.kind !== "string")
        throw new Untranslatable(`${where}: GLOB of something other than a literal`);
      const type = columnType(tokens, start, operandEnd, types);
      if (
        !negated &&
        ((type === "date" && pattern.value === DATE_GLOB) ||
          (type === "time" && pattern.value === TIME_GLOB))
      ) {
        return [...tokens.slice(0, start), TRUE(), ...tokens.slice(i + 2)];
      }
      if (type && type !== "text") throw new Untranslatable(`${where}: GLOB of a ${type}`);
      const regex = globToRegex(pattern.value);
      return [
        ...tokens.slice(0, start),
        ...tokens.slice(start, operandEnd + 1),
        T("op", negated ? "!~" : "~"),
        T("string", `'${regex.replace(/'/g, "''")}'`),
        ...tokens.slice(i + 2),
      ];
    }
    // SQLite's LIKE is blind to ASCII case; Postgres's ILIKE is the same test.
    if (upper === "LIKE")
      return [...tokens.slice(0, i), T("ident", "ILIKE"), ...tokens.slice(i + 1)];
    // a IS b and a IS NOT b compare values with NULL equal to NULL.
    if (upper === "IS") {
      const negated = isWord(tokens[i + 1], "NOT");
      const next = tokens[negated ? i + 2 : i + 1];
      if (
        next &&
        !isWord(next, "NULL") &&
        !isWord(next, "TRUE") &&
        !isWord(next, "FALSE") &&
        !isWord(next, "DISTINCT")
      ) {
        const words = negated ? ["IS", "DISTINCT", "FROM"] : ["IS", "NOT", "DISTINCT", "FROM"];
        return [
          ...tokens.slice(0, i),
          ...words.map((w) => T("ident", w)),
          ...tokens.slice(negated ? i + 2 : i + 1),
        ];
      }
    }
  }
  return null;
}

/** A check is dropped when the type now says all of it. */
export function isAlwaysTrue(sql: string): boolean {
  let s = sql.trim();
  for (;;) {
    const before = s;
    s = s
      .replace(/\(\s*TRUE\s*\)/g, "TRUE")
      .replace(/TRUE AND TRUE/g, "TRUE")
      .replace(/("?[a-z_]+"?) IS NULL OR TRUE/g, "TRUE")
      .replace(/^\((.*)\)$/, (m, inner: string) => (balanced(inner) ? inner : m));
    if (s === before) break;
  }
  return s === "TRUE";
}

function balanced(s: string): boolean {
  let depth = 0;
  for (const ch of s) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

/** A column's DEFAULT as Postgres takes it for its type. */
export function translateDefault(tokens: Token[], type: PgType, where: string): string {
  const text = render(tokens);
  const only = tokens.length === 1 ? tokens[0] : undefined;
  if (type === "boolean") {
    if (text === "0") return "false";
    if (text === "1") return "true";
    throw new Untranslatable(`${where}: a flag's default ${text}`);
  }
  if (type === "jsonb" || type === "json") {
    if (only?.kind === "string") {
      try {
        JSON.parse(only.value);
      } catch {
        throw new Untranslatable(`${where}: a JSON default that is not JSON: ${text}`);
      }
      return `${only.text}::${type}`;
    }
    throw new Untranslatable(`${where}: a JSON default ${text}`);
  }
  if (type === "bigint" || type === "double precision") {
    if (/^-?\d+(\.\d+)?$/.test(text.replace(/\s/g, ""))) return text.replace(/\s/g, "");
    throw new Untranslatable(`${where}: a number's default ${text}`);
  }
  if (type === "text") {
    if (only?.kind === "string" || only?.kind === "number")
      return only.text.startsWith("'") ? only.text : `'${only.text}'`;
    throw new Untranslatable(`${where}: a text default ${text}`);
  }
  if (type === "timestamptz" && isWord(only, "CURRENT_TIMESTAMP")) return "CURRENT_TIMESTAMP";
  throw new Untranslatable(`${where}: a ${type} default ${text}`);
}

/** Re-exported for the generator. */
export { lex };
