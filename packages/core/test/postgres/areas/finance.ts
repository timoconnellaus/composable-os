// The finance area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

const COMMERCE = "the commerce area";
// Wraps env.DB in a Proxy to land a write between a read and a batch: D1 only until the foundation
// gives a hook over the handle for both databases.
const METER = "the foundation: a race hook over the handle";
// core_payout_sync.since holds a date (YYYY-MM-DD, the day a pass reads from) but the type map
// makes it timestamptz (name-instant), so it reads back as an instant and a payout arriving on
// that day compares below it and is not read again.
const SINCE = "the type map: core_payout_sync.since as date";

export const area: PostgresArea = {
  files: [
    "test/accounting-settings.test.ts",
    "test/finance-close-batch.test.ts",
    "test/finance-day-summaries.test.ts",
    "test/finance-first-month.test.ts",
    "test/finance-order.test.ts",
    "test/finance-payouts-backlog.test.ts",
    "test/finance-payouts-failures.test.ts",
    "test/finance-payouts-outage.test.ts",
    "test/finance-payouts.test.ts",
    "test/finance-periods.test.ts",
    "test/finance-review.test.ts",
    "test/finance-settings-guard.test.ts",
    "test/finance-settings-race.test.ts",
    "test/finance-through-orders.test.ts",
    "test/invoice-tax.test.ts",
    "test/proposal.test.ts",
  ],
  knownFailures: {
    // Wraps env.DB in a Proxy to land a write between the read and the batch.
    "test/accounting-settings.test.ts": [
      { name: "keeps the count the runner made between the read and the write", until: METER },
    ],
    "test/finance-day-summaries.test.ts": [
      // The erase scans builder changes (build/erase.ts): jsonb joined with || as text.
      {
        name: "a person's name leaves every closed version's refunds; figures and entries stay",
        until:
          "the extensions area: build/erase.ts's core_build_change scan (jsonb in a text concatenation)",
      },
    ],
    "test/finance-order.test.ts": [
      // The erase scans builder changes (build/erase.ts): jsonb joined with || as text.
      {
        name: "a reopen's reason is erased with the person it names; nothing else of the version changes",
        until:
          "the extensions area: build/erase.ts's core_build_change scan (jsonb in a text concatenation)",
      },
    ],
    "test/finance-payouts-outage.test.ts": [
      {
        name: "another account starts its own; the old marker is retired, not due every minute",
        until: SINCE,
      },
    ],
    // The preview reads the currency setting through orders/settings.ts (JSON.parse of a jsonb
    // value: null on Postgres), the closed version names it; the second reads the first's file.
    "test/finance-payouts.test.ts": [
      { name: "writes payout entries from the same lines as the report", until: COMMERCE },
      {
        name: "a payout arriving in closed April, read in May, is May's, late, and April stays as it was",
        until: COMMERCE,
      },
    ],
    "test/finance-review.test.ts": [
      // The erase scans builder changes (build/erase.ts): jsonb joined with || as text.
      {
        name: "a guest's address is not kept in a closed Refunds row, which the erase reaches by Person only",
        until:
          "the extensions area: build/erase.ts's core_build_change scan (jsonb in a text concatenation)",
      },
      // The erase scans builder changes (build/erase.ts): jsonb joined with || as text.
      {
        name: "an erase between the close's read and its batch fails the close; retried, the name is gone",
        until:
          "the extensions area: build/erase.ts's core_build_change scan (jsonb in a text concatenation)",
      },
      // Reads April's entries, which the case before closes after its erase.
      {
        name: "a member granted finance:read reads over a read-scope MCP connection, never the file",
        until:
          "the extensions area: build/erase.ts's core_build_change scan (jsonb in a text concatenation)",
      },
    ],
    // Wraps env.DB in a Proxy to land the first close between the settings' read and batch.
    "test/finance-settings-guard.test.ts": [
      {
        name: "fails the settings change whole, and the first month stays the closed one",
        until: METER,
      },
    ],
    // The order's checkout reads the currency setting (orders/settings.ts JSON.parse).
    "test/finance-through-orders.test.ts": [
      {
        name: "each line's share of the money and of the provider's tax lands on its category and code",
        until: COMMERCE,
      },
    ],
  },
};
