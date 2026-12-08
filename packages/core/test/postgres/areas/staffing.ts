// The staffing area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/carried-clock.test.ts",
    "test/practitioner-principal.test.ts",
    "test/roster-approvals.test.ts",
    "test/s58-3.test.ts",
    "test/s58-5.test.ts",
    "test/s58-7-with-rostering.test.ts",
    "test/s58-7-without-rostering.test.ts",
    "test/staff-invites.test.ts",
    "test/staff-names.test.ts",
    "test/staff-read.test.ts",
    "test/staffed-cost.test.ts",
    "test/staffed-margins.test.ts",
    "test/staffed-times-follow-cost.test.ts",
    "test/staffed-times-follow.test.ts",
    "test/staffed.test.ts",
    "test/staffing-feed-cost.test.ts",
    "test/staffing-feed.test.ts",
    "test/staffing-free.test.ts",
    "test/staffing-hours.test.ts",
    "test/staffing-leave-cost.test.ts",
    "test/staffing-leave.test.ts",
    "test/staffing-offers.test.ts",
    "test/staffing-pay-cost.test.ts",
    "test/staffing-pay-recorded-cost.test.ts",
    "test/staffing-pay-recorded.test.ts",
    "test/staffing-pay.test.ts",
    "test/staffing-time-approve-cost.test.ts",
    "test/staffing-time-approve.test.ts",
    "test/staffing-time-cost.test.ts",
    "test/staffing-time-jobs-rostering.test.ts",
    "test/staffing-time-jobs.test.ts",
    "test/staffing-time-summary.test.ts",
    "test/staffing-time.test.ts",
    "test/time-local.test.ts",
    "test/whole-day-windows.test.ts",
  ],
  knownFailures: {
    "test/s58-3.test.ts": [
      // SQLite-only statement shapes (INSERT/UPDATE OR REPLACE) the case writes itself.
      {
        name: "then refuses every change of an entry dated in it, by every statement shape",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
    ],
    "test/staffed-margins.test.ts": [
      // SQLite-only statement shapes (INSERT/UPDATE OR REPLACE) the case writes itself.
      {
        name: "follows every statement shape on the service's table",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
      {
        name: "keeps a profile's account while a session not ended names it, for every statement shape",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
    ],
    "test/staffed-times-follow.test.ts": [
      // SQLite-only statement shapes (INSERT/UPDATE OR REPLACE) the case writes itself.
      {
        name: "copies on a REPLACE of the visit, and puts back a crew place's own times",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
    ],
    "test/staffed.test.ts": [
      // SQLite-only statement shapes (INSERT/UPDATE OR REPLACE) the case writes itself.
      {
        name: "refuses an overlap written to the shift's own table, whatever the statement",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
      {
        name: "refuses an overlap written to the claims themselves, whatever the statement",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
      {
        name: "follows the coach profile holding the account, whatever the statement",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
    ],
    "test/staffing-leave.test.ts": [
      // SQLite-only statement shapes (INSERT/UPDATE OR REPLACE) the case writes itself.
      {
        name: "nothing in the ledger is changed, removed or replaced, by any statement",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
      {
        name: "what was asked never changes, and an approved request is never deleted",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
    ],
    "test/staffing-offers.test.ts": [
      // SQLite-only statement shapes (INSERT/UPDATE OR REPLACE) the case writes itself.
      {
        name: "a rosterer's reassignment cancels the open offer, tells its offerer, and a take then fails",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
    ],
    "test/staffing-pay-recorded.test.ts": [
      // SQLite-only statement shapes (INSERT/UPDATE OR REPLACE) the case writes itself.
      {
        name: "refuses every change to an entry, a leave request or day and a balance entry in it",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
    ],
    "test/staffing-pay.test.ts": [
      // SQLite-only statement shapes (INSERT/UPDATE OR REPLACE) the case writes itself.
      {
        name: "holds against raw statements: REPLACE, upserts, UPDATE OR REPLACE, deletes",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
    ],
    "test/staffing-time.test.ts": [
      // SQLite-only statement shapes (INSERT/UPDATE OR REPLACE) the case writes itself.
      {
        name: "every statement shape: insert, replace, upsert, update and update or replace",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
    ],
  },
};
