// The commerce area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

// A person merge or erase reaches agreements/people.ts's SQLite forms (`INSERT OR IGNORE INTO
// core_agreement_minor`, `json_each` over a desk session's dependants).
const BOOKINGS = "the bookings area (agreements/people.ts)";
// Wraps env.DB in a Proxy to land a write between a read and a batch: D1 only until the foundation
// gives a hook over the handle for both databases.
const RACE = "the foundation: a race hook over the handle";

export const area: PostgresArea = {
  files: [
    "test/account-orders.test.ts",
    "test/customer-buyers.test.ts",
    "test/customer-starting-subscription.test.ts",
    "test/discounts.test.ts",
    "test/entitlements.test.ts",
    "test/goods.test.ts",
    "test/order-adjustments.test.ts",
    "test/order-other-payment.test.ts",
    "test/order-payments.test.ts",
    "test/order-tax.test.ts",
    "test/orders.test.ts",
    "test/sellable-finance.test.ts",
    "test/sellable.test.ts",
    "test/shipped.test.ts",
    "test/stock-moves.test.ts",
    "test/stock.test.ts",
    "test/subscription-access.test.ts",
    "test/subscription-offers.test.ts",
    "test/subscription-sweep-hourly.test.ts",
    "test/subscriptions.test.ts",
  ],
  knownFailures: {
    "test/discounts.test.ts": [
      {
        name: "a merge moves uses to the survivor; an erase leaves them with no Person",
        until: BOOKINGS,
      },
    ],
    // The CSV import writes its organisations with json_extract over json_each (records/import).
    "test/entitlements.test.ts": [
      {
        name: "counts every person and organisation an import would create",
        until: "the records area",
      },
    ],
    "test/goods.test.ts": [
      {
        name: "erasing the buyer blanks their addresses and keeps the order, detached",
        until: BOOKINGS,
      },
      // Its stock is the one the erase case above left held.
      {
        name: "tells the provider the delivery address as the goods' and the postage's place, and keeps no copy of it",
        until: BOOKINGS,
      },
    ],
    "test/order-adjustments.test.ts": [
      { name: "keeps an adjustment's amount and blanks its reason", until: BOOKINGS },
      {
        name: "a discount that lands between the limit check and the write is judged again",
        until: RACE,
      },
      { name: "erase redacts the audit log's copy of a discount's reason", until: BOOKINGS },
    ],
    "test/order-other-payment.test.ts": [
      {
        name: "keeps a recorded payment's amount and kind, and blanks its reference and the audit's copy",
        until: BOOKINGS,
      },
    ],
    "test/orders.test.ts": [
      {
        name: "a person's orders lose the person, the address and the guest's link, and keep their amounts",
        until: BOOKINGS,
      },
    ],
    // Each lands a write between the count's read and its batch.
    "test/stock-moves.test.ts": [
      {
        name: "a line added after the count's lines were read fails the apply; applied again, it counts",
        until: RACE,
      },
      {
        name: "a line edited after the read fails the apply; it is applied as it stands",
        until: RACE,
      },
      {
        name: "a line added or edited while the count is applied fails the line's write",
        until: RACE,
      },
    ],
    "test/subscription-access.test.ts": [
      { name: "keeps access, self-service and the trial rule with the survivor", until: BOOKINGS },
      {
        name: "a guest buyer merged into a signed-up Person: their orders, buying, and paid periods follow",
        until: BOOKINGS,
      },
    ],
    "test/subscription-offers.test.ts": [
      { name: "moves an offer to the survivor; erasing the person deletes it", until: BOOKINGS },
    ],
  },
};
