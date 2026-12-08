// cos-runner's two-client files on Postgres (stage 67 step 10), kept as the app's other lists are
// (@composable-os/db/testing/postgres-suite): a file is listed when every case passes on a fleet on
// Postgres but its known failures, each with what makes it pass.
//
// Not listed: products.test.ts, whose one case counts the statements each client's install sends
// through cos-client-db's query path (CLIENT_DB_QUERIES), which a fleet on Postgres does not use:
// it needs a meter over the client's handle in its place.
import type { PostgresList } from "@composable-os/db/testing/postgres-suite";

export const list: PostgresList = {
  files: [
    "test-two-clients/email-sending.test.ts",
    "test-two-clients/entries.test.ts",
    "test-two-clients/host-mail.test.ts",
    "test-two-clients/scopes.test.ts",
    "test-two-clients/shipped-stamp.test.ts",
    "test-two-clients/workspace-transfer.test.ts",
  ],
  knownFailures: {
    // A client on Postgres has no builder's preview copy yet: callAsDraft refuses ("This client has
    // no preview copy").
    "test-two-clients/entries.test.ts": [
      {
        name: "runs a client's draft scope only for the app, a client's copy, and a runner method (stage 87)",
        until: "stage 67 step 11's preview copy wired into the client's environment on Postgres",
      },
    ],
    // The fixture's stage:trades:inspection entry fails with an internal error in core's product
    // setup on Postgres, so the ledger's $start stays "new".
    "test-two-clients/shipped-stamp.test.ts": [
      {
        name: "runs each client's product's setup in the same install (stage 91), in its own ledger",
        until: "stage 67 step 5: core's product setup of a stage on Postgres",
      },
    ],
  },
};
