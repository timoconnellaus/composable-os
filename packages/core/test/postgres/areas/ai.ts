// The ai area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
//
// Not listed yet, waiting on another area (their cases are written in loops, so they cannot be
// named here one by one): judge-outbound (messaging: integrations/outbound.ts writes
// max(boolean, boolean)), judge-job-change (messaging: sync/ingest.ts writes max() of two
// timestamptz), judge-widget (operations/query.ts schemaObjectNames still reads sqlite_master).
// ai-rows-read is on the shared meter but seeds with seedDatabase, whose SQL is SQLite's
// (INSERT OR IGNORE, packages/db/src/seed.ts): it waits for the foundation.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/a2ui.test.ts",
    "test/adjudicator-jev.test.ts",
    "test/adjudicator-reviewers.test.ts",
    "test/adjudicator-rows-read.test.ts",
    "test/adjudicator.test.ts",
    "test/ai-deepseek.test.ts",
    "test/ai-embeddings.test.ts",
    "test/ai-gateway.test.ts",
    "test/ai-hosted.test.ts",
    "test/ai-keys.test.ts",
    "test/ai-registry.test.ts",
    "test/ai-relevance.test.ts",
    "test/ai-roles-assistant.test.ts",
    "test/ai-summaries.test.ts",
    "test/ai-workers-deepseek.test.ts",
    "test/ai-workers-rest.test.ts",
    "test/assistant.test.ts",
    "test/enrichment.test.ts",
    "test/judge-agents-approvals.test.ts",
    "test/judge-calibration.test.ts",
    "test/judge-intent.test.ts",
    "test/judge-summary.test.ts",
    "test/judge.test.ts",
    "test/memory.test.ts",
  ],
  knownFailures: {
    // audit.list: operations/audit.ts reads core_extensions.manifest with json_each/json_extract.
    "test/adjudicator.test.ts": [
      {
        name: "approval.status/get/list and audit.list never show verdicts to non-human actors",
        until: "the records area (operations/audit.ts)",
      },
    ],
    // person.erase: records/erase-stores.ts folds emails with instr().
    "test/ai-embeddings.test.ts": [
      {
        name: "removes the person's vectors, their activities' vectors and summaries about them",
        until: "the records area (records/erase-stores.ts)",
      },
    ],
    // The plan in the tenant tag: entitlements.ts parseEntitlements JSON.parses the jsonb row.
    "test/ai-hosted.test.ts": [
      {
        name: "goes through the shared gateway with the tenant tag, no payload logging and no cache",
        until: "the commerce area (entitlements.ts)",
      },
      {
        name: "cannot be re-tagged by a caller: per-call headers and options never change the tag",
        until: "the commerce area (entitlements.ts)",
      },
    ],
    // search.global: operations/search.ts still runs FTS5's MATCH (onto searchDocs, step 6).
    "test/ai-relevance.test.ts": [
      {
        name: "does worse with full-text search alone (the semantic list earns its place)",
        until: "the records area (operations/search.ts onto searchDocs)",
      },
    ],
    // Runs SQLite's migration 0351 (env.TEST_MIGRATIONS); the Postgres baseline is past it.
    "test/ai-roles-assistant.test.ts": [
      {
        name: "is moved to assistant.core in stored admin settings by migration 0351",
        until: "stage 67 step 10: the Postgres migration runner",
      },
    ],
    // extensions/intent.ts parseIntentCheck JSON.parses core_extension_proposals.intent_check.
    "test/judge-intent.test.ts": [
      {
        name: "propose stores the verdicts on the proposal row; reading the proposal asks nothing",
        until: "the extensions area (extensions/intent.ts)",
      },
      {
        name: "an unchecked proposal is stored and shown as not checked",
        until: "the extensions area (extensions/intent.ts)",
      },
    ],
    // person.erase: records/erase-stores.ts folds emails with instr().
    "test/memory.test.ts": [
      {
        name: "deletes lines that name the erased person, by ref, by term and in a team line's history",
        until: "the records area (records/erase-stores.ts)",
      },
    ],
  },
};
