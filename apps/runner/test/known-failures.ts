// cos-runner's known failures (stage 67, @composable-os/db/testing/postgres-suite): cases that
// fail on Postgres until a later step, each with what makes it pass. A known failure runs as
// `it.fails`, so it turns red the day it passes. None.
import type { KnownFailures } from "@composable-os/db/testing/postgres-suite";

export const knownFailures: KnownFailures = {};
