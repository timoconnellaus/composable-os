// The Overview dashboard's SQL on Postgres (stage 67 step 8): what overview.ts's widgets become at
// the switch (step 14), which replaces their SQL with this and deletes the file. Until then core
// runs on D1 and overview.ts keeps SQLite's forms. Only the widgets whose SQL changes are here; the
// other seven run on Postgres as they are written. packages/db/test-postgres/dashboards.test.ts
// holds every widget, ported or not, to the rows SQLite gives over the same records.
//
// - A month is `to_char(created_at, 'YYYY-MM')` and its first instant `date_trunc('month', …)`, a
//   timestamptz the handle returns as the ISO string SQLite built by hand (`month || '-01T…'`).
// - A task's `due_at` is text on Postgres (a date or an instant: packages/db/postgres/types.tsv),
//   compared as text, as on SQLite; a week from `:now` is written in the same ISO form.
import { OVERVIEW_DASHBOARD } from "./overview.ts";
import type { DashboardSpec } from "./spec.ts";

const OWNER = "(:owner IS NULL OR owner_id = :owner)";
const IN_RANGE = "created_at >= :date_from AND created_at < :date_to";
const ISO = '\'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"\'';
const WEEK = `to_char(CAST(:now AS timestamptz) + interval '7 days', ${ISO})`;
const MIN = "'0000-01-01T00:00:00.000Z'";
const MAX = "'9999-12-31T23:59:59.999Z'";

/** The Overview's widgets whose SQL is not SQLite's on Postgres, by widget id. */
export const OVERVIEW_POSTGRES_SQL: Readonly<Record<string, string>> = {
  "added-over-time": [
    "SELECT to_char(bucket, 'YYYY-MM') AS month, series, object, value,",
    "  bucket AS bucket_start, bucket + interval '1 month' AS bucket_end",
    "FROM (",
    "  SELECT date_trunc('month', created_at) AS bucket, 'People' AS series, 'person' AS object,",
    "    COUNT(*) AS value",
    `  FROM rec_person WHERE ${IN_RANGE} AND ${OWNER}`,
    "  GROUP BY date_trunc('month', created_at)",
    "  UNION ALL",
    "  SELECT date_trunc('month', created_at), 'Organisations', 'organisation', COUNT(*)",
    `  FROM rec_organisation WHERE ${IN_RANGE} AND ${OWNER}`,
    "  GROUP BY date_trunc('month', created_at)",
    ") AS added",
    "ORDER BY month, series",
  ].join("\n"),
  "tasks-due": [
    `SELECT 'Overdue' AS label, COUNT(*) AS value, ${MIN} AS due_from, :now AS due_to`,
    "FROM rec_task WHERE status = 'open' AND due_at < :now",
    "  AND (:owner IS NULL OR assignee_id = :owner)",
    "UNION ALL",
    `SELECT 'Next 7 days', COUNT(*), :now, ${WEEK}`,
    `FROM rec_task WHERE status = 'open' AND due_at >= :now AND due_at < ${WEEK}`,
    "  AND (:owner IS NULL OR assignee_id = :owner)",
    "UNION ALL",
    `SELECT 'Later', COUNT(*), ${WEEK}, ${MAX}`,
    `FROM rec_task WHERE status = 'open' AND due_at >= ${WEEK}`,
    "  AND (:owner IS NULL OR assignee_id = :owner)",
  ].join("\n"),
};

/** The Overview dashboard as it is on Postgres: overview.ts's, with the widgets above replaced. */
export const OVERVIEW_DASHBOARD_ON_POSTGRES: DashboardSpec = {
  ...OVERVIEW_DASHBOARD.spec,
  widgets: OVERVIEW_DASHBOARD.spec.widgets.map((widget) => {
    const sql = OVERVIEW_POSTGRES_SQL[widget.id];
    return sql === undefined ? widget : { ...widget, sql };
  }),
};
