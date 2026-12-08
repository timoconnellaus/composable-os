// The outside area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/account-delete.test.ts",
    "test/audiences.test.ts",
    "test/claimants.test.ts",
    "test/contact-senders.test.ts",
    "test/contact.test.ts",
    "test/customer-accounts.test.ts",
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
    "test/me-my.test.ts",
    "test/me-portal.test.ts",
    "test/native-redirects.test.ts",
    "test/outside-file-review.test.ts",
    "test/outside-file.test.ts",
    "test/outside.test.ts",
    "test/owner-client-approval.test.ts",
    "test/public-limits.test.ts",
    "test/public-scope.test.ts",
    "test/public-when-all.test.ts",
    "test/publishable.test.ts",
    "test/signed-in-scope.test.ts",
    "test/user-email.test.ts",
    "test/user.test.ts",
    "test/visibility-one-seam.test.ts",
  ],
  knownFailures: {
    "test/account-delete.test.ts": [
      // The test expects a flag as 1; Postgres returns true.
      {
        name: "ends the subscription at the period's end, cancels the order, disables and tells admins",
        until: "the outside area: the test compares a flag to 1 (read it with flag())",
      },
    ],
    "test/customer-email-change.test.ts": [
      // a Proxy over env.DB.
      {
        name: "a Person with twenty addresses changes theirs with every statement under 100 variables",
        until: "the foundation's statement meter",
      },
    ],
    "test/intake-forms-pack.test.ts": [
      // The test expects a flag as 1; Postgres returns true.
      {
        name: "is titled after its form, keeps the rating and marks a ticked 'keep me updated'",
        until: "the outside area: the test compares a flag to 1 (read it with flag())",
      },
    ],
    "test/outside-file-review.test.ts": [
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
    "test/outside.test.ts": [
      // query.sql gives internal, not invalid_input, on Postgres (operations/query.ts).
      {
        name: "keeps the copy out of query.sql",
        until: "the extensions area",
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
  },
};
