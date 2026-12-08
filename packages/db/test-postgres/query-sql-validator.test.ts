// Query SQL's validator on Postgres (stage 67 step 8, ADR 0020): it lexes as Postgres does and
// refuses, failing closed, anything that is not one SELECT over the client's rec_* views with the
// allowed functions. Every case below is refused for its own reason; the database refuses most of
// them again on its own (query-sql.test.ts), which is the point of having both.
import { describe, expect, it } from "vitest";
import {
  inlineParameters,
  literal,
  QuerySqlRefused,
  tokenize,
  validateQuerySql,
} from "../src/query-sql.ts";

const VIEWS = new Set(["rec_person", "rec_task", "rec_activity", "rec_user", "rec_x_deals_deal"]);
const check = (sql: string) => validateQuerySql(sql, VIEWS);
const refusal = (sql: string): string => {
  try {
    check(sql);
  } catch (error) {
    if (error instanceof QuerySqlRefused) return error.reason;
    throw error;
  }
  throw new Error(`not refused: ${sql}`);
};

describe("the lexer", () => {
  it("reads strings, quoted names, comments, parameters and operators as Postgres does", () => {
    const tokens = tokenize(
      'SELECT \'it\'\'s\' AS "Odd ""name""", $2 /* a /* nested */ comment */ -- line\n ->> x',
    );
    expect(tokens.map((t) => [t.kind, t.kind === "quoted" ? t.value : t.text])).toEqual([
      ["word", "SELECT"],
      ["string", "'it''s'"],
      ["word", "AS"],
      ["quoted", 'Odd "name"'],
      ["op", ","],
      ["param", "$2"],
      ["comment", "/* a /* nested */ comment */"],
      ["comment", "-- line"],
      ["op", "->>"],
      ["word", "x"],
    ]);
  });

  it("cuts an operator as Postgres does: at a comment, and without a trailing sign", () => {
    expect(tokenize("a<-1").map((t) => t.text)).toEqual(["a", "<", "-", "1"]);
    expect(tokenize("a<--b").map((t) => t.text)).toEqual(["a", "<", "--b"]);
    expect(tokenize("a!=-1").map((t) => t.text)).toEqual(["a", "!=-", "1"]);
  });

  it("treats a non-ASCII space as part of a name, as Postgres does", () => {
    expect(tokenize("a\u{a0}b").map((t) => t.text)).toEqual(["a\u{a0}b"]);
  });
});

describe("the validator allows", () => {
  const allowed = [
    "SELECT count(*) AS n FROM rec_person",
    "select id, display_name from rec_person where created_at >= $1 and created_at < $2;",
    "SELECT date_trunc('month', created_at) AS month, count(*) FROM rec_person GROUP BY 1 ORDER BY 1",
    "SELECT extract(month FROM created_at) AS m, to_char(created_at, 'YYYY-MM') FROM rec_person",
    "SELECT CAST(created_at AS date) AS day, CAST(1.5 AS numeric(10, 2)) FROM rec_person",
    "SELECT CAST(created_at AS timestamp with time zone) FROM rec_person",
    "SELECT now() - interval '14 days', date '2026-12-08', timestamptz '2026-12-08T00:00:00Z'",
    "SELECT created_at AT TIME ZONE 'Australia/Sydney' FROM rec_person",
    "SELECT substring(display_name from 1 for 3), trim(both ' ' from display_name) FROM rec_person",
    "SELECT p.id FROM rec_person p WHERE p.owner_id IS NOT DISTINCT FROM $1",
    "WITH recent AS (SELECT id FROM rec_person WHERE created_at > now() - interval '7 days') SELECT count(*) FROM recent",
    "WITH a(x) AS (SELECT 1), b AS MATERIALIZED (SELECT x FROM a) SELECT x FROM b",
    "SELECT e.value AS email FROM rec_person p, jsonb_array_elements_text(p.social_profiles) AS e(value)",
    "SELECT n FROM generate_series(1, 3) WITH ORDINALITY AS g(n, i)",
    "SELECT p.id, t.n FROM rec_person p LEFT JOIN LATERAL (SELECT count(*) AS n FROM rec_task t WHERE t.assignee_id = p.owner_id) t ON true",
    "SELECT count(*) FILTER (WHERE status = 'open') AS open, row_number() OVER (PARTITION BY status ORDER BY due_at) FROM rec_task GROUP BY status, due_at",
    "SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY due_at) FROM rec_task",
    "SELECT status, count(*) FROM rec_task GROUP BY ROLLUP (status)",
    "SELECT CASE WHEN d.value > 100 THEN 'big' ELSE 'small' END, coalesce(d.value, 0) FROM rec_x_deals_deal d",
    "SELECT p.social_profiles -> 0 ->> 'url', p.social_profiles @> '[]' FROM rec_person AS p(id)",
    "SELECT * FROM (rec_person p JOIN rec_task t ON t.assignee_id = p.owner_id)",
    'SELECT "display_name" FROM "rec_person"',
    "SELECT id FROM rec_person UNION ALL SELECT id FROM rec_task ORDER BY id LIMIT 10 OFFSET 5",
  ];
  for (const sql of allowed) {
    it(sql, () => {
      expect(() => check(sql)).not.toThrow();
    });
  }

  it("says which views it reads and how many parameters it takes", () => {
    const checked = check(
      "SELECT 1 FROM rec_person p JOIN rec_task t ON true WHERE p.id = $2 -- and $9 in a comment\n;",
    );
    expect(checked.views).toEqual(["rec_person", "rec_task"]);
    expect(checked.parameterCount).toBe(2);
    expect(checked.sql.endsWith("p.id = $2")).toBe(true);
  });
});

describe("the validator refuses", () => {
  const refused: [string, RegExp][] = [
    // More than one statement, or not a SELECT.
    ["SELECT 1; SELECT 2", /one statement/],
    ["SELECT 1; RESET ROLE", /one statement/],
    ["RESET ROLE", /only a SELECT/],
    ["SET ROLE postgres", /only a SELECT/],
    ["SHOW search_path", /only a SELECT/],
    ["VALUES (1)", /only a SELECT/],
    ["TABLE rec_person", /only a SELECT/],
    ["COPY (SELECT 1) TO STDOUT", /only a SELECT/],
    ["DO $$ BEGIN END $$", /only a SELECT|dollar/],
    ["EXPLAIN ANALYZE SELECT 1", /only a SELECT/],
    // Tables that are not the client's rec_* views.
    ["SELECT * FROM core_person", /core_person is not readable/],
    ["SELECT * FROM rec_person, core_person", /core_person is not readable/],
    ["SELECT * FROM rec_person JOIN x_deals_deal ON true", /x_deals_deal is not readable/],
    ["SELECT * FROM rec_nope", /no view named rec_nope/],
    ["SELECT * FROM people", /people is not readable/],
    ["SELECT * FROM (people JOIN rec_person ON true)", /people is not readable/],
    ["SELECT * FROM (TABLE core_person) t", /TABLE is not allowed|core_person/],
    ["SELECT * FROM ONLY rec_person", /ONLY is not allowed/],
    ["SELECT * FROM rec_person TABLESAMPLE SYSTEM (10)", /TABLESAMPLE is not allowed/],
    ["SELECT (SELECT 1 FROM core_settings)", /core_settings is not readable/],
    ["SELECT ARRAY(SELECT name FROM core_user)", /core_user is not readable/],
    // Another schema, a catalogue, the registry: qualified or not, quoted or not.
    ["SELECT * FROM c_other.rec_person", /schema-qualified/],
    ['SELECT * FROM "c_other"."rec_person"', /schema-qualified/],
    ["SELECT c_other.rec_person.id FROM rec_person", /schema-qualified/],
    ["SELECT * FROM pg_catalog.pg_authid", /pg_catalog is not readable/],
    ["SELECT * FROM pg_authid", /pg_authid is not readable/],
    ['SELECT * FROM "pg_authid"', /pg_authid is not readable/],
    ["SELECT * FROM PG_NAMESPACE", /pg_namespace is not readable/],
    ["SELECT * FROM information_schema.tables", /information_schema is not readable/],
    ["SELECT * FROM registry.registry_clients", /registry is not readable/],
    ["SELECT * FROM rec_person, LATERAL core_person", /core_person is not readable/],
    ["SELECT * FROM generate_series(1, 2), pg_class", /pg_class is not readable/],
    // Functions off the list, however they are written.
    ["SELECT set_config('role', 'none', true)", /set_config\(\) is not allowed/],
    ["SELECT SET_CONFIG('role', 'none', true)", /set_config\(\) is not allowed/],
    ["SELECT \"set_config\"('role', 'none', true)", /"set_config"\(\) is not allowed/],
    ["SELECT pg_catalog.set_config('role', 'none', true)", /pg_catalog is not readable/],
    ["SELECT c_other.lower('x')", /schema-qualified/],
    ["SELECT query_to_xml('select 1', true, false, '')", /query_to_xml\(\) is not allowed/],
    ["SELECT table_to_xml('core_person', true, false, '')", /table_to_xml\(\) is not allowed/],
    ["SELECT ts_stat('select 1')", /ts_stat\(\) is not allowed/],
    ["SELECT pg_sleep(10)", /pg_sleep is not readable/],
    ["SELECT pg_advisory_lock(1)", /pg_advisory_lock is not readable/],
    ["SELECT current_setting('search_path')", /current_setting\(\) is not allowed/],
    ["SELECT lo_import('/etc/passwd')", /lo_import\(\) is not allowed/],
    ["SELECT txid_current()", /txid_current\(\) is not allowed/],
    ["SELECT nextval('s')", /nextval\(\) is not allowed/],
    ["SELECT dblink('x', 'select 1')", /dblink\(\) is not allowed/],
    // SQLite's functions, with what to write instead.
    [
      "SELECT strftime('%Y-%m', created_at) FROM rec_person",
      /strftime\(\) is not allowed: on Postgres, use to_char/,
    ],
    ["SELECT date(created_at, '-14 days') FROM rec_person", /date\(\) is not allowed: on Postgres/],
    ["SELECT printf('%02d', 1)", /printf\(\) is not allowed: on Postgres, use format/],
    [
      "SELECT json_extract(x, '$.a') FROM rec_person",
      /json_extract\(\) is not allowed: on Postgres/,
    ],
    ["SELECT * FROM json_each('{}')", /json_each\(\) cannot be read as a table/],
    ["SELECT * FROM cos_query('select 1') AS t(a int)", /cos_query is not readable/],
    // A CTE or an alias named like a function does not make the function callable.
    [
      "WITH set_config(a) AS (SELECT 1) SELECT set_config('role', 'none', true)",
      /set_config\(\) is not allowed/,
    ],
    ["SELECT * FROM rec_person set_config('role', 'none', true)", /column list holds names only/],
    // Strings and casts that are their own syntax.
    ["SELECT $$x$$", /dollar-quoted/],
    ["SELECT $tag$x$tag$", /dollar-quoted/],
    ["SELECT E'\\x41'", /E'…' strings/],
    ["SELECT U&'\\0041'", /U&/],
    ["SELECT x'41'", /X'…' strings/],
    ["SELECT b'1'", /B'…' strings/],
    ["SELECT N'x'", /N'…' strings/],
    ["SELECT 1::text", /::/],
    ["SELECT CAST('pg_authid' AS regclass)", /CAST to regclass/],
    ["SELECT regclass 'pg_authid'", /regclass '…' is not allowed/],
    ["SELECT xml '<a/>'", /xml '…' is not allowed/],
    // Writes, locks, settings, the session, recursion.
    ["SELECT * FROM rec_person FOR UPDATE", /UPDATE is not allowed/],
    ["SELECT * FROM rec_person FOR SHARE", /SHARE is not allowed/],
    ["SELECT * FROM rec_person FOR KEY SHARE SKIP LOCKED", /SHARE is not allowed/],
    ["SELECT * INTO t FROM rec_person", /INTO is not allowed/],
    ["WITH d AS (DELETE FROM rec_person RETURNING *) SELECT * FROM d", /DELETE is not allowed/],
    [
      "WITH RECURSIVE r(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM r) SELECT n FROM r",
      /RECURSIVE is not allowed/,
    ],
    ["SELECT current_user", /CURRENT_USER is not allowed/],
    ["SELECT session_user", /SESSION_USER is not allowed/],
    ["SELECT user", /USER is not allowed/],
    ["SELECT current_schema", /CURRENT_SCHEMA is not allowed/],
    // Operators and parameters it does not know.
    ["SELECT 1 => 2", /operator => is not allowed/],
    ["SELECT 1 & 2", /operator & is not allowed/],
    ["SELECT id FROM rec_person WHERE id = :id", /operator : is not allowed/],
    ["SELECT $0", /no parameter \$0/],
    ["SELECT $101", /no parameter \$101/],
    ["SELECT $1abc", /parameter runs into a name/],
    // Lexing it cannot do the way Postgres would.
    ["SELECT 1 /* unclosed", /unterminated comment/],
    ["SELECT 1 /* a /* b */ FROM core_person", /unterminated comment/],
    ["SELECT 'unclosed", /unterminated string/],
    ['SELECT ""', /empty quoted name/],
    ["SELECT 1abc", /number runs into a name/],
    ["SELECT \\x", /unexpected character/],
    [`SELECT ${"a".repeat(64)} FROM rec_person`, /too long/],
    ["SELECT (1", /unbalanced parentheses/],
    ["SELECT 1)", /unbalanced parentheses/],
    ["", /empty/],
  ];
  for (const [sql, reason] of refused) {
    it(sql || "(nothing)", () => {
      expect(refusal(sql)).toMatch(reason);
    });
  }

  it("a query over the length limit", () => {
    expect(refusal(`SELECT 1 ${" ".repeat(20_000)}`)).toMatch(/too long/);
  });
});

describe("parameters", () => {
  it("are written in as literals, each where its $n is, never inside a string or a comment", () => {
    const checked = check(
      "SELECT id FROM rec_person WHERE display_name = $1 AND '$1' <> $2 /* $1 */ AND owner_id IS NOT DISTINCT FROM $3 AND $4",
    );
    expect(inlineParameters(checked, ["O'Brien", -2.5, null, true])).toBe(
      "SELECT id FROM rec_person WHERE display_name = 'O''Brien' AND '$1' <> (-2.5) /* $1 */ AND owner_id IS NOT DISTINCT FROM NULL AND true",
    );
  });

  it("must be as many as the query takes", () => {
    const checked = check("SELECT $1, $2");
    expect(() => inlineParameters(checked, ["a"])).toThrow(QuerySqlRefused);
  });

  it("refuse a value Postgres could not take as written", () => {
    expect(() => literal(Number.NaN)).toThrow(QuerySqlRefused);
    expect(() => literal(Number.POSITIVE_INFINITY)).toThrow(QuerySqlRefused);
    expect(() => literal("a\x00b")).toThrow(QuerySqlRefused);
    expect(literal("back\\slash")).toBe("'back\\slash'");
  });
});
