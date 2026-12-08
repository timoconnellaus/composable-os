// The ai area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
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
    "test/ai-rows-read.test.ts",
    "test/ai-summaries.test.ts",
    "test/ai-workers-deepseek.test.ts",
    "test/ai-workers-rest.test.ts",
    "test/assistant.test.ts",
    "test/enrichment.test.ts",
    "test/judge-agents-approvals.test.ts",
    "test/judge-calibration.test.ts",
    "test/judge-intent.test.ts",
    "test/judge-job-change.test.ts",
    "test/judge-outbound.test.ts",
    "test/judge-summary.test.ts",
    "test/judge-widget.test.ts",
    "test/judge.test.ts",
    "test/memory.test.ts",
  ],
  knownFailures: {
    "test/ai-embeddings.test.ts": [
      // The erase scans builder changes (build/erase.ts): jsonb joined with || as text.
      {
        name: "removes the person's vectors, their activities' vectors and summaries about them",
        until:
          "the extensions area: build/erase.ts's core_build_change scan (jsonb in a text concatenation)",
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
    "test/memory.test.ts": [
      // The erase scans builder changes (build/erase.ts): jsonb joined with || as text.
      {
        name: "deletes lines that name the erased person, by ref, by term and in a team line's history",
        until:
          "the extensions area: build/erase.ts's core_build_change scan (jsonb in a text concatenation)",
      },
    ],
  },
};
