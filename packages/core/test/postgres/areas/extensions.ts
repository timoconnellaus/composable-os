// The extensions area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/build-monthly-limit.test.ts",
    "test/build-preview-copy.test.ts",
    "test/build-preview.test.ts",
    "test/build.test.ts",
    "test/content.test.ts",
    "test/dashboards-business-day.test.ts",
    "test/dashboards-rows-read.test.ts",
    "test/dashboards.test.ts",
    "test/deals-dashboards.test.ts",
    "test/deals.test.ts",
    "test/extension-requires.test.ts",
    "test/extension-ui.test.ts",
    "test/extension-unnamed.test.ts",
    "test/http-idempotency.test.ts",
    "test/http-isolation.test.ts",
    "test/http-surface.test.ts",
    "test/http-tokens.test.ts",
    "test/leads-install.test.ts",
    "test/measures.test.ts",
    "test/media.test.ts",
    "test/pack-role-mine.test.ts",
    "test/pack-roles-by-key.test.ts",
    "test/pack-tiers.test.ts",
    "test/presets.test.ts",
    "test/product-label.test.ts",
    "test/query.test.ts",
    "test/reconciler.test.ts",
    "test/registry-unreachable.test.ts",
    "test/registry.test.ts",
    "test/s81-6.test.ts",
    "test/s89-4.test.ts",
    "test/screen-versions.test.ts",
    "test/screens.test.ts",
    "test/sql-keywords.test.ts",
    "test/stage-host-facts.test.ts",
    "test/stage-unnamed.test.ts",
    "test/stream-creator.test.ts",
    "test/video.test.ts",
  ],
  knownFailures: {
    // The shipped views come out in a different order: core_extensions.manifest is jsonb, which
    // keeps no key order, and the views are listed in the order the manifest declares them.
    "test/deals-dashboards.test.ts": [
      {
        name: "lists them read-only and resolves their relative values for the viewer",
        until: "core_extensions.manifest keeps its key order (json, as the extension definitions)",
      },
    ],
  },
};
