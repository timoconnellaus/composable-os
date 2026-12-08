// The finance area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

const RECORDS = "the records area";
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
    "test/finance-close-cost.test.ts",
    "test/finance-day-summaries.test.ts",
    "test/finance-first-month.test.ts",
    "test/finance-invoices.test.ts",
    "test/finance-order.test.ts",
    "test/finance-payouts-backlog.test.ts",
    "test/finance-payouts-failures.test.ts",
    "test/finance-payouts-outage.test.ts",
    "test/finance-payouts.test.ts",
    "test/finance-periods.test.ts",
    "test/finance-report-cost.test.ts",
    "test/finance-review.test.ts",
    "test/finance-settings-guard.test.ts",
    "test/finance-settings-race.test.ts",
    "test/finance-through-orders.test.ts",
    "test/invoice-orders.test.ts",
    "test/invoice-statements.test.ts",
    "test/invoice-tax.test.ts",
    "test/invoices.test.ts",
    "test/proposal.test.ts",
    "test/quotes.test.ts",
  ],
  knownFailures: {
    // Wraps env.DB in a Proxy to land a write between the read and the batch.
    "test/accounting-settings.test.ts": [
      { name: "keeps the count the runner made between the read and the write", until: METER },
    ],
    // The erase reaches the pending actions through records/erase.ts's instr().
    "test/finance-day-summaries.test.ts": [
      {
        name: "a person's name leaves every closed version's refunds; figures and entries stay",
        until: RECORDS,
      },
    ],
    // The erase folds customer emails with instr() (records' erase).
    "test/finance-order.test.ts": [
      {
        name: "a reopen's reason is erased with the person it names; nothing else of the version changes",
        until: RECORDS,
      },
    ],
    "test/finance-payouts-outage.test.ts": [
      {
        name: "another account starts its own; the old marker is retired, not due every minute",
        until: SINCE,
      },
    ],
    "test/finance-review.test.ts": [
      // The erase reaches the pending actions through records/erase.ts's instr().
      {
        name: "a guest's address is not kept in a closed Refunds row, which the erase reaches by Person only",
        until: RECORDS,
      },
      {
        name: "an erase between the close's read and its batch fails the close; retried, the name is gone",
        until: RECORDS,
      },
      // Reads April's entries, which the case before closes after its erase.
      {
        name: "a member granted finance:read reads over a read-scope MCP connection, never the file",
        until: RECORDS,
      },
    ],
    // Wraps env.DB in a Proxy to land the first close between the settings' read and batch.
    "test/finance-settings-guard.test.ts": [
      {
        name: "fails the settings change whole, and the first month stays the closed one",
        until: METER,
      },
    ],
    "test/invoices.test.ts": [
      // query.sql over rec_invoice runs as the query reader, which a test schema lacks (cos_q_none).
      {
        name: "rec_invoice carries numbers, states, amounts and ids, never an address, notes or bank details",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
      // Races a write with a proxy over D1's binding (env.DB).
      {
        name: "an operation whose read went stale meanwhile changes nothing, bill-to and delete included",
        until: "the foundation (part 3): the race hook",
      },
    ],
  },
};
