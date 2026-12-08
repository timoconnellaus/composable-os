// The staffing area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/carried-clock.test.ts",
    "test/roster-approvals.test.ts",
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
    "test/staffing-free.test.ts",
    "test/staffing-hours.test.ts",
    "test/staffing-leave-cost.test.ts",
    "test/staffing-leave.test.ts",
    "test/staffing-offers.test.ts",
    "test/staffing-pay-cost.test.ts",
    "test/staffing-pay-recorded-cost.test.ts",
    "test/staffing-pay-recorded.test.ts",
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
    "test/s58-5.test.ts": [
      // Settings read with JSON.parse over a jsonb column (records/windows.ts extensionSettingValues).
      {
        name: "nothing waiting: no summary",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "tells each approver once a day from 07:00 in one notice, never the person or anyone else, never a note",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
    ],
    "test/s58-7-with-rostering.test.ts": [
      // Settings read with JSON.parse over a jsonb column (records/windows.ts extensionSettingValues).
      {
        name: "its recordsTime switches recording on and off, for the job's pack's tools too",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "the job's pack's tools record against its job, its crew place and other work",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "a readers holder who does not roster cannot approve; a rosterer can; the holder still reads the job's time",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "Rostering's tools work as before: against the job, and other work",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
    ],
    "test/s58-7-without-rostering.test.ts": [
      // The transition history's write compares with `IS ?` (records/transitions.ts).
      {
        name: "takes time while its stage is open; refuses it won or lost, started, entered or corrected; open again, takes it again",
        until:
          "the records area (PR #839: records/transitions.ts writes `IS ?`, which Postgres refuses)",
      },
    ],
    "test/staff-names.test.ts": [
      // A publish compares a boolean with 1 (records/publish.ts).
      {
        name: "gives a plain target's id, title and order, and nothing for a target the rule refuses",
        until:
          "the records area (PR #839: records/publish.ts compares the boolean core_publish_version.current with 1)",
      },
    ],
    "test/staff-read.test.ts": [
      // A list ordered COLLATE NOCASE (list.ts).
      {
        name: "a draft is not found; the published version is read, unchanged by an edit until published again",
        until:
          "the records area (PR #839: list.ts orders a text field COLLATE NOCASE, which Postgres has not)",
      },
      // A publish compares a boolean with 1 (records/publish.ts).
      {
        name: "by slug, and by an old slug with where it is now",
        until:
          "the records area (PR #839: records/publish.ts compares the boolean core_publish_version.current with 1)",
      },
      {
        name: "filters and sorts on the published fields only",
        until:
          "the records area (PR #839: records/publish.ts compares the boolean core_publish_version.current with 1)",
      },
      {
        name: "an AI actor reads the published version too, never the working copy",
        until:
          "the records area (PR #839: records/publish.ts compares the boolean core_publish_version.current with 1)",
      },
      {
        name: "the public and customers do not reach the staff reads, and find no procedure",
        until:
          "the records area (PR #839: records/publish.ts compares the boolean core_publish_version.current with 1)",
      },
      {
        name: "a pack-role account reads published procedures, and is refused everything else as before",
        until:
          "the records area (PR #839: records/publish.ts compares the boolean core_publish_version.current with 1)",
      },
      // The content cache writes randomblob() (content/cache.ts).
      {
        name: "an object that does not declare staff read is not found, whoever asks",
        until:
          "the extensions area (PR #833: content/cache.ts writes randomblob(), which Postgres has not)",
      },
      {
        name: "on an object both public and staff read, the public never searches a staff-only field",
        until:
          "the extensions area (PR #833: content/cache.ts writes randomblob(), which Postgres has not)",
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
      // The transition history's write compares with `IS ?` (records/transitions.ts).
      {
        name: "a session that has ended is edited after its service's buffer grew",
        until:
          "the records area (PR #839: records/transitions.ts writes `IS ?`, which Postgres refuses)",
      },
      // A list ordered COLLATE NOCASE (list.ts).
      {
        name: "a weekly series naming a profile with no account makes its dates uncovered, failing nothing",
        until:
          "the records area (PR #839: list.ts orders a text field COLLATE NOCASE, which Postgres has not)",
      },
    ],
    "test/staffed-times-follow.test.ts": [
      // SQLite-only statement shapes (INSERT/UPDATE OR REPLACE) the case writes itself.
      {
        name: "copies on a REPLACE of the visit, and puts back a crew place's own times",
        until:
          "stage 67 step 14, the switch: the case runs SQLite's INSERT/UPDATE OR REPLACE statement shapes, which Postgres has no form of; rewritten to Postgres's shapes (upserts) then",
      },
      // The transition history's write compares with `IS ?` (records/transitions.ts).
      {
        name: "cancels crew places with their visit (states.follows) and frees their time",
        until:
          "the records area (PR #839: records/transitions.ts writes `IS ?`, which Postgres refuses)",
      },
      {
        name: "cancels and moves in one write a visit whose new time its crew is busy at",
        until:
          "the records area (PR #839: records/transitions.ts writes `IS ?`, which Postgres refuses)",
      },
    ],
    "test/staffed.test.ts": [
      // Settings read with JSON.parse over a jsonb column (records/windows.ts extensionSettingValues).
      {
        name: "answers not qualified, away and uncovered, and the audit row records them",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      // The transition history's write compares with `IS ?` (records/transitions.ts).
      {
        name: "claims nothing for a cancelled or trashed shift, or a coach with no account",
        until:
          "the records area (PR #839: records/transitions.ts writes `IS ?`, which Postgres refuses)",
      },
      {
        name: "refuses a live shift that ends at or before it starts, whoever writes it",
        until:
          "the records area (PR #839: records/transitions.ts writes `IS ?`, which Postgres refuses)",
      },
      // The approval reads the held action's jsonb input as text.
      {
        name: "refuses the assistant once approved, MCP and an import alike",
        until:
          "the platform area (PR #836: operations/approval.ts reads the pending action's jsonb input as text)",
      },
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
      // A list ordered COLLATE NOCASE (list.ts).
      {
        name: "generation leaves a date that would clash uncovered, kept as its own, and fails nothing",
        until:
          "the records area (PR #839: list.ts orders a text field COLLATE NOCASE, which Postgres has not)",
      },
      {
        name: "a series change that would double-book on any date is refused whole, naming the dates",
        until:
          "the records area (PR #839: list.ts orders a text field COLLATE NOCASE, which Postgres has not)",
      },
    ],
    "test/staffing-free.test.ts": [
      // The transition history's write compares with `IS ?` (records/transitions.ts).
      {
        name: "a customer books on a free time; off one, or for another length, is refused",
        until:
          "the records area (PR #839: records/transitions.ts writes `IS ?`, which Postgres refuses)",
      },
      {
        name: "a service that needs a room: one of its rooms, free then",
        until:
          "the records area (PR #839: records/transitions.ts writes `IS ?`, which Postgres refuses)",
      },
      // The transition history's write compares with `IS ?` (records/transitions.ts).
      {
        name: "a room the service does not list is never a customer's to take (review of PR #430)",
        until:
          "the records area (PR #839: records/transitions.ts writes `IS ?`, which Postgres refuses); an earlier case's cancel fails there, so its 09:00 booking stays and the time is not free",
      },
      {
        name: "a record the host makes for a customer meets the same check (a held booking)",
        until:
          "the records area (PR #839: records/transitions.ts writes `IS ?`, which Postgres refuses); an earlier case's cancel fails there, so its 09:00 booking stays and the time is not free",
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
      // The transition history's write compares with `IS ?` (records/transitions.ts).
      {
        name: "a shift's person hears when it changes time or is cancelled",
        until:
          "the records area (PR #839: records/transitions.ts writes `IS ?`, which Postgres refuses)",
      },
    ],
    "test/staffing-pay-cost.test.ts": [
      // Settings read with JSON.parse over a jsonb column (records/windows.ts extensionSettingValues).
      {
        name: "a person with 1,000 days of history, in a period of 10,000 shifts, reads their own only",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "the periods list is a handful of statements",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "its totals read the period's shifts, not the history",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "its lock reads the same, and writes its lines in a few statements",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
    ],
    "test/staffing-pay-recorded-cost.test.ts": [
      // Settings read with JSON.parse over a jsonb column (records/windows.ts extensionSettingValues).
      {
        name: "its totals read the period's entries and leave, not the year",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "its lock reads the same, and writes its lines in a few statements",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "a period of 10,000 entry lines is totalled in a few dozen statements",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
    ],
    "test/staffing-pay-recorded.test.ts": [
      // Settings read with JSON.parse over a jsonb column (records/windows.ts extensionSettingValues).
      {
        name: "counts the roster until the switch date is set",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "matches the fortnight worked out by hand",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "lists every approved leave day, of anyone, outside the totals",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "equal the pay holder's lines for them, with no approver's name, and their own leave",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "is refused while an entry or a leave request in the period waits",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "writes the lines and the leave as the preview had them",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "gives the same lines when reopened and locked again, unless something changed",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "appends the recorded columns to each line and lists the leave",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "is set only after the last locked period ends",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      // Settings read with JSON.parse over a jsonb column (records/windows.ts extensionSettingValues).
      {
        name: "is refused when an entry is opened after it read what waits",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse); the lock reads its settings before the read the case races",
      },
      {
        name: "is refused when an approved entry is reopened after it read what waits, in the same millisecond",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse); the lock reads its settings before the read the case races",
      },
      {
        name: "is refused when leave is requested after it read what waits",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse); the lock reads its settings before the read the case races",
      },
      // SQLite-only statement shapes (INSERT/UPDATE OR REPLACE) the case writes itself.
      {
        name: "refuses every change to an entry, a leave request or day and a balance entry in it",
        until:
          "stage 67 step 14, the switch: on Postgres the overlap trigger fires before the locked-period one (triggers run by name), and the case's UPDATE/INSERT OR REPLACE shapes have no Postgres form",
      },
    ],
    "test/staffing-time-approve.test.ts": [
      // Settings read with JSON.parse over a jsonb column (records/windows.ts extensionSettingValues).
      {
        name: "an approver, never an assistant or MCP, whatever is granted",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "nobody approves their own entry",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "within the tolerance at both ends, the host approves it and says so",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "the tolerance is the business's setting",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "time with no shift, and an approver's entry for someone, always wait",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "approved changed keeps the recorded times beside, and tells the person",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "all or none: an entry that does not wait, or a change that overlaps, approves nothing",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "rejected: the person is told (not why), corrects it, and it waits for an approver again",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "reopened while the period is open: it waits, and the host leaves it for an approver",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "match a fixture worked out by hand",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "an entry an approver sent back is never approved by the host, even with only its note changed",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "an entry an approver reopened or sent back is not withdrawn and entered again",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "the differences say nothing about why: no note and no approver's reason",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "the notices name no approver and no time",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "times the person rewrites on an approver's entry for them are theirs, and still wait",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "a correction after approval changed is what is recorded; a change of zone alone is refused",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "the tolerance is to the second: five minutes and one second late does not match",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "a finish the host marked missing, entered afterwards, waits for an approver",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
    ],
    "test/staffing-time-jobs-rostering.test.ts": [
      // Settings read with JSON.parse over a jsonb column (records/windows.ts extensionSettingValues).
      {
        name: "its recordsTime switches the pack's recording; other work is recorded",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "Rostering's tools record against the pack's job and other work, as before",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "a readers holder who does not roster cannot approve; a rosterer can",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "readers still read the job's time",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
    ],
    "test/staffing-time-jobs.test.ts": [
      // The transition history's write compares with `IS ?` (records/transitions.ts).
      {
        name: "open stage takes time; won or lost refuses it, started, entered or corrected; back to open takes it again",
        until:
          "the records area (PR #839: records/transitions.ts writes `IS ?`, which Postgres refuses)",
      },
    ],
    "test/staffing-time.test.ts": [
      // Settings read with JSON.parse over a jsonb column (records/windows.ts extensionSettingValues).
      {
        name: "on the host's clock, proposing the shift under way; one open entry at a time",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "no shift near: nothing proposed; null is other work, a live job is a job",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "a retried start with its key makes one entry",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "in the past, up to the setting's days back, never overlapping, never in a locked period",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "own entries only, before approval; a rejected one corrected waits again",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "a clocked entry whose times are changed is entered; an open one keeps the host's start",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "marked by the cron after the setting's hours past its shift, the person told, no finish written",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "with no shift, 14 hours after its start",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "a finish missing for longer than the days back can still be entered, or the entry withdrawn",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "the clock does not finish an entry inside a locked pay period",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "of two corrections at once, one is saved and the other fails: none answers what was not saved",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "an entry against a shift given to someone else since is not corrected as this person's",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "my time lists the open entry once",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "nobody records until the business switches recording on",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "twenty starts at once leave one open entry",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
      {
        name: "refused against someone else's shift, a cancelled one, and a record that declares no workedOn",
        until:
          "the records area (PR #839: records/windows.ts extensionSettingValues reads core_extension_settings.value with JSON.parse)",
      },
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
  },
};
