// cos-app's test files on Postgres (stage 67 step 10), kept as packages/core's areas are: a file
// is listed only when every case passes on Postgres but its known failures, each with what makes it
// pass. A known failure runs as `it.fails`, so it turns red the day it passes. Try a file with
// `COS_POSTGRES_FILES=test/x.test.ts pnpm exec vitest run -c vitest.postgres.config.ts`.
//
// From CI's survey of every file (2026-12-08): 47 of 98 pass whole. The others wait mostly on core's SQL
// (stage 67 step 5's areas) and sign-in's tables; most listed files read little or no SQL.
import type { PostgresList } from "@composable-os/db/testing/postgres-suite";

export const list: PostgresList = {
  files: [
    "test/a2ui-cards.test.tsx",
    "test/approval-card-words.test.tsx",
    "test/approval-inputs.test.tsx",
    "test/approvals-describe.test.ts",
    "test/assistant-costs.test.ts",
    "test/assistant-dock.test.ts",
    "test/automation-connections-model.test.ts",
    "test/automations-model.test.ts",
    "test/board-sum.test.ts",
    "test/build-checks-line.test.tsx",
    "test/calendar-agenda.test.ts",
    "test/configurator-runtime.test.ts",
    "test/configurator-specs.test.ts",
    "test/customer-account-card.test.tsx",
    "test/display-format.test.ts",
    "test/duplicates-bulk.test.ts",
    "test/filter-builder.test.ts",
    "test/first-admin-link.test.ts",
    "test/form-draft.test.ts",
    "test/grants.test.ts",
    "test/history-runs.test.ts",
    "test/integrations-pattern-fields.test.ts",
    "test/invalidate-ops.test.ts",
    "test/job-change-evidence.test.ts",
    "test/mcp-provider-cache.test.ts",
    "test/merge-model.test.ts",
    "test/nav-permissions.test.ts",
    "test/no-direct-db.test.ts",
    "test/optimistic.test.ts",
    "test/option-picker.test.tsx",
    "test/organisation-draft.test.ts",
    "test/outbound-contact.test.tsx",
    "test/outside-contexts.test.ts",
    "test/person-draft.test.ts",
    "test/place-inputs.test.tsx",
    "test/places.test.ts",
    "test/product-label.test.ts",
    "test/query-installing.test.ts",
    "test/record-error-message.test.ts",
    "test/record-side-panels.test.tsx",
    "test/rich-text-map.test.ts",
    "test/similar-poll.test.ts",
    "test/staff-auth.test.ts",
    "test/staff-context.test.ts",
    "test/state-moves.test.ts",
    "test/updater.test.ts",
    "test/view-state.test.ts",
  ],
  knownFailures: {},
};
