// Cost of the Overview dashboard (ADR 0057, docs/research/cloudflare-cost-audit.md U4): a widget
// is one query, held to its statements (meterDatabase, ./database.ts) on a seeded database, so the
// default Home stays a bounded number of statements.
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  invokeByName,
  memoryWidgetCache,
  OVERVIEW_DASHBOARD,
  OVERVIEW_DASHBOARD_ID,
} from "../src/index.ts";
import { meterDatabase } from "./database.ts";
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
): Promise<{ queries: number; others: number }> {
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
  return { queries, others: own.length - queries - scans };
}

describe("Overview dashboard cost", () => {
  it("runs each widget in the default 90-day window as its query and a few reads", async () => {
    for (const widget of widgets) {
      const cost = await run(widget.id, {});
      expect(cost.queries, widget.id).toBeGreaterThan(0);
      expect(cost.queries, widget.id).toBeLessThanOrEqual(BUDGET.queries);
      expect(cost.others, widget.id).toBeLessThanOrEqual(BUDGET.others);
    }
  });

  it("a narrow date window costs the same statements", async () => {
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
    }
  });
});
