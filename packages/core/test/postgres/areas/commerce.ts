// The commerce area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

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
    "test/subscription-changes.test.ts",
    "test/subscription-cooling-off.test.ts",
    "test/subscription-erase.test.ts",
    "test/subscription-offers.test.ts",
    "test/subscription-sweep-hourly.test.ts",
    "test/subscriptions.test.ts",
  ],
  knownFailures: {
    "test/order-adjustments.test.ts": [
      {
        name: "a discount that lands between the limit check and the write is judged again",
        until: RACE,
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
  },
};
