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

/**
 * The packs' widgets whose SQLite SQL does not run on Postgres, as they are there, by
 * `<pack>/<dashboard>/<widget>`: those over core's views only (stage 67 step 8; the rest of those
 * run as written: courses revenue; memberships trials-ended, trials-paid, revenue, uses), and
 * those over extension views (step 7's `rec_x_*`): bookings, programs and ticketing. A widget with
 * a form both databases run is written once, in its pack, in that form (bookings `by-hour`), and
 * is not here. The packs take these at the switch (step 14), which deletes this file.
 */
export const PACK_POSTGRES_SQL: Record<string, string> = {
  "bookings/bookings/misses-by-month": `SELECT to_char(c.starts_at, 'YYYY-MM') AS month,
  sum(CASE WHEN b.state = 'late_cancelled' THEN 1 ELSE 0 END) AS late_cancels,
  sum(CASE WHEN b.state = 'no_show' THEN 1 ELSE 0 END) AS no_shows
FROM rec_x_bookings_booking b JOIN rec_x_bookings_class c ON c.id = b.class
WHERE c.starts_at >= :dates_from AND c.starts_at < :dates_to AND c.state != 'cancelled'
GROUP BY month ORDER BY month`,
  "courses/courses/revenue-by-month": `SELECT to_char(o.paid_at, 'YYYY-MM') AS month, l.title AS item,
  sum(l.line_total) / 100.0 AS revenue FROM rec_order_line l JOIN rec_order o ON o.id = l.order_id
  WHERE l.object_type IN ('courses.course', 'courses.bundle') AND o.state IN ('paid', 'part_paid')
  AND o.paid_at >= :paid_from AND o.paid_at < :paid_to
GROUP BY month, l.title ORDER BY month, item`,
  "courses/courses/done-by-week": `SELECT to_char(date_trunc('week', p.done_at), 'YYYY-MM-DD') AS week, count(*) AS done
FROM rec_x_courses_progress p WHERE p.state = 'done' AND p.done_at >= :paid_from AND p.done_at < :paid_to
GROUP BY date_trunc('week', p.done_at) ORDER BY week`,
  "courses/courses/quiet": `SELECT p.id AS id, p.display_name AS student,
  (SELECT max(g.updated_at) FROM rec_x_courses_progress g WHERE g.holder = p.id) AS last_seen
FROM rec_x_courses_enrolment e JOIN rec_person p ON p.id = e.holder
WHERE e.status = 'active' AND NOT EXISTS (
  SELECT 1 FROM rec_x_courses_progress g WHERE g.holder = e.holder
  AND g.updated_at >= CAST(:today AS date) - 14)
GROUP BY p.id, p.display_name ORDER BY last_seen NULLS FIRST, student LIMIT 50`,
  "leads/leads/converted-this-month": `SELECT count(*) AS value,
  to_char(date_trunc('month', CAST(:today AS date)), 'YYYY-MM-DD') AS month_start
FROM rec_x_leads_lead l
WHERE l.status = 'converted' AND l.converted_at >= date_trunc('month', CAST(:today AS date))
  AND (:owner IS NULL OR l.owner = :owner)`,
  "leads/leads/per-week": `SELECT to_char(date_trunc('week', l.created_at), 'YYYY-MM-DD') AS week, count(*) AS leads
FROM rec_x_leads_lead l
WHERE l.created_at >= :created_from AND l.created_at < :created_to AND (:owner IS NULL OR l.owner = :owner)
GROUP BY date_trunc('week', l.created_at) ORDER BY week`,
  "memberships/memberships/revenue-by-month": `SELECT to_char(o.paid_at, 'YYYY-MM') AS month, sum(o.net) / 100.0 AS revenue
FROM rec_order o JOIN rec_subscription s ON s.id = o.subscription_id
WHERE s.plan_object = 'memberships.plan' AND o.state IN ('paid', 'part_paid', 'refunded')
  AND o.paid_at >= :dates_from AND o.paid_at < :dates_to
GROUP BY month ORDER BY month`,
  "memberships/memberships/cancellations-by-month": `SELECT to_char(s.canceled_at, 'YYYY-MM') AS month,
  CASE coalesce(s.end_reason, '') WHEN 'payment_failed' THEN 'Payments failed'
    WHEN 'cancellation_requested' THEN 'Asked for' ELSE 'Other' END AS reason,
  count(*) AS cancelled
FROM rec_subscription s WHERE s.plan_object = 'memberships.plan' AND s.canceled_at IS NOT NULL
AND s.canceled_at >= :dates_from AND s.canceled_at < :dates_to GROUP BY month, reason ORDER BY month, reason`,
  "memberships/memberships/uses-by-week": `SELECT to_char(date_trunc('week', u.at), 'YYYY-MM-DD') AS week, count(*) AS uses
FROM rec_allowance_use u
WHERE u.object_type IN ('memberships.membership', 'memberships.pass') AND u.returned_at IS NULL
AND u.at >= :dates_from AND u.at < :dates_to GROUP BY week ORDER BY week`,
  "programs/training/quiet-count": `SELECT count(DISTINCT a.person) AS value FROM rec_x_programs_assignment a
WHERE a.kind = 'personal' AND a.state = 'active' AND NOT EXISTS (
  SELECT 1 FROM rec_x_programs_log l WHERE l.person = a.person AND l.date >= CAST(:today AS date) - 14)`,
  "programs/training/planned-done": `SELECT to_char(date_trunc('week', s.date), 'YYYY-MM-DD') AS week, count(*) AS planned,
  sum(CASE WHEN s.state = 'done' THEN 1 ELSE 0 END) AS done,
  sum(CASE WHEN s.state = 'skipped' THEN 1 ELSE 0 END) AS skipped
FROM rec_x_programs_session s WHERE s.kind = 'personal' AND s.date >= :date_from AND s.date < :date_to
GROUP BY date_trunc('week', s.date) ORDER BY week`,
  "programs/training/sets-by-week": `SELECT to_char(date_trunc('week', l.date), 'YYYY-MM-DD') AS week, count(*) AS sets
FROM rec_x_programs_log l WHERE l.date >= :date_from AND l.date < :date_to
GROUP BY date_trunc('week', l.date) ORDER BY week`,
  "programs/training/quiet": `SELECT p.id AS id, p.display_name AS client, a.title AS program,
  (SELECT max(l.date) FROM rec_x_programs_log l WHERE l.person = a.person) AS last_logged
FROM rec_x_programs_assignment a JOIN rec_person p ON p.id = a.person
WHERE a.kind = 'personal' AND a.state = 'active' AND NOT EXISTS (
  SELECT 1 FROM rec_x_programs_log l WHERE l.person = a.person AND l.date >= CAST(:today AS date) - 14)
ORDER BY last_logged, client LIMIT 50`,
  "ticketing/ticketSales/by-day": `SELECT to_char(o.paid_at, 'YYYY-MM-DD') AS day, sum(l.quantity) AS tickets
FROM rec_order_line l JOIN rec_order o ON o.id = l.order_id
  JOIN rec_x_ticketing_tickettype tt ON tt.id = l.record_id
  JOIN rec_x_ticketing_event e ON e.id = tt.event
  WHERE l.object_type = 'ticketing.tickettype' AND o.state IN ('paid', 'part_paid') AND o.paid_at >= :paid_from AND o.paid_at < :paid_to
GROUP BY day ORDER BY day`,
};

const DEALS_OWNER = "(:owner IS NULL OR d.owner = :owner)";
const DEALS_CLOSED_IN_RANGE = "d.closed_at >= :date_from AND d.closed_at < :date_to";
const FORTNIGHT_AGO = "CAST(:now AS timestamptz) - interval '14 days'";

/**
 * The Deals pack's widgets whose SQL is not SQLite's on Postgres (stage 67 step 9), by
 * `<pack>/<dashboard>/<widget>`, over its extension view `rec_x_deals_deal` (step 7's types:
 * `value` and `probability` `double precision`, `expected_close` a `date`, `closed_at` and
 * `created_at` `timestamptz`). The pack takes these at the switch (packs/deals/dashboards.ts):
 *
 * - a share is `count(*) FILTER (WHERE …)`, not the sum of a comparison;
 * - `round` with digits takes a `numeric`, so an average of a `double precision` is cast;
 * - a month is `date_trunc('month', …)` and the next one `+ interval '1 month'`, SQLite's
 *   `substr`, `|| '-01'` and `date(x, '+1 month')`; a date before every other is `IS NOT NULL`
 *   (Postgres has no year 0);
 * - fourteen days before `:now` is `CAST(:now AS timestamptz) - interval '14 days'`.
 */
export const DEALS_POSTGRES_SQL: Record<string, string> = {
  "deals/salesOverview/win-rate": `SELECT CASE WHEN count(*) = 0 THEN NULL ELSE round(100.0 * count(*) FILTER (WHERE d.status = 'won') / count(*), 1) END AS value, count(*) AS deals FROM rec_x_deals_deal d WHERE d.status IN ('won', 'lost') AND ${DEALS_CLOSED_IN_RANGE} AND ${DEALS_OWNER}`,
  "deals/salesOverview/average-deal": `SELECT round(CAST(avg(d.value) AS numeric), 2) AS value, count(*) AS deals FROM rec_x_deals_deal d WHERE d.status = 'won' AND ${DEALS_CLOSED_IN_RANGE} AND ${DEALS_OWNER}`,
  "deals/salesOverview/weighted-forecast": [
    "SELECT to_char(bucket, 'YYYY-MM') AS month, round(CAST(sum(weighted) AS numeric), 2) AS weighted,",
    "  count(*) AS deals, to_char(bucket, 'YYYY-MM-DD') AS month_start,",
    "  to_char(bucket + interval '1 month', 'YYYY-MM-DD') AS month_end",
    "FROM (",
    "  SELECT date_trunc('month', d.expected_close) AS bucket,",
    "    coalesce(d.value, 0) * coalesce(d.probability, 0) / 100.0 AS weighted",
    "  FROM rec_x_deals_deal d",
    `  WHERE d.status = 'open' AND d.expected_close IS NOT NULL AND ${DEALS_OWNER}`,
    ") AS forecast",
    "GROUP BY bucket ORDER BY bucket",
  ].join("\n"),
  "deals/salesOverview/won-by-month": [
    "SELECT to_char(bucket, 'YYYY-MM') AS month, coalesce(sum(value), 0) AS value, count(*) AS deals,",
    "  bucket AS month_start, bucket + interval '1 month' AS month_end",
    "FROM (",
    "  SELECT date_trunc('month', d.closed_at) AS bucket, d.value AS value",
    "  FROM rec_x_deals_deal d",
    `  WHERE d.status = 'won' AND ${DEALS_CLOSED_IN_RANGE} AND ${DEALS_OWNER}`,
    ") AS won",
    "GROUP BY bucket ORDER BY bucket",
  ].join("\n"),
  "deals/pipelineHealth/stalled": [
    "SELECT d.id AS id, d.name AS deal, s.name AS stage, d.value AS value,",
    "  d.expected_close AS expected_close, u.name AS owner",
    "FROM rec_x_deals_deal d",
    "JOIN rec_x_deals_stage s ON s.id = d.stage",
    "LEFT JOIN rec_user u ON u.id = d.owner",
    `WHERE d.status = 'open' AND ${DEALS_OWNER}`,
    `  AND d.created_at < ${FORTNIGHT_AGO}`,
    "  AND NOT EXISTS (",
    "    SELECT 1 FROM rec_activity_link l JOIN rec_activity a ON a.id = l.activity_id",
    "    WHERE l.object_type = 'deals.deal' AND l.record_id = d.id",
    `      AND a.occurred_at >= ${FORTNIGHT_AGO})`,
    "  AND NOT EXISTS (",
    "    SELECT 1 FROM rec_stage_history h",
    "    WHERE h.object_type = 'deals.deal' AND h.record_id = d.id",
    `      AND h.entered_at >= ${FORTNIGHT_AGO})`,
    "ORDER BY d.updated_at, d.id",
  ].join("\n"),
};

/**
 * A shipped widget's SQL on Postgres: the form above where its pack's SQLite form does not run
 * there, else as its pack wrote it. Called by `shippedDashboards` on Postgres only.
 */
export function packWidgetSqlOnPostgres(
  pack: string,
  dashboard: string,
  widget: string,
  sql: string,
): string {
  const key = `${pack}/${dashboard}/${widget}`;
  return PACK_POSTGRES_SQL[key] ?? DEALS_POSTGRES_SQL[key] ?? sql;
}
