// The finance area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

const RECORDS = "the records area";

export const area: PostgresArea = {
  files: [
    "test/accounting-settings.test.ts",
    "test/finance-close-batch.test.ts",
    "test/finance-day-summaries.test.ts",
    "test/finance-first-month.test.ts",
    "test/finance-invoices.test.ts",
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
  },
};
