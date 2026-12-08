// cos-app's two-client files on Postgres (stage 67 step 10), kept as the app's other lists are
// (@composable-os/db/testing/postgres-suite): a file is listed when every case passes on a fleet on
// Postgres but its known failures, each with what makes it pass.
//
// Not listed: preview.test.ts, whose set-up fills gym-a's builder preview copy, which a client on
// Postgres does not have yet (stage 67 step 11 left wiring copyClientSchema into the client's
// environment).
import type { PostgresList } from "@composable-os/db/testing/postgres-suite";

export const list: PostgresList = {
  files: [
    "test-two-clients/caches.test.ts",
    "test-two-clients/email-sending.test.ts",
    "test-two-clients/entries.test.ts",
    "test-two-clients/live.test.ts",
    "test-two-clients/same-origin.test.ts",
    "test-two-clients/screen-versions.test.ts",
  ],
  knownFailures: {},
};
