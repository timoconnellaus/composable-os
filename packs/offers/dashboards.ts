// The Offers dashboard (stage 34, step 5): what each offer gave and brought in, from the
// host's own records of it. Read-only SQL over the rec_* views: `rec_discount_use` (each order or
// membership an offer was used on: held, used once paid, released, and what it took off) and the
// offers' own view. Money is in the currency's major
// unit (minor units / 100). Gift vouchers, gift cards and referrals join it in their own steps.
import type { DashboardDeclaration } from "@composable-os/sdk";

const USED = `FROM rec_discount_use u
  JOIN rec_x_offers_discount d ON d.id = u.discount_id
  WHERE u.state = 'used' AND u.created_at >= :used_from AND u.created_at < :used_to`;

export const offersOverview: DashboardDeclaration = {
  title: "Offers",
  description:
    "Which offers are on sale, the money they took off what people paid, and the sales and revenue " +
    "each brought in.",
  filters: [{ type: "dateRange", id: "used", label: "Ordered", default: "this_month" }],
  widgets: [
    {
      id: "live",
      type: "kpi",
      title: "Offers on sale",
      description: "Offers people can have now (their own dates aside).",
      sql: "SELECT count(*) AS value FROM rec_x_offers_discount d WHERE d.state = 'active'",
      mapping: { value: "value" },
      options: { compare: false },
      clickThrough: {
        object: "offers.discount",
        filter: { field: "state", op: "eq", value: "active" },
      },
      layout: { w: 3, h: 1 },
    },
    {
      id: "given",
      type: "kpi",
      title: "Money off given",
      description: "What offers took off orders and first payments, started in the period.",
      sql: `SELECT coalesce(sum(u.amount), 0) / 100.0 AS value ${USED}`,
      mapping: { value: "value" },
      options: { compare: true, format: "currency" },
      layout: { w: 3, h: 1 },
    },
    {
      id: "orders",
      type: "kpi",
      title: "Sales with an offer",
      description: "Paid orders and memberships, started in the period, that an offer was on.",
      sql: `SELECT count(*) AS value ${USED}`,
      mapping: { value: "value" },
      options: { compare: true },
      layout: { w: 3, h: 1 },
    },
    {
      id: "revenue",
      type: "kpi",
      title: "Revenue with an offer",
      description: "What those cost their buyers at the first payment, after the offer.",
      sql: `SELECT coalesce(sum(u.order_total), 0) / 100.0 AS value ${USED}`,
      mapping: { value: "value" },
      options: { compare: true, format: "currency" },
      layout: { w: 3, h: 1 },
    },
    {
      id: "per-discount",
      type: "table",
      title: "By offer",
      description:
        "Each offer used on paid sales started in the period: how many sales, the money it took off " +
        "and what they came to after it.",
      sql: `SELECT d.id AS id, d.name AS offer, d.state AS state, count(*) AS orders,
  coalesce(sum(u.amount), 0) / 100.0 AS given, coalesce(sum(u.order_total), 0) / 100.0 AS revenue
${USED}
GROUP BY d.id, d.name, d.state ORDER BY given DESC LIMIT 100`,
      mapping: { columns: ["offer", "state", "orders", "given", "revenue"] },
      clickThrough: {
        object: "offers.discount",
        filter: { field: "id", op: "eq", value: { $row: "id" } },
      },
      layout: { w: 12, h: 2 },
    },
    {
      id: "by-kind",
      type: "donut",
      title: "By code or by itself",
      description: "Money off paid sales in the period, by a code or by itself.",
      sql: `SELECT CASE u.kind WHEN 'code' THEN 'By a code' ELSE 'By itself' END AS label,
  coalesce(sum(u.amount), 0) / 100.0 AS value
${USED}
GROUP BY label`,
      mapping: { label: "label", value: "value" },
      layout: { w: 6, h: 2 },
    },
  ],
};

export const offersDashboards = { offersOverview };
