// The foundation's files on Postgres (stage 67 step 5): the test harness, the shared plumbing
// and the area that proved the approach. See ./README.md for how an area's list is kept.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/integration-events.test.ts",
    "test/raw-sql.test.ts",
    "test/database-errors.test.ts",
    // The area that proved the approach (activity and notes on a timeline), and tasks.
    "test/activity.test.ts",
    "test/task.test.ts",
    // The shared meter and the second client's database (step 5, the foundation's second part).
    "test/database-meter.test.ts",
    "test/second-database.test.ts",
  ],
  knownFailures: {},
};
