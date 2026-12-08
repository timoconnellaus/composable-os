// The messaging area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
//
// Known failures: "the foundation's statement meter" is a case that meters D1's own binding
// (rows_read, a Proxy over env.DB, EXPLAIN QUERY PLAN), which the Postgres run has not; another
// area's name is a case stopped by a SQLite form in that area's source (named after it).
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/archetype-mark.test.ts",
    "test/automation-summary.test.ts",
    "test/automations.test.ts",
    "test/daily-digest.test.ts",
    "test/digest.test.ts",
    "test/host-mail.test.ts",
    "test/inbox-cost.test.ts",
    "test/inbox-saved-replies.test.ts",
    "test/inbox.test.ts",
    "test/journey-birthday.test.ts",
    "test/journey-signals.test.ts",
    "test/journeys.test.ts",
    "test/notification-delivery.test.ts",
    "test/notifications.test.ts",
    "test/outbound.test.ts",
    "test/routine-mail-review.test.ts",
    "test/routine-mail-standing.test.ts",
    "test/routine-mail.test.ts",
    "test/routine-messages.test.ts",
    "test/routines.test.ts",
    "test/sync.test.ts",
  ],
  knownFailures: {
    "test/daily-digest.test.ts": [
      {
        name: "reads the last day's changes through the audit time index, bounded, once per tick",
        until: "the foundation's statement meter",
      },
    ],
    "test/host-mail.test.ts": [
      {
        name: "is not asked for while an admin's connection is chosen",
        until: "the outside area (customers/settings.ts: JSON.parse of a bare-string setting)",
      },
    ],
    "test/inbox-cost.test.ts": [
      {
        name: "lists the inbox in the same statements for 2 conversations as for 60",
        until: "the foundation's statement meter",
      },
      {
        name: "a page of the inbox walks its sort index: 300 open conversations cost what 20 do",
        until: "the foundation's statement meter",
      },
      {
        name: "reads a conversation in the same statements for 1 message as for 400",
        until: "the foundation's statement meter",
      },
      {
        name: "erases a Person with 1,200 messages in a bounded batch",
        until: "the foundation's statement meter",
      },
    ],
    "test/inbox-saved-replies.test.ts": [
      {
        name: "the host fills the slots from the conversation, the caller and the business",
        until: "the bookings area (operations/location.ts: COLLATE NOCASE)",
      },
      {
        name: "filling one for a private conversation the caller may not read is not found",
        until: "the ai area (ai/summaries.ts: json_each over core_ai_summary.sources)",
      },
      {
        name: "a private conversation is not found to file for a member who does not have it",
        until: "the ai area (ai/summaries.ts: json_each over core_ai_summary.sources)",
      },
      {
        name: "lists a page in the same statements for 3 saved replies as for 150",
        until: "the foundation's statement meter",
      },
    ],
    "test/inbox.test.ts": [
      {
        name: "refuses a mention of someone who cannot read the conversation",
        until: "the ai area (ai/summaries.ts: json_each over core_ai_summary.sources)",
      },
      {
        name: "is absent for a member who does not have it in every read path",
        until: "the ai area (ai/summaries.ts: json_each over core_ai_summary.sources)",
      },
      {
        name: "reassigning moves who sees it; unmarking puts it back in search",
        until: "the ai area (ai/summaries.ts: json_each over core_ai_summary.sources)",
      },
      {
        name: "only a person marks or unmarks it, and every mark is audited",
        until: "the ai area (ai/summaries.ts: json_each over core_ai_summary.sources)",
      },
      {
        name: "a pack-role account reads nothing of the inbox",
        until: "the ai area (ai/summaries.ts: json_each over core_ai_summary.sources)",
      },
      {
        name: "6: a failed take says nothing about a conversation the caller may no longer read",
        until: "the ai area (ai/summaries.ts: json_each over core_ai_summary.sources)",
      },
      {
        name: "1: marking a conversation private deletes the summaries built from its messages",
        until:
          "the ai area (ai/summaries.ts: SELECT DISTINCT … ORDER BY an expression not selected)",
      },
      {
        name: "removes a Person's conversations, their messages and notes, and the bodies in R2",
        until: "the outside area (customers/accounts.ts, visibility/guardians.ts: instr)",
      },
      {
        name: "2: erase deletes an unknown sender's conversation from one of the Person's addresses",
        until: "the outside area (customers/accounts.ts, visibility/guardians.ts: instr)",
      },
      {
        name: "the Trash purge deletes a purged Person's conversations",
        until:
          "the bookings area (agreements/people.ts: json_each, json_group_array on dependant_ids)",
      },
      {
        name: "a merge moves the merged Person's conversations to the survivor",
        until: "the outside area (visibility/notes.ts: SELECT NULL WHERE 0)",
      },
    ],
    "test/journey-birthday.test.ts": [
      {
        name: "reads one indexed statement a page, however many People",
        until: "the foundation's statement meter",
      },
      {
        name: "person.setBirthday carries the guard: a batch planned from a stale read is refused",
        until: "the foundation's statement meter",
      },
      {
        name: "erase removes the birthday and its mark",
        until: "the records area (records/erase.ts: instr over jsonb)",
      },
      {
        name: "a merge keeps the survivor's birthday, or takes the duplicate's with its mark",
        until: "the outside area (visibility/notes.ts: SELECT NULL WHERE 0)",
      },
      {
        name: "an AI's merge may not replace the member's birthday with one it set",
        until: "the outside area (visibility/notes.ts: SELECT NULL WHERE 0)",
      },
      {
        name: "an AI's merge that leaves the member's birthday as it is goes on",
        until: "the outside area (outside/erase.ts: json_each over m.candidates)",
      },
    ],
    "test/journey-signals.test.ts": [
      {
        name: "an AI's write a person approves records `person`; the queue's dry run records nothing",
        until: "the platform area (operations/approval.ts: JSON.parse of the jsonb input)",
      },
      {
        name: "a create and a move write the Person's rows in the write's batch, one per signal",
        until: "the records area (records/transitions.ts: `IS ?`)",
      },
      {
        name: "an AI's write records the cause's standing as AI",
        until: "the records area (records/transitions.ts: `IS ?`)",
      },
      {
        name: "their rows go with them (the review of PR #371)",
        until: "the records area (records/transitions.ts: `IS ?`)",
      },
      {
        name: "merge moves the duplicate's signals to the survivor, keeping the later of each",
        until: "the records area (records/transitions.ts: `IS ?`)",
      },
      {
        name: "erase deletes the Person's signals",
        until: "the records area (records/erase.ts: instr over jsonb)",
      },
    ],
    "test/journeys.test.ts": [
      {
        name: "runs a handful of statements, each with few bound variables",
        until: "the foundation's statement meter",
      },
      {
        name: "an AI's draft cannot run until a person publishes it; its publish is a request a person with the right approves, never the adjudicator",
        until: "the platform area (operations/approval.ts: JSON.parse of the jsonb input)",
      },
      {
        name: "an AI's manual entry no person approved is the AI's; one a person approved is the person's",
        until: "the platform area (operations/approval.ts: JSON.parse of the jsonb input)",
      },
      {
        name: "an AI's entry is approved only by someone who may add people (finding 4)",
        until: "the platform area (operations/approval.ts: JSON.parse of the jsonb input)",
      },
      {
        name: "erase removes a Person's entries and step log",
        until: "the records area (records/erase.ts: instr over jsonb)",
      },
      {
        name: "purging a Person from the Trash removes their entries and step log (finding 3)",
        until: "the bookings area (agreements: json_group_array over dependant_ids)",
      },
    ],
    "test/notification-delivery.test.ts": [
      {
        name: "a tick reads about its new rows, through indexes, not the tables",
        until: "the foundation's statement meter",
      },
      { name: "an idle tick reads a handful of rows", until: "the foundation's statement meter" },
      {
        name: "the digest reads its people and their last day through the primary key and user indexes",
        until: "the foundation's statement meter",
      },
      {
        name: "a route match reads its settings, the ledger key and the record by primary key",
        until: "the foundation's statement meter",
      },
      {
        name: "purges the ledger after 90 days in index-ordered chunks",
        until: "the foundation's statement meter",
      },
    ],
    "test/notifications.test.ts": [
      {
        name: "lists a page and counts unread through the user indexes",
        until: "the foundation's statement meter",
      },
      {
        name: "reads about a page, not the table, per list and unread count",
        until: "the foundation's statement meter",
      },
      {
        name: "purges notifications older than 90 days in index-ordered chunks",
        until: "the foundation's statement meter",
      },
    ],
    "test/outbound.test.ts": [
      {
        name: "joins the caller's change set next to CRM changes and shows the gatekeeper's description",
        until: "the platform area (operations/approval.ts: JSON.parse of jsonb columns)",
      },
      {
        name: "depends on a provisional CRM id it mentions, and rejection cascades to it",
        until: "the platform area (operations/approval.ts: JSON.parse of jsonb columns)",
      },
    ],
    "test/routine-mail-review.test.ts": [
      {
        name: "a Person's erase deletes the rows about them, those sent to a guardian included",
        until: "the records area (records/erase.ts: instr over jsonb)",
      },
    ],
    "test/routines.test.ts": [
      {
        name: "is a person's button: the assistant cannot, and pressing twice makes one",
        until:
          "the ai area (assistant/routines.ts: JSON.parse of the jsonb definition and settings)",
      },
      {
        name: "pauses, snoozes, resumes, edits and deletes",
        until:
          "the ai area (assistant/routines.ts: JSON.parse of the jsonb definition and settings)",
      },
      {
        name: "runs plain gates first: a plain miss never reaches the judge",
        until: "the records area (filter.ts: COLLATE NOCASE)",
      },
      {
        name: "asks a typed check over the event, in the person's words",
        until: "the records area (filter.ts: COLLATE NOCASE)",
      },
      {
        name: "stops on a no, an unclear answer and a judge that cannot answer",
        until: "the records area (filter.ts: COLLATE NOCASE)",
      },
      {
        name: "takes the subject out of the routine, and pauses it",
        until: "the records area (records/erase.ts: instr over jsonb)",
      },
    ],
    "test/sync.test.ts": [
      {
        name: "hides a synced activity from everyone but its owner, including search",
        until: "the ai area (ai/summaries.ts: json_each written out, and over sources)",
      },
      {
        name: "a 50-message batch stays on indexes, whatever the table sizes",
        until: "the foundation's statement meter",
      },
    ],
  },
};
