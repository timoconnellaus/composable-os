// The bookings area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/agreement-list-bound.test.ts",
    "test/agreement-signature-pad.test.ts",
    "test/capacity.test.ts",
    "test/checklist-chunks.test.ts",
    "test/live.test.ts",
    "test/locations.test.ts",
    "test/places.test.ts",
  ],
  knownFailures: {
    "test/locations.test.ts": [
      // Runs migration 1390 again from D1's migrations; the Postgres run has none.
      {
        name: "runs again without change",
        until: "stage 67 step 10: Postgres's migrations (env.TEST_MIGRATIONS is D1's)",
      },
      // The same: migration 1390 run again.
      {
        name: "is named after the organisation, in its zone, when the host already has them",
        until: "stage 67 step 10: Postgres's migrations (env.TEST_MIGRATIONS is D1's)",
      },
      // The same: migration 1390 run again.
      {
        name: "is named the fallback on a host with no name yet, or a blank one",
        until: "stage 67 step 10: Postgres's migrations (env.TEST_MIGRATIONS is D1's)",
      },
      // operations/approval.ts parse() JSON.parses the queued action's jsonb input, falls back to {}: the approved create fails 'name: expected string'.
      { name: "an AI's new location or change waits for a person", until: "the platform area" },
      // list.ts orders a text field by `COLLATE NOCASE` (public.list).
      {
        name: "a public open location's name, short name, address and zone; nothing of the others",
        until: "the records area",
      },
    ],
    "test/places.test.ts": [
      // Meters D1's own binding (a Proxy of env.DB), which the Postgres run has none of.
      {
        name: "reads what screens.mine reads, whatever is installed",
        until: "the foundation's statement meter",
      },
    ],
  },
};
