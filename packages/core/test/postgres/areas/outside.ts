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
      // records/transitions.ts writes `state IS ?` (a transition on Postgres).
      {
        name: "ends the subscription at the period's end, cancels the order, disables and tells admins",
        until: "the records area",
      },
    ],
    "test/customer-email-change.test.ts": [
      // a Proxy over env.DB.
      {
        name: "a Person with twenty addresses changes theirs with every statement under 100 variables",
        until: "the foundation's statement meter",
      },
    ],
    "test/customer-pipeline.test.ts": [
      // pipeline.ts counts reads with max() of two timestamptz into core_audit_read_counts.
      {
        name: "reads are counted per account and operation, not audited row by row",
        until: "the foundation",
      },
    ],
    "test/intake-forms-pack.test.ts": [
      // records/transitions.ts writes `state IS ?` (a transition on Postgres).
      {
        name: "is titled after its form, keeps the rating and marks a ticked 'keep me updated'",
        until: "the records area",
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
  },
};
