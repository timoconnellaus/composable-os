// The outside area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/audiences.test.ts",
    "test/customer-accounts.test.ts",
    "test/customer-email-change.test.ts",
    "test/customer-erase.test.ts",
    "test/customer-sdk.test.ts",
    "test/customer-staff.test.ts",
    "test/customer-tool-fields.test.ts",
    "test/customer-via.test.ts",
    "test/form-questions.test.ts",
    "test/native-redirects.test.ts",
    "test/outside-file-review.test.ts",
    "test/outside-file.test.ts",
    "test/outside.test.ts",
    "test/owner-client-approval.test.ts",
    "test/public-scope.test.ts",
    "test/signed-in-scope.test.ts",
    "test/visibility-one-seam.test.ts",
  ],
  knownFailures: {
    "test/audiences.test.ts": [
      // person.list sorts with COLLATE NOCASE (src/list.ts).
      {
        name: "existing operations are unaffected",
        until: "the records area",
      },
    ],
    "test/customer-email-change.test.ts": [
      // a Proxy over env.DB.
      {
        name: "a Person with twenty addresses changes theirs with every statement under 100 variables",
        until: "the foundation's statement meter",
      },
      // records/erase.ts reads core_pending_action with instr.
      {
        name: "A moves away from an address, B signs up with it, erasing A leaves B's account",
        until: "the records area",
      },
      // records/erase.ts reads core_pending_action with instr.
      {
        name: "the same holds for an address staff moved by editing A's emails",
        until: "the records area",
      },
      // records/erase.ts reads core_pending_action with instr.
      {
        name: "an account signed up with A's old address and not linked yet is not A's either",
        until: "the records area",
      },
      // records/erase.ts reads core_pending_action with instr.
      {
        name: "an address A moved away from that nobody took is erased with A",
        until: "the records area",
      },
    ],
    "test/customer-erase.test.ts": [
      // records/erase.ts reads core_pending_action with instr.
      {
        name: "erasing the person closes the request (audited) and deletes it",
        until: "the records area",
      },
      // records/erase.ts reads core_pending_action with instr.
      {
        name: "leaves no customer row, session, code, invite or request, and lists the address as erased",
        until: "the records area",
      },
      // a merge reads sqlite_master GLOB 'x_*' (records/relations.ts, records/erase-stores.ts).
      {
        name: "moves the duplicate's account to the survivor",
        until: "the records area",
      },
      // a merge reads sqlite_master GLOB 'x_*' (records/relations.ts, records/erase-stores.ts).
      {
        name: "once staff disable one, deletes the disabled account and keeps the other on the survivor",
        until: "the records area",
      },
      // a merge reads sqlite_master GLOB 'x_*' (records/relations.ts, records/erase-stores.ts).
      {
        name: "links an account waiting for the merge to the survivor",
        until: "the records area",
      },
      // a merge reads sqlite_master GLOB 'x_*' (records/relations.ts, records/erase-stores.ts).
      {
        name: "leaves a waiting account waiting when the survivor already has one",
        until: "the records area",
      },
      // a merge reads sqlite_master GLOB 'x_*' (records/relations.ts, records/erase-stores.ts).
      {
        name: "moves the duplicate's erase request to the survivor",
        until: "the records area",
      },
    ],
    "test/customer-sdk.test.ts": [
      // list.ts NOCASE.
      {
        name: "an object reconciled with a customer key is read by its customer through the seam",
        until: "the records area",
      },
    ],
    "test/customer-staff.test.ts": [
      // operations/audit.ts writes IN (SELECT NULL WHERE 0).
      {
        name: "shows a customer's call by their account's address, and filters by actor customer",
        until: "the records area",
      },
    ],
    "test/customer-via.test.ts": [
      // my.list: list.ts NOCASE.
      {
        name: "a member reads every class's shared fields, and the room of the class they hold a pass for",
        until: "the records area",
      },
      // my.list: list.ts NOCASE.
      {
        name: "another member reads the shared fields only, and cannot find the room by filtering",
        until: "the records area",
      },
      // operations/location.ts orders by name COLLATE NOCASE.
      {
        name: "is filled with the deployment's zone, and a record without one still takes an unrelated edit",
        until: "the bookings area",
      },
    ],
    "test/outside-file-review.test.ts": [
      // person.erase: records/erase.ts concatenates jsonb with ||.
      {
        name: "keeps nothing of them: hidden characters, compatibility forms, case, quotes, brackets, a new id",
        until: "the records area",
      },
      // person.erase: records/erase.ts concatenates jsonb with ||.
      {
        name: "drops a booking whose row gives a new id and an erased person's address",
        until: "the records area",
      },
      // builds a Proxy over env.DB.
      {
        name: "fails the whole batch: the erased row is not put back, and the load is told to run the dry run again",
        until: "the foundation's statement meter",
      },
      // builds a Proxy over env.DB.
      {
        name: "fails it too for a link or an unlink in between",
        until: "the foundation's statement meter",
      },
    ],
    "test/outside-file.test.ts": [
      // person.erase: records/erase.ts concatenates jsonb columns of core_pending_action with ||.
      {
        name: "keeps nothing of them by the same ref, a new ref on their address, or their ref on a new address, and says how many",
        until: "the records area",
      },
      // person.erase: records/erase.ts concatenates jsonb with ||.
      {
        name: "drops an erased member's bookings and an erased coach from a timetable, and scrubs the coach's name from titles",
        until: "the records area",
      },
    ],
    "test/outside.test.ts": [
      // query.sql gives internal, not invalid_input, on Postgres (operations/query.ts).
      {
        name: "keeps the copy out of query.sql",
        until: "the extensions area",
      },
      // import.csv.commit inserts with json_extract FROM json_each (operations/import.ts).
      {
        name: "links an unlinked outside person when an import or a restore gives a Person their address",
        until: "the records area",
      },
    ],
    "test/owner-client-approval.test.ts": [
      // approving a queued person.create loses its input (A person needs a name or an email).
      {
        name: "approves any other action from the phone, and the setup action from a browser",
        until: "the platform area",
      },
    ],
    "test/signed-in-scope.test.ts": [
      // my.list: list.ts NOCASE.
      {
        name: "a customer reads their own and the shared, never another's, with no more than declared",
        until: "the records area",
      },
      // my.list: list.ts NOCASE.
      {
        name: "an object every signed-in customer reads alone is read-only, and the public read none of it",
        until: "the records area",
      },
      // my.list: list.ts NOCASE.
      {
        name: "a relation a customer sets points only at what they can see",
        until: "the records area",
      },
    ],
  },
};
