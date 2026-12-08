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
      // Extension settings are read with JSON.parse over jsonb (operations/extension-ui.ts storedSettings).
      {
        name: "is refused inside or before the last stored period, and taken after it",
        until:
          "the extensions area (PR #833: operations/extension-ui.ts storedSettings reads the settings' jsonb with JSON.parse, so extensionSettings.update fails)",
      },
      // Extension settings are read with JSON.parse over jsonb (operations/extension-ui.ts storedSettings).
      {
        name: "counts approved entries, the roster where nothing was approved, exactly as by hand",
        until:
          "the extensions area (PR #833: operations/extension-ui.ts storedSettings reads the settings' jsonb with JSON.parse, so extensionSettings.update fails); recordedFrom is never set, so pay counts the roster",
      },
      {
        name: "locks the lines and stores every approved leave day, counted or not",
        until:
          "the extensions area (PR #833: operations/extension-ui.ts storedSettings reads the settings' jsonb with JSON.parse, so extensionSettings.update fails); recordedFrom is never set, so pay counts the roster",
      },
      {
        name: "appends the recorded columns to each line and adds a leave section",
        until:
          "the extensions area (PR #833: operations/extension-ui.ts storedSettings reads the settings' jsonb with JSON.parse, so extensionSettings.update fails); recordedFrom is never set, so pay counts the roster",
      },
      // SQLite-only statement shapes (INSERT/UPDATE OR REPLACE) the case writes itself.
      {
        name: "then refuses every change of an entry dated in it, by every statement shape",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
    ],
    "test/staff-read.test.ts": [
      // Publishing writes json_extract, the content cache randomblob() (content/).
      {
        name: "a draft is not found; the published version is read, unchanged by an edit until published again",
        until:
          "the extensions area (PR #833: content/published-text.ts writes json_extract and content/cache.ts randomblob(), which Postgres has not)",
      },
      {
        name: "by slug, and by an old slug with where it is now",
        until:
          "the extensions area (PR #833: content/published-text.ts writes json_extract and content/cache.ts randomblob(), which Postgres has not)",
      },
      {
        name: "filters and sorts on the published fields only",
        until:
          "the extensions area (PR #833: content/published-text.ts writes json_extract and content/cache.ts randomblob(), which Postgres has not)",
      },
      {
        name: "an object that does not declare staff read is not found, whoever asks",
        until:
          "the extensions area (PR #833: content/published-text.ts writes json_extract and content/cache.ts randomblob(), which Postgres has not)",
      },
      {
        name: "an AI actor reads the published version too, never the working copy",
        until:
          "the extensions area (PR #833: content/published-text.ts writes json_extract and content/cache.ts randomblob(), which Postgres has not)",
      },
      {
        name: "the public and customers do not reach the staff reads, and find no procedure",
        until:
          "the extensions area (PR #833: content/published-text.ts writes json_extract and content/cache.ts randomblob(), which Postgres has not)",
      },
      {
        name: "on an object both public and staff read, the public never searches a staff-only field",
        until:
          "the extensions area (PR #833: content/published-text.ts writes json_extract and content/cache.ts randomblob(), which Postgres has not)",
      },
      {
        name: "a pack-role account reads published procedures, and is refused everything else as before",
        until:
          "the extensions area (PR #833: content/published-text.ts writes json_extract and content/cache.ts randomblob(), which Postgres has not)",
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
      // Extension settings are read with JSON.parse over jsonb (operations/extension-ui.ts storedSettings).
      {
        name: "is set only after the last locked period ends",
        until:
          "the extensions area (PR #833: operations/extension-ui.ts storedSettings reads the settings' jsonb with JSON.parse, so extensionSettings.update fails)",
      },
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
    "test/whole-day-windows.test.ts": [
      // The order's place is read from a list ordered COLLATE NOCASE (operations/location.ts).
      {
        name: "Sydney, until 2026-12-10: 23:30 local on the 10th buys, midnight is refused (ex. 1, 5)",
        until: "the bookings area (PR #838: operations/location.ts orders by name COLLATE NOCASE)",
      },
      {
        name: "Sydney, from 2026-12-10: 23:59 local on the 9th is refused, midnight buys (ex. 2)",
        until: "the bookings area (PR #838: operations/location.ts orders by name COLLATE NOCASE)",
      },
      {
        name: "Los Angeles, until 2026-12-10: 23:30 local on the 10th buys, midnight is refused (ex. 3)",
        until: "the bookings area (PR #838: operations/location.ts orders by name COLLATE NOCASE)",
      },
      {
        name: "follows a later change to the business's zone: nothing is stored (ex. 10)",
        until: "the bookings area (PR #838: operations/location.ts orders by name COLLATE NOCASE)",
      },
      {
        name: "Sydney, balance due 2026-12-10: the order stores 2026-12-10T12:59:59.999Z (ex. 8)",
        until: "the bookings area (PR #838: operations/location.ts orders by name COLLATE NOCASE)",
      },
      {
        name: "an order already stored keeps its balance_due_at (ex. 9)",
        until: "the bookings area (PR #838: operations/location.ts orders by name COLLATE NOCASE)",
      },
    ],
    // Erasing scans extension text with coalesce(column, '') on a jsonb column (records/erase-subject.ts).
    "test/practitioner-principal.test.ts": [
      {
        name: "erasing the Person removes the account, its sessions and the codes sent to its address",
        until: "the records area (second pass): src/records/erase-subject.ts",
      },
    ],
  },
};
