// A small lexer and parser for the SQLite DDL that sqlite_master holds (stage 67 step 3): enough
// to take a CREATE TABLE apart into columns and constraints, and to hand an expression (a check, a
// default, an index's columns or WHERE) to the translator as tokens.

export type TokenKind =
  | "ident"
  | "quoted"
  | "string"
  | "number"
  | "op"
  | "("
  | ")"
  | ","
  | "blob"
  | "comment";

export interface Token {
  kind: TokenKind;
  /** The source text, exactly. */
  text: string;
  /** For identifiers (bare or quoted): the name; for strings: the value. */
  value: string;
}

const OPS = ["||", "<=", ">=", "<>", "!=", "==", "<<", ">>", "->>", "->"];

/** The tokens of `sql`, without whitespace, and without comments unless asked for. */
export function lex(sql: string, options: { comments?: boolean } = {}): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i] as string;
    const next = sql[i + 1];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === "-" && next === "-") {
      const end = sql.indexOf("\n", i);
      const stop = end === -1 ? sql.length : end + 1;
      if (options.comments)
        out.push({
          kind: "comment",
          text: sql.slice(i, stop),
          value: sql.slice(i + 2, stop).trim(),
        });
      i = stop;
      continue;
    }
    if (ch === "/" && next === "*") {
      const end = sql.indexOf("*/", i + 2);
      const stop = end === -1 ? sql.length : end + 2;
      if (options.comments)
        out.push({
          kind: "comment",
          text: sql.slice(i, stop),
          value: sql.slice(i + 2, stop - 2).trim(),
        });
      i = stop;
      continue;
    }
    if ((ch === "x" || ch === "X") && next === "'") {
      const end = sql.indexOf("'", i + 2);
      out.push({ kind: "blob", text: sql.slice(i, end + 1), value: sql.slice(i + 2, end) });
      i = end + 1;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`" || ch === "[") {
      const close = ch === "[" ? "]" : ch;
      let j = i + 1;
      let value = "";
      while (j < sql.length) {
        if (sql[j] === close) {
          if (close !== "]" && sql[j + 1] === close) {
            value += close;
            j += 2;
            continue;
          }
          break;
        }
        value += sql[j];
        j += 1;
      }
      const text = sql.slice(i, j + 1);
      out.push({ kind: ch === "'" ? "string" : "quoted", text, value });
      i = j + 1;
      continue;
    }
    const num = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(sql.slice(i));
    if (num && !/[A-Za-z_]/.test(sql[i - 1] ?? "")) {
      out.push({ kind: "number", text: num[0], value: num[0] });
      i += num[0].length;
      continue;
    }
    const word = /^[A-Za-z_][A-Za-z0-9_$]*/.exec(sql.slice(i));
    if (word) {
      out.push({ kind: "ident", text: word[0], value: word[0] });
      i += word[0].length;
      continue;
    }
    if (ch === "(" || ch === ")" || ch === ",") {
      out.push({ kind: ch, text: ch, value: ch });
      i += 1;
      continue;
    }
    const op = OPS.find((o) => sql.startsWith(o, i));
    if (op) {
      out.push({ kind: "op", text: op, value: op });
      i += op.length;
      continue;
    }
    out.push({ kind: "op", text: ch, value: ch });
    i += 1;
  }
  return out;
}

/** Is `token` the keyword `word` (case-blind, bare)? */
export function isWord(token: Token | undefined, word: string): boolean {
  return token?.kind === "ident" && token.value.toUpperCase() === word;
}

/** The index of the ")" that closes the "(" at `open`. */
export function closing(tokens: Token[], open: number): number {
  let depth = 0;
  for (let i = open; i < tokens.length; i++) {
    const kind = tokens[i]?.kind;
    if (kind === "(") depth += 1;
    else if (kind === ")") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  throw new Error("unbalanced parentheses");
}

/** `tokens` split at the commas not inside parentheses. */
export function splitTop(tokens: Token[]): Token[][] {
  const parts: Token[][] = [[]];
  let depth = 0;
  for (const token of tokens) {
    if (token.kind === "(") depth += 1;
    if (token.kind === ")") depth -= 1;
    if (token.kind === "," && depth === 0) parts.push([]);
    else parts.at(-1)?.push(token);
  }
  return parts.filter((part) => part.length > 0);
}

/** Tokens back to SQL text, spaced plainly. */
export function render(tokens: Token[]): string {
  let out = "";
  let prev: Token | undefined;
  for (const token of tokens) {
    const glue =
      prev === undefined ||
      prev.kind === "(" ||
      token.kind === ")" ||
      token.kind === "," ||
      (token.kind === "(" &&
        prev.kind === "ident" &&
        !KEYWORDS_BEFORE_PAREN.has(prev.value.toUpperCase()));
    out += (glue ? "" : " ") + token.text;
    prev = token;
  }
  return out;
}

const KEYWORDS_BEFORE_PAREN = new Set([
  "IN",
  "AND",
  "OR",
  "NOT",
  "CHECK",
  "WHEN",
  "THEN",
  "ELSE",
  "AS",
  "EXISTS",
  "IS",
]);

export interface ColumnDef {
  name: string;
  /** The declared type as written ("" when none). */
  declared: string;
  notNull: boolean;
  primaryKey: boolean;
  /** PRIMARY KEY AUTOINCREMENT, or an INTEGER PRIMARY KEY (a rowid alias). */
  rowid: boolean;
  autoincrement: boolean;
  unique: boolean;
  /** The default's tokens. */
  default?: Token[];
  /** Each CHECK's expression tokens. */
  checks: Token[][];
  /** Each CHECK's name, when its `CONSTRAINT name` gave one (the same index as `checks`). */
  checkNames: (string | undefined)[];
  /** REFERENCES table (columns) and its actions, as tokens after REFERENCES. */
  references?: Token[];
  collate?: string;
  /** The comment written just before the column, in the CREATE TABLE or before its ALTER TABLE. */
  comment: string;
}

export interface TableConstraint {
  kind: "primary" | "unique" | "check" | "foreign";
  name?: string;
  /** For primary and unique: the columns; for foreign: the local columns. */
  columns: string[];
  /** For check: the expression; for foreign: the tokens after REFERENCES. */
  tokens: Token[];
}

export interface TableDef {
  name: string;
  columns: ColumnDef[];
  constraints: TableConstraint[];
  withoutRowid: boolean;
}

const COLUMN_STOP = new Set([
  "CONSTRAINT",
  "PRIMARY",
  "NOT",
  "NULL",
  "UNIQUE",
  "CHECK",
  "DEFAULT",
  "COLLATE",
  "REFERENCES",
  "GENERATED",
  "AS",
]);

function nameList(tokens: Token[]): string[] {
  return splitTop(tokens).map((part) => {
    const first = part[0];
    if (!first) throw new Error("empty column in a list");
    return first.value;
  });
}

/** CREATE TABLE `sql` (as sqlite_master holds it) taken apart. */
export function parseCreateTable(sql: string): TableDef {
  const tokens = lex(sql, { comments: true }).filter(
    (t, k, all) => t.kind !== "comment" || all.slice(0, k).some((x) => x.kind === "("),
  );
  let i = 0;
  const expect = (word: string) => {
    if (!isWord(tokens[i], word)) throw new Error(`expected ${word} in ${sql.slice(0, 80)}`);
    i += 1;
  };
  expect("CREATE");
  expect("TABLE");
  if (isWord(tokens[i], "IF")) i += 3;
  const name = tokens[i]?.value ?? "";
  i += 1;
  if (tokens[i]?.kind !== "(") throw new Error(`no column list in ${name}`);
  const close = closing(tokens, i);
  const body = splitTop(tokens.slice(i + 1, close));
  const tail = tokens.slice(close + 1);
  const withoutRowid = tail.some((t) => isWord(t, "ROWID"));
  const columns: ColumnDef[] = [];
  const constraints: TableConstraint[] = [];
  for (const withComments of body) {
    const comment = withComments
      .filter((t) => t.kind === "comment")
      .map((t) => t.value)
      .join(" ");
    const part = withComments.filter((t) => t.kind !== "comment");
    if (part.length === 0) continue;
    let j = 0;
    let constraintName: string | undefined;
    if (isWord(part[0], "CONSTRAINT")) {
      constraintName = part[1]?.value;
      j = 2;
    }
    const head = part[j];
    if (
      isWord(head, "PRIMARY") ||
      isWord(head, "UNIQUE") ||
      isWord(head, "CHECK") ||
      isWord(head, "FOREIGN")
    ) {
      const kind = isWord(head, "PRIMARY")
        ? "primary"
        : isWord(head, "UNIQUE")
          ? "unique"
          : isWord(head, "CHECK")
            ? "check"
            : "foreign";
      const open = part.findIndex((t, k) => k >= j && t.kind === "(");
      const end = closing(part, open);
      const inner = part.slice(open + 1, end);
      if (kind === "check")
        constraints.push({ kind, name: constraintName, columns: [], tokens: inner });
      else if (kind === "foreign") {
        const ref = part.findIndex((t) => isWord(t, "REFERENCES"));
        constraints.push({
          kind,
          name: constraintName,
          columns: nameList(inner),
          tokens: part.slice(ref + 1),
        });
      } else {
        const rest = part.slice(end + 1);
        if (rest.some((t) => isWord(t, "CONFLICT")))
          throw new Error(`ON CONFLICT in a constraint of ${name}`);
        constraints.push({
          kind,
          name: constraintName,
          columns: nameList(inner).map(stripOrder),
          tokens: [],
        });
      }
      continue;
    }
    columns.push({ ...parseColumn(name, part), comment });
  }
  return { name, columns, constraints, withoutRowid };
}

function stripOrder(name: string): string {
  return name;
}

function parseColumn(table: string, part: Token[]): Omit<ColumnDef, "comment"> {
  const column: Omit<ColumnDef, "comment"> = {
    name: part[0]?.value ?? "",
    declared: "",
    notNull: false,
    primaryKey: false,
    rowid: false,
    autoincrement: false,
    unique: false,
    checks: [],
    checkNames: [],
  };
  let constraintName: string | undefined;
  let j = 1;
  const typeWords: string[] = [];
  while (
    j < part.length &&
    !(part[j]?.kind === "ident" && COLUMN_STOP.has((part[j] as Token).value.toUpperCase()))
  ) {
    const t = part[j] as Token;
    if (t.kind === "(") {
      const end = closing(part, j);
      typeWords.push(
        part
          .slice(j, end + 1)
          .map((x) => x.text)
          .join(""),
      );
      j = end + 1;
      continue;
    }
    typeWords.push(t.text);
    j += 1;
  }
  column.declared = typeWords.join(" ");
  while (j < part.length) {
    const t = part[j] as Token;
    const word = t.kind === "ident" ? t.value.toUpperCase() : "";
    if (word === "CONSTRAINT") {
      constraintName = part[j + 1]?.value;
      j += 2;
    } else if (word === "PRIMARY") {
      column.primaryKey = true;
      j += 2;
      if (isWord(part[j], "ASC") || isWord(part[j], "DESC")) j += 1;
      if (isWord(part[j], "AUTOINCREMENT")) {
        column.autoincrement = true;
        j += 1;
      }
    } else if (word === "NOT") {
      column.notNull = true;
      j += 2;
    } else if (word === "NULL") {
      j += 1;
    } else if (word === "UNIQUE") {
      column.unique = true;
      j += 1;
    } else if (word === "CHECK") {
      const end = closing(part, j + 1);
      column.checks.push(part.slice(j + 2, end));
      column.checkNames.push(constraintName);
      j = end + 1;
    } else if (word === "DEFAULT") {
      const v = part[j + 1] as Token;
      if (v.kind === "(") {
        const end = closing(part, j + 1);
        column.default = part.slice(j + 1, end + 1);
        j = end + 1;
      } else if (v.kind === "op" && (v.text === "-" || v.text === "+")) {
        column.default = part.slice(j + 1, j + 3);
        j += 3;
      } else {
        column.default = [v];
        j += 2;
      }
    } else if (word === "COLLATE") {
      column.collate = part[j + 1]?.value;
      j += 2;
    } else if (word === "REFERENCES") {
      let end = j + 1;
      while (
        end < part.length &&
        !(
          part[end]?.kind === "ident" &&
          ["CHECK", "DEFAULT", "NOT", "UNIQUE", "COLLATE", "CONSTRAINT"].includes(
            (part[end] as Token).value.toUpperCase(),
          ) &&
          !isWord(part[end - 1], "SET") &&
          !isWord(part[end - 1], "ON")
        )
      )
        end += 1;
      column.references = part.slice(j + 1, end);
      j = end;
    } else if (word === "ON" && isWord(part[j + 1], "CONFLICT")) {
      throw new Error(`ON CONFLICT on ${table}.${column.name}`);
    } else {
      throw new Error(`cannot read ${table}.${column.name} at ${render(part.slice(j))}`);
    }
    // A name belongs to the clause right after it.
    if (word !== "CONSTRAINT") constraintName = undefined;
  }
  column.rowid = column.primaryKey && column.declared.toUpperCase() === "INTEGER";
  return column;
}
