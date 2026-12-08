// Stage 65 step 4 (ADR 0923), the file source's bounds on D1: 1,000 statements an invocation, 100
// bound parameters a statement, 5 terms a compound SELECT, 100 result columns. The local runtime
// enforces none of them, so this counts them, for the dry run and the load of a members list at
// two sizes: 3,000 rows (800 members, 300 of them linked) and the largest file the source takes,
// 20,000 rows, every one a member with a membership and every one linking to a Person (the most
// writes a valid file can make). A load is one batch (one transaction); its statements grow with
// the rows by at most one per 100, and the largest file stays under the bound. A file naming more
// than the source takes is refused before anything is planned.
import { env } from "cloudflare:workers";
import { createCrmDb } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName } from "../src/index.ts";
import { MAX_PLAN_STATEMENTS } from "../src/outside/ingest.ts";
import { runOutsideListsDue } from "../src/outside/notices.ts";
import { dialect, meterDatabase, rawSql } from "./database.ts";
import { meterD1 } from "./database-meter.ts";
import { context, createUser, unique } from "./helpers.ts";

let maxColumns = 0;
let maxParamBytes = 0;
const encoder = new TextEncoder();

/**
 * D1's own limits on a result's columns and a bound value's size, counted on the D1 run only (a
 * Postgres result and value have no such limit): env.DB with the columns of each result's first
 * row and the bytes of each bound string.
 */
function d1Limits(binding: D1Database): D1Database {
  return new Proxy(binding, {
    get(target, prop) {
      if (prop === "prepare") {
        return (query: string) => {
          const wrap = (stmt: D1PreparedStatement): D1PreparedStatement =>
            new Proxy(stmt, {
              get(s, p) {
                if (p === "bind") {
                  return (...args: unknown[]) => {
                    for (const a of args) {
                      if (typeof a === "string") {
                        maxParamBytes = Math.max(maxParamBytes, encoder.encode(a).length);
                      }
                    }
                    return wrap(s.bind(...args));
                  };
                }
                if (p === "all" || p === "run" || p === "first" || p === "raw") {
                  return async (...args: unknown[]) => {
                    const out = await (s[p] as (...a: unknown[]) => Promise<unknown>)(...args);
                    const first = (out as { results?: unknown[] })?.results?.[0];
                    if (first && typeof first === "object" && !Array.isArray(first)) {
                      maxColumns = Math.max(maxColumns, Object.keys(first).length);
                    }
                    return out;
                  };
                }
                const value = Reflect.get(s, p);
                return typeof value === "function" ? value.bind(s) : value;
              },
            });
          return wrap(target.prepare(query));
        };
      }
      const value = Reflect.get(target, prop);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

/** The meter (test/database.ts): statements and the values each binds, the same on both runs. */
const meter = dialect === "d1" ? meterD1(d1Limits(env.DB), createCrmDb) : meterDatabase();
const db = meter.db;
const maxParams = () => Math.max(0, ...meter.bound);
/** The most UNION / INTERSECT / EXCEPT terms in one statement (a recursive CTE's own is one). */
const compound = () =>
  Math.max(
    0,
    ...meter.log.map((s) => (s.sql.match(/\b(UNION|INTERSECT|EXCEPT)\b/gi) ?? []).length + 1),
  );
/** The longest statement's text, in bytes. */
const maxSql = () => Math.max(0, ...meter.log.map((s) => encoder.encode(s.sql).length));
const NOW = "2026-11-24T09:00:00.000Z";

function reset() {
  meter.reset();
  maxColumns = 0;
  maxParamBytes = 0;
}

function b64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(s);
}

/** Persons `0 … n-1` with the addresses `p<i>@<tag>.example.com`, written straight in. */
async function persons(tag: string, n: number) {
  const series = `WITH RECURSIVE s(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM s WHERE i < ${n - 1})`;
  await rawSql.run(
    `${series} INSERT INTO core_person (id, display_name, created_at, updated_at) SELECT 'per_' || ?1 || '_' || i, 'Bound ' || i, ?2, ?2 FROM s`,
    tag,
    NOW,
  );
  await rawSql.run(
    `${series} INSERT INTO core_person_emails (id, person_id, email, is_primary, position, created_at) SELECT 'eml_' || ?1 || '_' || i, 'per_' || ?1 || '_' || i, 'p' || i || '@' || ?1 || '.example.com', true, 0, ?2 FROM s`,
    tag,
    NOW,
  );
}

function file(tag: string, rows: number, members: number) {
  const lines = ["Client ID,First,Last,E-mail,Plan,Plan status"];
  for (let i = 0; i < rows; i++) {
    const member = i < members;
    lines.push(
      `${tag}-${i},Given${i},Family${i},p${i}@${tag}.example.com,${member ? "Unlimited" : "Casual"},${member ? "Active" : "Ended"}`,
    );
  }
  return b64(lines.join("\n"));
}

let admin: ActingUser;
beforeAll(async () => {
  admin = await createUser("admin");
});

const ctx = () => ({ ...context(admin), db, clock: () => new Date(NOW) });

describe("the file source's bounds", () => {
  it("previews and loads within D1's bounds at two sizes, the largest file included", async () => {
    const cost: { rows: number; preview: number; load: number; plan: number }[] = [];
    for (const [rows, members, linked] of [
      [3_000, 800, 300],
      [20_000, 20_000, 20_000],
    ] as const) {
      const tag = unique("fb").toLowerCase();
      await persons(tag, linked);
      const data = file(tag, rows, members);
      reset();
      const dry = (await invokeByName(
        "outside.file.preview",
        { kind: "members", file: data },
        ctx(),
      )) as { fingerprint: string; statements: number; outcome: { kept: number; linked: number } };
      const preview = meter.statements;
      expect(dry.outcome).toMatchObject({ kept: members, linked });
      expect(maxParams()).toBeLessThanOrEqual(100);
      expect(compound()).toBeLessThanOrEqual(5);
      expect(maxColumns).toBeLessThanOrEqual(100);
      // D1: a statement at most 100 KB, a string at most 2 MB (the review, M2).
      expect(maxSql()).toBeLessThanOrEqual(100_000);
      expect(maxParamBytes).toBeLessThanOrEqual(100_000);
      reset();
      await invokeByName(
        "outside.file.load",
        { kind: "members", file: data, fingerprint: dry.fingerprint },
        ctx(),
      );
      const load = meter.statements;
      expect(maxParams()).toBeLessThanOrEqual(100);
      expect(compound()).toBeLessThanOrEqual(5);
      expect(maxColumns).toBeLessThanOrEqual(100);
      // D1: a statement at most 100 KB, a string at most 2 MB (the review, M2).
      expect(maxSql()).toBeLessThanOrEqual(100_000);
      expect(maxParamBytes).toBeLessThanOrEqual(100_000);
      cost.push({ rows, preview, load, plan: dry.statements });
      expect(
        (
          await rawSql.first<{ n: number }>(
            "SELECT count(*) AS n FROM core_outside_person WHERE ref LIKE ? AND person_id IS NOT NULL",
            `${tag}-%`,
          )
        )?.n,
      ).toBe(linked);
    }
    for (const c of cost) {
      // The plan within its own bound, and the whole call (its reads, the plan, the audit) under
      // D1's 1,000.
      expect(c.plan, `${c.rows}`).toBeLessThanOrEqual(MAX_PLAN_STATEMENTS);
      expect(c.load, `${c.rows}`).toBeLessThan(1_000);
      expect(c.preview, `${c.rows}`).toBeLessThan(60);
      // The reads grow by one per 90 KB of a list read at once (refs, addresses, hashes), never one
      // statement past D1's limits: the load is its reads, its plan and the audit.
      expect(c.load - c.plan, `${c.rows}`).toBeLessThan(60);
    }
    // The 3,000-row fixture is within the spec's 250 (acceptance criterion 11).
    expect(cost[0]?.load).toBeLessThanOrEqual(250);
  }, 300_000);

  it("reads twice in a quiet minute of the list's notices, and nothing more", async () => {
    // A members list exported today: nothing is due for weeks.
    const data = file(unique("fq").toLowerCase(), 3, 3);
    const dry = (await invokeByName(
      "outside.file.preview",
      { kind: "members", file: data },
      ctx(),
    )) as {
      fingerprint: string;
    };
    await invokeByName(
      "outside.file.load",
      { kind: "members", file: data, fingerprint: dry.fingerprint },
      ctx(),
    );
    reset();
    expect(await runOutsideListsDue(db, new Date(NOW))).toEqual({
      soon: false,
      old: false,
      logRows: 0,
    });
    expect(meter.statements).toBe(2);
  });

  it("refuses a file naming more than the source takes before anything is planned", async () => {
    const tag = unique("fx").toLowerCase();
    const lines = ["E-mail,Plan"];
    for (let i = 0; i < 600; i++) lines.push(`x${i}@${tag}.example.com,Plan number ${i}`);
    reset();
    const e = await invokeByName(
      "outside.file.preview",
      { kind: "members", file: b64(lines.join("\n")) },
      ctx(),
    ).catch((error: { code: string; message: string }) => error);
    expect(e).toMatchObject({
      code: "invalid_input",
      message: expect.stringMatching(/more than 500 membership types/),
    });
    expect(meter.statements).toBeLessThan(15);
  });
});
