// The Overview dashboard on Postgres (stage 67 step 8, acceptance criterion 10 for core's own
// dashboard): every widget's SQL (overview.ts's, Postgres's since the switch, stage 67 step 14) passes the query SQL validator and returns, through the query reader, the rows
// overview.ts's SQLite SQL returned on SQLite over the same records (held in the snapshot since the
// switch, stage 67 step 14), for anyone and for one owner. The
// packs' dashboards read extension views that exist on Postgres only once step 7 makes them
// (packages/db/postgres/README.md, "Query SQL" lists each with what it needs).

import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bookingsDashboards } from "../../../packs/bookings/dashboards.ts";
import { coursesDashboards } from "../../../packs/courses/dashboards.ts";
import { pipelineHealth, salesOverview } from "../../../packs/deals/dashboards.ts";
import { leadsDashboard } from "../../../packs/leads/dashboards.ts";
import { membershipsDashboards } from "../../../packs/memberships/dashboards.ts";
import { programsDashboards } from "../../../packs/programs/dashboards.ts";
import { ticketingDashboards } from "../../../packs/ticketing/dashboards.ts";
import { OVERVIEW_DASHBOARD } from "../../core/src/dashboards/overview.ts";
import type { CrmDb } from "../src/handle.ts";
import {
  clientDatabase,
  createClientSchema,
  dropClientSchema,
  hyperdriveConnection,
} from "../src/postgres-fleet.ts";
import { expectedVersion, migrateClientSchema } from "../src/postgres-operator.ts";
import { runQuerySql, validateQuerySql } from "../src/query-sql.ts";
import { env } from "../testing/env.ts";
import { baseline, migrationFiles } from "../testing/postgres-baseline.ts";

const connection = hyperdriveConnection(env.HYPERDRIVE);
const prefix = `d${crypto.getRandomValues(new Uint32Array(1))[0]}`;
let pg: CrmDb;

/** The same records on both sides: [table, columns, rows]. Instants are ISO strings on both. */
const FIXTURE: [string, string[], unknown[][]][] = [
  [
    "core_user",
    ["id", "name", "email", "created_at", "updated_at"],
    [
      ["usr_1", "Una", "una@example.com", "2026-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z"],
      ["usr_2", "Ola", "ola@example.com", "2026-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z"],
    ],
  ],
  [
    "core_person",
    ["id", "display_name", "owner_id", "created_at", "updated_at", "deleted_at"],
    [
      ["per_1", "Ada", "usr_1", "2026-10-05T10:00:00.000Z", "2026-10-05T10:00:00.000Z", null],
      ["per_2", "Bea", "usr_2", "2026-11-20T08:00:00.000Z", "2026-11-20T08:00:00.000Z", null],
      ["per_3", "Cy", "usr_1", "2026-12-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z", null],
      ["per_4", "Di", null, "2026-12-07T23:30:00.000Z", "2026-12-07T23:30:00.000Z", null],
      [
        "per_5",
        "Ed",
        "usr_1",
        "2026-11-01T00:00:00.000Z",
        "2026-11-01T00:00:00.000Z",
        "2026-11-02T00:00:00.000Z",
      ],
      ["per_6", "Fi", "usr_1", "2025-01-01T00:00:00.000Z", "2025-01-01T00:00:00.000Z", null],
    ],
  ],
  [
    "core_organisation",
    ["id", "name", "owner_id", "created_at", "updated_at"],
    [
      ["org_1", "Acme", "usr_1", "2026-11-02T12:00:00.000Z", "2026-11-02T12:00:00.000Z"],
      ["org_2", "Bolt", "usr_2", "2026-12-03T12:00:00.000Z", "2026-12-03T12:00:00.000Z"],
    ],
  ],
  [
    "core_activity",
    ["id", "type", "occurred_at", "author_user_id", "created_at", "updated_at"],
    [
      [
        "act_1",
        "note",
        "2026-11-10T10:00:00.000Z",
        "usr_1",
        "2026-11-10T10:00:00.000Z",
        "2026-11-10T10:00:00.000Z",
      ],
      [
        "act_2",
        "call",
        "2026-12-02T10:00:00.000Z",
        "usr_2",
        "2026-12-02T10:00:00.000Z",
        "2026-12-02T10:00:00.000Z",
      ],
      [
        "act_3",
        "system",
        "2026-12-03T10:00:00.000Z",
        null,
        "2026-12-03T10:00:00.000Z",
        "2026-12-03T10:00:00.000Z",
      ],
      [
        "act_4",
        "note",
        "2026-12-05T10:00:00.000Z",
        "usr_1",
        "2026-12-05T10:00:00.000Z",
        "2026-12-05T10:00:00.000Z",
      ],
    ],
  ],
  [
    "core_task",
    ["id", "title", "status", "due_at", "assignee_id", "created_at", "updated_at"],
    [
      [
        "tsk_1",
        "Call back",
        "open",
        "2026-12-01T09:00:00.000Z",
        "usr_1",
        "2026-11-01T00:00:00.000Z",
        "2026-11-01T00:00:00.000Z",
      ],
      [
        "tsk_2",
        "Send quote",
        "open",
        "2026-12-10T09:00:00.000Z",
        "usr_2",
        "2026-11-01T00:00:00.000Z",
        "2026-11-01T00:00:00.000Z",
      ],
      [
        "tsk_3",
        "Renew",
        "open",
        "2027-01-20T00:00:00.000Z",
        "usr_1",
        "2026-11-01T00:00:00.000Z",
        "2026-11-01T00:00:00.000Z",
      ],
      [
        "tsk_4",
        "Someday",
        "open",
        null,
        "usr_1",
        "2026-11-01T00:00:00.000Z",
        "2026-11-01T00:00:00.000Z",
      ],
      [
        "tsk_5",
        "Done",
        "done",
        "2026-12-01T09:00:00.000Z",
        "usr_1",
        "2026-11-01T00:00:00.000Z",
        "2026-11-01T00:00:00.000Z",
      ],
    ],
  ],
  // A membership in Sydney: its period paid at 08:00 on 1 December, cancelled at 07:00 the same
  // day, and a class at 07:00 on Monday 7 December. All three are the day before in UTC.
  [
    "core_subscription",
    [
      "id",
      "placed_as",
      "plan_object",
      "plan_id",
      "plan_title",
      "amount",
      "currency",
      "interval",
      "state",
      "provider",
      "provider_ref",
      "canceled_at",
      "end_reason",
      "observed_at",
      "created_at",
      "updated_at",
    ],
    [
      [
        "sub_1",
        "customer",
        "memberships.plan",
        "plan_1",
        "Unlimited",
        3000,
        "AUD",
        "month",
        "ended",
        "fake",
        "sub_ref_1",
        "2026-11-30T20:00:00.000Z",
        "cancellation_requested",
        "2026-11-30T21:00:00.000Z",
        "2026-11-30T21:00:00.000Z",
        "2026-11-30T21:00:00.000Z",
      ],
    ],
  ],
  [
    "core_order",
    [
      "id",
      "currency",
      "total",
      "paid",
      "state",
      "placed_as",
      "paid_at",
      "subscription_id",
      "created_at",
      "updated_at",
    ],
    [
      [
        "ord_1",
        "AUD",
        3000,
        3000,
        "paid",
        "customer",
        "2026-11-30T21:00:00.000Z",
        "sub_1",
        "2026-11-30T21:00:00.000Z",
        "2026-11-30T21:00:00.000Z",
      ],
    ],
  ],
  [
    "core_allowance",
    ["object_type", "record_id", "person_id", "per", "zone", "live", "updated_at"],
    [
      [
        "memberships.membership",
        "mem_1",
        "per_1",
        "week",
        "Australia/Sydney",
        true,
        "2026-12-01T00:00:00.000Z",
      ],
    ],
  ],
  [
    "core_allowance_period",
    ["object_type", "record_id", "period", "per", "zone", "starts_at", "ends_at", "updated_at"],
    [
      [
        "memberships.membership",
        "mem_1",
        "2026-W50",
        "week",
        "Australia/Sydney",
        "2026-12-06T13:00:00.000Z",
        "2026-12-13T13:00:00.000Z",
        "2026-12-01T00:00:00.000Z",
      ],
      [
        "memberships.membership",
        "mem_1",
        "bookings.roombooking@2026-W50",
        "week",
        "Australia/Sydney",
        "2026-12-06T13:00:00.000Z",
        "2026-12-13T13:00:00.000Z",
        "2026-12-01T00:00:00.000Z",
      ],
    ],
  ],
  [
    "core_allowance_use",
    [
      "id",
      "object_type",
      "record_id",
      "period",
      "zone",
      "spender_type",
      "spender_id",
      "person_id",
      "at",
      "at_date",
      "spent_at",
      "spent_by",
    ],
    [
      [
        "use_1",
        "memberships.membership",
        "mem_1",
        "2026-W50",
        "Australia/Sydney",
        "bookings.booking",
        "bkg_1",
        "per_1",
        "2026-12-06T20:00:00.000Z",
        "2026-12-07",
        "2026-12-01T00:00:00.000Z",
        "customer",
      ],
      // A room in the plan, counted apart (stage 158): not a class taken.
      [
        "use_2",
        "memberships.membership",
        "mem_1",
        "bookings.roombooking@2026-W50",
        "Australia/Sydney",
        "bookings.roombooking",
        "rbk_1",
        "per_1",
        "2026-12-06T21:00:00.000Z",
        "2026-12-07",
        "2026-12-01T00:00:00.000Z",
        "customer",
      ],
    ],
  ],
];

/** Named parameters as positional ones, numbered by first use (dashboards/params.ts's way). */
function positional(sql: string, marker: (n: number) => string, values: Record<string, unknown>) {
  const order: string[] = [];
  const text = sql.replace(/'(?:[^']|'')*'|:([a-z_][a-z0-9_]*)/gi, (match, name?: string) => {
    if (!name) return match;
    if (!order.includes(name)) order.push(name);
    return marker(order.indexOf(name) + 1);
  });
  return { text, params: order.map((name) => values[name] ?? null) };
}

const PERIOD = {
  date_from: "2026-09-09T00:00:00.000Z",
  date_to: "2026-12-09T00:00:00.000Z",
  now: "2026-12-08T07:00:00.000Z",
  zone: "UTC",
};

beforeAll(async () => {
  await createClientSchema(connection, "dash", baseline(), { prefix });
  pg = clientDatabase(connection, "dash", { prefix });
  // The views as a client has them, with what the migrations since the baseline changed.
  const migrations = migrationFiles();
  await migrateClientSchema(pg, migrations, {
    expected: expectedVersion(baseline().version, migrations),
  });
  for (const [table, columns, rows] of FIXTURE) {
    const list = columns.join(", ");
    await pg.batch(
      rows.map((row) =>
        CompiledQuery.raw(
          `INSERT INTO ${table} (${list}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(", ")})`,
          row,
        ),
      ),
    );
  }
}, 180_000);

afterAll(async () => {
  await dropClientSchema(connection, "dash", { prefix });
});

const widgets = OVERVIEW_DASHBOARD.spec.widgets.filter((w) => w.sql);
const postgresSql = (id: string) => widgets.find((w) => w.id === id)?.sql ?? "";

/** The packs' widgets with SQL, by `<pack>/<dashboard>/<widget>`. */
type PackDashboards = Record<string, { widgets: readonly { id: string; sql?: string | null }[] }>;
const PACK_DASHBOARDS: Record<string, PackDashboards> = {
  bookings: bookingsDashboards,
  courses: coursesDashboards,
  deals: { salesOverview, pipelineHealth },
  leads: { leadsDashboard },
  memberships: membershipsDashboards,
  programs: programsDashboards,
  ticketing: ticketingDashboards,
};
const PACK_SQL: Record<string, string> = Object.fromEntries(
  Object.entries(PACK_DASHBOARDS).flatMap(([pack, dashboards]) =>
    Object.entries(dashboards).flatMap(([name, dashboard]) =>
      dashboard.widgets.flatMap((w) => (w.sql ? [[`${pack}/${name}/${w.id}`, w.sql]] : [])),
    ),
  ),
);

describe("the Overview dashboard on Postgres", () => {
  it("every widget passes the validator", () => {
    const views = new Set([
      "rec_person",
      "rec_organisation",
      "rec_activity",
      "rec_task",
      "rec_user",
    ]);
    for (const widget of widgets) {
      const { text } = positional(postgresSql(widget.id), (n) => `$${n}`, {});
      expect(() => validateQuerySql(text, views), widget.id).not.toThrow();
    }
  });

  for (const owner of [null, "usr_1"]) {
    for (const widget of widgets) {
      it(`${widget.id} returns the rows SQLite gave (owner: ${owner ?? "anyone"})`, async () => {
        const values = { ...PERIOD, owner };
        const postgres = positional(postgresSql(widget.id), (n) => `$${n}`, values);
        const result = await runQuerySql(pg, postgres.text, postgres.params as (string | null)[], {
          maxRows: 100,
          timeoutMs: 5000,
        });
        expect(result.rows.length, "the fixture gives this widget rows").toBeGreaterThan(0);
        expect(result.rows).toMatchSnapshot();
      });
    }
  }
});

describe("the packs' widgets over core's views on Postgres", () => {
  const values = {
    paid_from: "2026-09-09T00:00:00.000Z",
    paid_to: "2026-12-09T00:00:00.000Z",
    dates_from: "2026-09-09T00:00:00.000Z",
    dates_to: "2026-12-09T00:00:00.000Z",
    now: "2026-12-08T07:00:00.000Z",
    zone: "Australia/Sydney",
  };
  const views = new Set([
    "rec_order",
    "rec_order_line",
    "rec_subscription",
    "rec_allowance_use",
    "rec_person_location",
  ]);
  // A widget over a pack's own views (rec_x_*) is validated here; it runs in the runner's tests
  // of its pack, which install it (leads, courses).
  const overExtensions = Object.entries(PACK_SQL).filter(([, sql]) => /\brec_x_/.test(sql));
  for (const [id, sql] of overExtensions) {
    it(`${id} validates`, () => {
      const { text } = positional(sql, (n) => `$${n}`, { ...values, today: "2026-12-08" });
      const named = new Set([...views, ...(sql.match(/\brec_\w+/g) ?? [])]);
      expect(() => validateQuerySql(text, named)).not.toThrow();
    });
  }
  for (const [id, sql] of Object.entries(PACK_SQL).filter(([, s]) => !/\brec_x_/.test(s))) {
    it(`${id} validates and runs as the query reader`, async () => {
      const { text, params } = positional(sql, (n) => `$${n}`, values);
      expect(() => validateQuerySql(text, views)).not.toThrow();
      const result = await runQuerySql(pg, text, params as (string | null)[], {
        maxRows: 100,
        timeoutMs: 5000,
      });
      expect(result.columns.length).toBeGreaterThan(0);
    });
  }
});

// The statement runs in UTC and the window is the business's: a widget that groups by month or
// week converts with `:zone` (ADR 0871's note of 22 December 2026), or reads the class's own local
// date, so a bar is the month or week the business was in.
describe("the Memberships dashboard's months and weeks are the business's", () => {
  const values = {
    dates_from: "2026-11-30T13:00:00.000Z",
    dates_to: "2026-12-31T13:00:00.000Z",
    now: "2026-12-08T07:00:00.000Z",
    zone: "Australia/Sydney",
  };
  const rows = async (widget: string) => {
    const { text, params } = positional(
      PACK_SQL[`memberships/memberships/${widget}`] ?? "",
      (n) => `$${n}`,
      values,
    );
    const result = await runQuerySql(pg, text, params as (string | null)[], {
      maxRows: 100,
      timeoutMs: 5000,
    });
    return result.rows;
  };

  it("a period paid at 08:00 on 1 December is December's revenue", async () => {
    const months = await rows("revenue-by-month");
    expect(months.map((r) => [r.month, Number(r.revenue)])).toEqual([["2026-12", 30]]);
  });

  it("a membership cancelled at 07:00 on 1 December is December's", async () => {
    const months = await rows("cancellations-by-month");
    expect(months.map((r) => [r.month, r.reason, Number(r.cancelled)])).toEqual([
      ["2026-12", "Asked for", 1],
    ]);
  });

  it("a class at 07:00 on Monday 7 December is in the week of the 7th", async () => {
    const weeks = await rows("uses-by-week");
    expect(weeks.map((r) => [r.week, Number(r.uses)])).toEqual([["2026-12-07", 1]]);
  });
});

// Every pack's widgets: a time (a column named `…_at`) is never grouped by month, week or day as
// UTC has it. The statement runs in UTC, so the column goes through `timezone(:zone, …)` first.
describe("the packs' widgets group times in the business's zone", () => {
  const bare =
    /(?:to_char|date_trunc\('(?:day|week|month|quarter|year)',)\s*\(?\s*(?:[a-z]+\.)?[a-z_]+_at\b/;
  for (const [id, sql] of Object.entries(PACK_SQL)) {
    it(`${id} groups no time as UTC has it`, () => {
      expect(sql.match(bare)?.[0] ?? null).toBeNull();
    });
  }

  it("the Overview's widgets group no time as UTC has it", () => {
    for (const widget of widgets)
      expect(widget.sql?.match(bare)?.[0] ?? null, widget.id).toBeNull();
  });

  it("the Overview puts a person added at 19:00 on 30 November in New York in November", async () => {
    // Cy was added at 00:00 UTC on 1 December: still the evening of 30 November in New York.
    const { text, params } = positional(postgresSql("added-over-time"), (n) => `$${n}`, {
      ...PERIOD,
      owner: null,
      zone: "America/New_York",
    });
    const result = await runQuerySql(pg, text, params as (string | null)[], {
      maxRows: 100,
      timeoutMs: 5000,
    });
    const people = result.rows.filter((r) => r.series === "People");
    expect(people.map((r) => [r.month, Number(r.value)])).toEqual([
      ["2026-10", 1],
      ["2026-11", 2],
      ["2026-12", 1],
    ]);
    // The month's bounds are its first instants in New York, for the click-through's filter.
    const november = people.find((r) => r.month === "2026-11");
    expect(new Date(String(november?.bucket_start)).toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(new Date(String(november?.bucket_end)).toISOString()).toBe("2026-12-01T05:00:00.000Z");
  });

  // 07:00 on Monday 7 December 2026 in Sydney is still Sunday the 6th in UTC.
  const sydney = { zone: "Australia/Sydney", at: "2026-12-06T20:00:00.000Z" };
  it("a Monday morning is in its own week, and the 1st in its own month", async () => {
    const result = await runQuerySql(
      pg,
      `SELECT to_char(date_trunc('week', timezone($1, CAST($2 AS timestamptz))), 'YYYY-MM-DD') AS week,
  to_char(timezone($1, CAST('2026-11-30T21:00:00.000Z' AS timestamptz)), 'YYYY-MM') AS month,
  timezone($1, date_trunc('month', CAST('2026-12-07' AS timestamp))) AS month_start`,
      [sydney.zone, sydney.at],
      { maxRows: 1, timeoutMs: 5000 },
    );
    expect(result.rows[0]).toMatchObject({ week: "2026-12-07", month: "2026-12" });
    expect(new Date(String(result.rows[0]?.month_start)).toISOString()).toBe(
      "2026-11-30T13:00:00.000Z",
    );
  });
});
