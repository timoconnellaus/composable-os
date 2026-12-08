// cos-runner's test files on Postgres (stage 67 step 10), kept as packages/core's areas are: a file
// is listed only when every case passes on Postgres but its known failures, each with what makes it
// pass. A known failure runs as `it.fails`, so it turns red the day it passes. Try a file with
// `COS_POSTGRES_FILES=test/x.test.ts pnpm exec vitest run -c vitest.postgres.config.ts`.
//
// From CI's survey (2026-12-08) of the 86 files in two of its three shards, then every file not
// listed run alone locally (2026-12-09, after env.DB took a connection per unit as a deployment's
// Hyperdrive connection does): 48 of 129 pass whole. Most others fail on a case or two
// of core's SQL (stage 67 step 5's areas: a jsonb column read as text, LIKE on jsonb) or a test's
// own D1-only SQL or statement count.
import type { PostgresList } from "@composable-os/db/testing/postgres-suite";

export const list: PostgresList = {
  files: [
    "test/accounting-fake.test.ts",
    "test/accounting-host-path.test.ts",
    "test/accounting-outbox-start.test.ts",
    "test/ai-hosted.test.ts",
    "test/approvals.test.ts",
    "test/automation-draft.test.ts",
    "test/booking-system-fake.test.ts",
    "test/bookings-appointments.test.ts",
    "test/bookings-family.test.ts",
    "test/bookings-memberships.test.ts",
    "test/bookings-waitlist.test.ts",
    "test/bookings.test.ts",
    "test/callbacks-one-address.test.ts",
    "test/checklists-oversees.test.ts",
    "test/code-mode.test.ts",
    "test/content.test.ts",
    "test/deals-parties.test.ts",
    "test/fake-pages.test.ts",
    "test/finance-payouts-real-path.test.ts",
    "test/fleet-client-packs.test.ts",
    "test/forms-page.test.ts",
    "test/forms.test.ts",
    "test/gatekeeper-backpressure.test.ts",
    "test/jobs-rostering.test.ts",
    "test/knowledge.test.ts",
    "test/listed-packs.test.ts",
    "test/live.test.ts",
    "test/minute-tick.test.ts",
    "test/pack-role-join.test.ts",
    "test/producers.test.ts",
    "test/product-setup-packs.test.ts",
    "test/programs-authoring.test.ts",
    "test/programs-hooks.test.ts",
    "test/programs-logging.test.ts",
    "test/renamed-contract.test.ts",
    "test/rostering-time-tools.test.ts",
    "test/s59-2.test.ts",
    "test/s81-6.test.ts",
    "test/s89-5-leads.test.ts",
    "test/same-issues.test.ts",
    "test/shipped-cutoff.test.ts",
    "test/shipped-list.test.ts",
    "test/shipped-stamp.test.ts",
    "test/sync-adapters.test.ts",
    "test/sync-cursor-pages.test.ts",
    "test/sync-error-text.test.ts",
    "test/throughput.test.ts",
    "test/typecheck.test.ts",
  ],
  knownFailures: {},
};
