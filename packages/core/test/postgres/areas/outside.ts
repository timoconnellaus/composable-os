// The outside area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/access.test.ts",
    "test/account-delete.test.ts",
    "test/audiences-isolation.test.ts",
    "test/audiences.test.ts",
    "test/claimants.test.ts",
    "test/contact-senders.test.ts",
    "test/contact.test.ts",
    "test/customer-accounts.test.ts",
    "test/customer-calendar-feed.test.ts",
    "test/customer-email-change.test.ts",
    "test/customer-erase.test.ts",
    "test/customer-fields.test.ts",
    "test/customer-pipeline.test.ts",
    "test/customer-sdk.test.ts",
    "test/customer-staff.test.ts",
    "test/customer-tool-fields.test.ts",
    "test/customer-via.test.ts",
    "test/device-caller.test.ts",
    "test/form-questions.test.ts",
    "test/intake-forms-pack.test.ts",
    "test/intake-links.test.ts",
    "test/intake.test.ts",
    "test/me-attention.test.ts",
    "test/me-my.test.ts",
    "test/me-portal.test.ts",
    "test/native-redirects.test.ts",
    "test/outside-bounds.test.ts",
    "test/outside-erase-scenarios.test.ts",
    "test/outside-erase.test.ts",
    "test/outside-file-bounds.test.ts",
    "test/outside-file-review.test.ts",
    "test/outside-file.test.ts",
    "test/outside-ingest-cost.test.ts",
    "test/outside.test.ts",
    "test/owner-client-approval.test.ts",
    "test/public-limits.test.ts",
    "test/public-scope.test.ts",
    "test/public-when-all.test.ts",
    "test/publish-requests.test.ts",
    "test/publishable-author.test.ts",
    "test/publishable.test.ts",
    "test/published-text.test.ts",
    "test/signed-in-scope.test.ts",
    "test/user-email.test.ts",
    "test/user.test.ts",
    "test/visibility-one-seam.test.ts",
  ],
  knownFailures: {
    "test/account-delete.test.ts": [
      // records/transitions.ts writes `state IS ?` (a transition on Postgres).
      {
        name: "says what will end, what is cancelled and what stays for staff, and changes nothing",
        until: "the records area",
      },
      // records/transitions.ts writes `state IS ?` (a transition on Postgres).
      {
        name: "shows only the caller's own: another member's subscription, orders and visits never",
        until: "the records area",
      },
      // records/transitions.ts writes `state IS ?` (a transition on Postgres).
      {
        name: "ends the subscription at the period's end, cancels the order, disables and tells admins",
        until: "the records area",
      },
      // records/transitions.ts writes `state IS ?` (a transition on Postgres).
      {
        name: "is refused when the preview changed meanwhile, and without the preview's expect",
        until: "the records area",
      },
      // records/transitions.ts writes `state IS ?` (a transition on Postgres).
      {
        name: "leaves the account as it was when the provider refuses",
        until: "the records area",
      },
      // records/transitions.ts writes `state IS ?` (a transition on Postgres).
      {
        name: "the preview reads a fixed number, and the confirm with the most it acts on stays in bounds",
        until: "the records area",
      },
    ],
    "test/audiences.test.ts": [
      // person.list sorts with COLLATE NOCASE (src/list.ts).
      {
        name: "existing operations are unaffected",
        until: "the records area",
      },
    ],
    "test/claimants.test.ts": [
      // a transition: records/transitions.ts `IS ?`, or the erase in records/erase.ts.
      {
        name: "takes a place when booked, gives it back when cancelled, keeps it when attended",
        until: "the records area",
      },
      // a transition: records/transitions.ts `IS ?`, or the erase in records/erase.ts.
      {
        name: "holds a place while pending; the host takes it or gives it back",
        until: "the records area",
      },
      // a transition: records/transitions.ts `IS ?`, or the erase in records/erase.ts.
      {
        name: "refuses a second, and allows one again once the first is cancelled",
        until: "the records area",
      },
      // a transition: records/transitions.ts `IS ?`, or the erase in records/erase.ts.
      {
        name: "resolves a customer's cancel to on-time or late by the host's clock, and says which in a dry run",
        until: "the records area",
      },
      // a transition: records/transitions.ts `IS ?`, or the erase in records/erase.ts.
      {
        name: "resolves the assistant's cancel for a member by the clock, as the member's own",
        until: "the records area",
      },
      // a transition: records/transitions.ts `IS ?`, or the erase in records/erase.ts.
      {
        name: "erasing a Person gives back the places their bookings held, kept or deleted",
        until: "the records area",
      },
      // a transition: records/transitions.ts `IS ?`, or the erase in records/erase.ts.
      {
        name: "Trash of a claimant holds at commit: a place taken in the same batch fails it",
        until: "the records area",
      },
      // a transition: records/transitions.ts `IS ?`, or the erase in records/erase.ts.
      {
        name: "refuses to change claims while records are in a state they name, naming them",
        until: "the records area",
      },
    ],
    "test/contact.test.ts": [
      // person.erase: records/erase.ts instr and jsonb ||.
      {
        name: "erase deletes a Person's choices; a number's STOP stays as a hash",
        until: "the records area",
      },
      // a merge reads sqlite_master GLOB 'x_*' (records/relations.ts).
      {
        name: "a stop on the duplicate stays a stop the survivor's later choices do not undo (B1)",
        until: "the records area",
      },
      // a merge reads sqlite_master GLOB 'x_*' (records/relations.ts).
      {
        name: "a stop on one side and a later member's off on the other is still a stop (B1)",
        until: "the records area",
      },
      // a merge reads sqlite_master GLOB 'x_*' (records/relations.ts).
      {
        name: "a stop link of the merged-away Person stops the survivor; one of a Person in the Trash does nothing (B2)",
        until: "the records area",
      },
      // a merge reads sqlite_master GLOB 'x_*' (records/relations.ts).
      {
        name: "a merge keeps the later choice, and a stop on either side",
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
    "test/customer-fields.test.ts": [
      // my.list: list.ts COLLATE NOCASE.
      {
        name: "holds exactly the listed fields, for a list and for one record",
        until: "the records area",
      },
      // my.list: list.ts COLLATE NOCASE.
      {
        name: "filtering and sorting on listed fields work, over the caller's rows only",
        until: "the records area",
      },
      // my.list: list.ts COLLATE NOCASE.
      {
        name: "shows nothing through a declaration that does not hold together",
        until: "the records area",
      },
    ],
    "test/customer-pipeline.test.ts": [
      // pipeline.ts counts reads with max() of two timestamptz into core_audit_read_counts.
      {
        name: "reads are counted per account and operation, not audited row by row",
        until: "the foundation",
      },
      // my.list: list.ts COLLATE NOCASE.
      {
        name: "a customer is limited per account and per operation, before any work is done",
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
    "test/intake-forms-pack.test.ts": [
      // records/transitions.ts writes `state IS ?` (a transition on Postgres).
      {
        name: "is opened by slug, and not found once closed, or for customers only, by the public",
        until: "the records area",
      },
      // records/transitions.ts writes `state IS ?` (a transition on Postgres).
      {
        name: "is still found by its old address after a person changes it (a printed QR code)",
        until: "the records area",
      },
      // records/transitions.ts writes `state IS ?` (a transition on Postgres).
      {
        name: "is given by id or slug, not both",
        until: "the records area",
      },
      // records/transitions.ts writes `state IS ?` (a transition on Postgres).
      {
        name: "is titled after its form, keeps the rating and marks a ticked 'keep me updated'",
        until: "the records area",
      },
      // records/transitions.ts writes `state IS ?` (a transition on Postgres).
      {
        name: "is turned away over the pack's hourly cap, a setting a person approves",
        until: "the records area",
      },
      // records/transitions.ts writes `state IS ?` (a transition on Postgres).
      {
        name: "keeps the Person's latest answer on submit; an unconfirmed address only fills a missing one",
        until: "the records area",
      },
    ],
    "test/intake-links.test.ts": [
      // person.erase: records/erase.ts.
      {
        name: "deletes a Person's links and their tokens",
        until: "the records area",
      },
    ],
    "test/me-my.test.ts": [
      // my.list and me.get: list.ts COLLATE NOCASE.
      {
        name: "returns the caller's own Person, only the listed fields, in staff shape",
        until: "the records area",
      },
      // my.list and me.get: list.ts COLLATE NOCASE.
      {
        name: "read the caller's own records of an object that declares a customer",
        until: "the records area",
      },
      // my.list and me.get: list.ts COLLATE NOCASE.
      {
        name: "read the caller's own Person, and only theirs",
        until: "the records area",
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
    "test/public-limits.test.ts": [
      // guesses.ts: window_start and wrong ambiguous in ON CONFLICT DO UPDATE.
      {
        name: "after 20 wrong, that account is refused codes, right or wrong; another account is not",
        until: "the ai area",
      },
      // guesses.ts: window_start and wrong ambiguous in ON CONFLICT DO UPDATE.
      {
        name: "a guest by their order; a guest naming none by address, at 50; a shared bucket never",
        until: "the ai area",
      },
      // guesses.ts: window_start and wrong ambiguous in ON CONFLICT DO UPDATE.
      {
        name: "a right code gives its reservation back",
        until: "the ai area",
      },
      // guesses.ts: window_start and wrong ambiguous in ON CONFLICT DO UPDATE.
      {
        name: "parallel guesses cannot overshoot: a guess is reserved before the lookup (F1)",
        until: "the ai area",
      },
      // guesses.ts: window_start and wrong ambiguous in ON CONFLICT DO UPDATE.
      {
        name: "past the host-wide ceiling, code checks pass a short host-wide rate; admins are told",
        until: "the ai area",
      },
      // guesses.ts: window_start and wrong ambiguous in ON CONFLICT DO UPDATE.
      {
        name: "keeps no address or account, only hashes; the purge removes every ended row",
        until: "the ai area",
      },
    ],
    "test/public-when-all.test.ts": [
      // content/cache.ts writes randomblob.
      {
        name: "an active variant of a published item that meets its own when; nothing else",
        until: "the extensions area",
      },
    ],
    "test/publishable.test.ts": [
      // records/publish.ts writes `current = 1`.
      {
        name: "publishes the working copy; editing it changes no version; an old one is read and restored",
        until: "the records area",
      },
      // records/publish.ts writes `current = 1`.
      {
        name: "refuses a record that is not publishable, and two publishes at once make one version",
        until: "the records area",
      },
      // records/publish.ts writes `current = 1`.
      {
        name: "a person with records:publish; an AI actor only asks (ADR 0480), and no member",
        until: "the records area",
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
    "test/user.test.ts": [
      // list.ts orders with COLLATE NOCASE.
      {
        name: "lists users with roles, filterable by role, for any signed-in user",
        until: "the records area",
      },
    ],
    // Erasing scans extension text with coalesce(column, '') on a jsonb column (records/erase-subject.ts).
    "test/published-text.test.ts": [
      {
        name: "remakes the page's rows without them, moves the cache's key, and leaves none for a page erased with them",
        until: "the records area (second pass): src/records/erase-subject.ts",
      },
    ],
    // record.import refuses with a ValidationError before the author-only check (operations/import.ts).
    "test/publishable-author.test.ts": [
      {
        name: "staff are refused every author's field, by update, create, import and a restored version",
        until: "the records area (second pass): operations/import.ts",
      },
    ],
  },
};
