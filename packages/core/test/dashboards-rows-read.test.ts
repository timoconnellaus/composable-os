// Cost of the Overview dashboard (ADR 0057, docs/research/cloudflare-cost-audit.md U4): a widget
// is one query, held to its statements on both databases (meterDatabase, ./database.ts); on D1, until
// the switch, every widget query walks an index (EXPLAIN QUERY PLAN shows no full table scan) and
// rows read stay within budgets on a seeded database, so the default Home never scans whole tables.
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  bindNamedParams,
  invokeByName,
  memoryWidgetCache,
  OVERVIEW_DASHBOARD,
  OVERVIEW_DASHBOARD_ID,
  resolveParams,
  widgetParamNames,
} from "../src/index.ts";
import { meterDatabase, rawSql } from "./database.ts";
import { createUser, seed } from "./helpers.ts";

const PEOPLE = 3000;
const ORGANISATIONS = 600;
const ACTIVITIES = 600;
const TASKS = 400;
const meter = meterDatabase();
const db = meter.db;
/**
 * What a widget's run may cost, the same on both databases: its query, run twice by a KPI that
 * compares with the previous period, and the reads around it (the viewer, the settings, the
 * shipped dashboards, the widget's own), less a cold read of the catalogue. On Postgres a query is run by the query reader
 * (packages/db/src/query-sql.ts): its settings and `RESET ALL` around the query are not counted.
 */
const BUDGET = { queries: 2, others: 6 };
/** A widget's query: D1's wrapper, Postgres's call of the reader's function. */
const WIDGET_QUERY = /^SELECT \* FROM \(\n|\.cos_query\(/;
/** A read of the catalogue (the meter's `schemaScans` counts the reader's settings too). */
const CATALOGUE = /\bsqlite_(master|schema)\b|\bpg_catalog\.pg_\w+|\binformation_schema\./;
/** The query reader's own statements on Postgres, around each query. */
const QUERY_READER = /^(SELECT pg_catalog\.set_config\(|RESET ALL$)/;

let member: ActingUser;

// The seed's records were all created on 2025-01-01 and its tasks are due around then.
const NOW = new Date("2025-01-20T12:00:00.000Z");
const widgets = OVERVIEW_DASHBOARD.spec.widgets.filter((w) => w.type !== "markdown");

beforeAll(async () => {
  member = await createUser("member");
  await seed({
    people: PEOPLE,
    organisations: ORGANISATIONS,
    activities: ACTIVITIES,
    tasks: TASKS,
  });
}, 120_000);

/** What one widget's run cost: its queries, the other statements, and on D1 its rows read. */
async function run(
  widgetId: string,
  filters: Record<string, unknown>,
): Promise<{ queries: number; others: number; rows: number | null }> {
  // Warm the schema-name memo so only the widget's own query is counted.
  await invokeByName(
    "widget.run",
    { dashboardId: OVERVIEW_DASHBOARD_ID, widgetId: "tasks-overdue" },
    { actor: "human", user: member, origin: { surface: "ui" }, db, clock: () => NOW },
  );
  meter.reset();
  await invokeByName(
    "widget.run",
    { dashboardId: OVERVIEW_DASHBOARD_ID, widgetId, filters, refresh: true },
    {
      actor: "human",
      user: member,
      origin: { surface: "ui" },
      db,
      clock: () => NOW,
      widgetCache: memoryWidgetCache(),
    },
  );
  const own = meter.log.map((s) => s.sql).filter((sql) => !QUERY_READER.test(sql));
  const queries = own.filter((sql) => WIDGET_QUERY.test(sql)).length;
  // A cold call may read the catalogue once (on Postgres, the names of a result's types).
  const scans = own.filter((sql) => CATALOGUE.test(sql)).length;
  expect(scans, widgetId).toBeLessThanOrEqual(1);
  return { queries, others: own.length - queries - scans, rows: meter.rowsRead };
}

/** The SQLite plan of a widget's query, as text lines. */
async function plan(sql: string): Promise<string[]> {
  const resolved = resolveParams({
    filters: OVERVIEW_DASHBOARD.spec.filters,
    values: {},
    now: NOW,
    userId: member.id,
  });
  const bound = bindNamedParams(
    sql,
    resolved.values,
    widgetParamNames(OVERVIEW_DASHBOARD.spec.filters),
  );
  const results = await rawSql.all<{ detail: string }>(
    `EXPLAIN QUERY PLAN ${bound.sql}`,
    ...bound.params,
  );
  return results.map((r) => r.detail);
}

describe("Overview dashboard cost", () => {
  it.each(widgets.map((w) => [w.id, w.sql as string]))(
    "%s walks an index, never a full scan of a core table",
    async (_id, sql) => {
      // SQLite's plan, on D1 until the switch; Postgres plans tables this small by scanning them.
      if (meter.dialect !== "d1") return;
      const lines = await plan(sql);
      const fullScans = lines.filter(
        (line) =>
          /^SCAN (core_|person|organisation|activity|task)/.test(line) &&
          !/USING (COVERING )?INDEX/.test(line),
      );
      expect(fullScans, lines.join("\n")).toEqual([]);
    },
  );

  it("reads only the rows in the default 90-day window", async () => {
    // NOW is 19 days after the seed, so every seeded record is in the window: the budgets are
    // the matching rows, times the rows each match visits (index entry, row, and the rec_*
    // view's primary-affiliation and organisation joins for people), never the table again.
    const budgets: Record<string, number> = {
      "people-added": PEOPLE * 3.2,
      "organisations-added": ORGANISATIONS * 3.2,
      "activities-logged": ACTIVITIES * 2.2,
      "tasks-overdue": TASKS * 2.2,
      "added-over-time": (PEOPLE + ORGANISATIONS) * 4, // plus the GROUP BY sorter
      "activities-by-type": ACTIVITIES * 2.2,
      "tasks-due": TASKS * 2.2 + 50,
      "top-owners": PEOPLE * 3.2,
      "tasks-due-soon": 200,
    };
    for (const widget of widgets) {
      const cost = await run(widget.id, {});
      expect(cost.queries, widget.id).toBeGreaterThan(0);
      expect(cost.queries, widget.id).toBeLessThanOrEqual(BUDGET.queries);
      expect(cost.others, widget.id).toBeLessThanOrEqual(BUDGET.others);
      if (cost.rows !== null) expect(cost.rows, widget.id).toBeLessThan(budgets[widget.id] ?? 0);
    }
  });

  it("a narrow date window reads only what is in it", async () => {
    // A window before every seeded record: the index range is empty.
    const filters = { date: { from: "2024-06-01", to: "2024-06-30" } };
    for (const id of [
      "people-added",
      "organisations-added",
      "activities-logged",
      "added-over-time",
      "activities-by-type",
      "top-owners",
    ]) {
      const cost = await run(id, filters);
      expect(cost.queries, id).toBeLessThanOrEqual(BUDGET.queries);
      expect(cost.others, id).toBeLessThanOrEqual(BUDGET.others);
      if (cost.rows !== null) expect(cost.rows, id).toBeLessThan(20);
    }
  });
});
