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
        name: "lists a page in the same statements for 3 saved replies as for 150",
        until: "the foundation's statement meter",
      },
    ],
    "test/inbox.test.ts": [
      {
        name: "is absent for a member who does not have it in every read path",
        until: "the ai area (ai/summaries.ts: json_each over core_ai_summary.sources)",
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
    ],
    "test/journeys.test.ts": [
      {
        name: "runs a handful of statements, each with few bound variables",
        until: "the foundation's statement meter",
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
    "test/sync.test.ts": [
      {
        name: "a 50-message batch stays on indexes, whatever the table sizes",
        until: "the foundation's statement meter",
      },
    ],
  },
};
