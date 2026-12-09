// The Overview dashboard on Postgres (stage 67 step 8, acceptance criterion 10 for core's own
// dashboard): every widget's SQL (overview.ts's, Postgres's since the switch, stage 67 step 14) passes the query SQL validator and returns, through the query reader, the rows
// overview.ts's SQLite SQL returned on SQLite over the same records (held in the snapshot since the
// switch, stage 67 step 14), for anyone and for one owner. The
// packs' dashboards read extension views that exist on Postgres only once step 7 makes them
// (packages/db/postgres/README.md, "Query SQL" lists each with what it needs).
import { env } from "cloudflare:workers";
import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OVERVIEW_DASHBOARD } from "../../core/src/dashboards/overview.ts";
import { bookingsDashboards } from "../../../packs/bookings/dashboards.ts";
import { coursesDashboards } from "../../../packs/courses/dashboards.ts";
import { membershipsDashboards } from "../../../packs/memberships/dashboards.ts";
import { programsDashboards } from "../../../packs/programs/dashboards.ts";
import { ticketingDashboards } from "../../../packs/ticketing/dashboards.ts";
import type { CrmDb } from "../src/handle.ts";
import {
  clientDatabase,
  createClientSchema,
  dropClientSchema,
  hyperdriveConnection,
} from "../src/postgres-fleet.ts";
import { runQuerySql, validateQuerySql } from "../src/query-sql.ts";
import { baseline } from "../testing/postgres-baseline.ts";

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
};

beforeAll(async () => {
  await createClientSchema(connection, "dash", baseline(), { prefix });
  pg = clientDatabase(connection, "dash", { prefix });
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
const PACK_SQL: Record<string, string> = Object.fromEntries(
  Object.entries({
    bookings: bookingsDashboards,
    courses: coursesDashboards,
    memberships: membershipsDashboards,
    programs: programsDashboards,
    ticketing: ticketingDashboards,
  }).flatMap(([pack, dashboards]) =>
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
  };
  const views = new Set(["rec_order", "rec_order_line", "rec_subscription", "rec_allowance_use"]);
  // A widget over a pack's own views (rec_x_*) is validated here; it runs in the runner's tests
  // of its pack, which install it (leads, courses).
  const overExtensions = Object.entries(PACK_SQL).filter(([, sql]) =>
    /\brec_x_/.test(sql),
  );
  for (const [id, sql] of overExtensions) {
    it(`${id} validates`, () => {
      const { text } = positional(sql, (n) => `$${n}`, { ...values, today: "2026-12-08" });
      const named = new Set([...views, ...(sql.match(/\brec_\w+/g) ?? [])]);
      expect(() => validateQuerySql(text, named)).not.toThrow();
    });
  }
  for (const [id, sql] of Object.entries(PACK_SQL).filter(
    ([, s]) => !/\brec_x_/.test(s),
  )) {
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
