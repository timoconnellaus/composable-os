// Core's tests, in Node (stage 68 step 2, ADR 1310 decision 25) against the local Postgres
// (node scripts/postgres.mjs, or CI's service container). A test file's environment is
// @composable-os/db/testing/env. Each test file gets a database of its own, a copy of the run's
// template, which holds the whole baseline (packages/db/postgres) built once; it is dropped after
// the file (test/postgres/schema-per-file.ts, ADR 1190).
//
// COS_POSTGRES_FILES (comma-separated test files) runs those files only.
import { fileURLToPath } from "node:url";
import { defineNodeTestConfig, TEST_CATALOGUE } from "@composable-os/config/vitest";
import type { Plugin } from "vitest/config";

const realRelevance =
  process.env.RELEVANCE_REAL === "1" &&
  process.env.AWS_ACCESS_KEY_ID &&
  process.env.AWS_SECRET_ACCESS_KEY
    ? {
        RELEVANCE_AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID,
        RELEVANCE_AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY,
        RELEVANCE_AWS_SESSION_TOKEN: process.env.AWS_SESSION_TOKEN ?? "",
      }
    : {};

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const named = process.env.COS_POSTGRES_FILES?.trim();

/** The test files that run: every one, or the files named. */
export const TEST_FILES: string[] =
  named && named !== "all" ? named.split(",").map((file) => file.trim()) : ["test/**/*.test.ts"];

/**
 * COS_POSTGRES_REASONS=1: an internal error's message says the database's error, where the suite
 * would see only "Internal error" (src/errors.ts keeps it in the details), and a database error's
 * message says the statement that failed. For finding why a file
 * fails; it changes the message a test may compare, so it is never on in CI.
 */
const internalReasons: Plugin = {
  name: "cos-postgres-internal-reasons",
  enforce: "pre",
  transform(code, id) {
    if (process.env.COS_POSTGRES_REASONS !== "1") return null;
    // A file imported as text (`?raw`) is left as it is.
    if (id.includes("?")) return null;
    const file = id;
    if (file.endsWith("/packages/db/src/database-error.ts")) {
      const superCall = "super(failure.message, options);";
      if (!code.includes(superCall)) throw new Error("database-error.ts no longer says so");
      return code.replace(
        superCall,
        // biome-ignore lint/suspicious/noTemplateCurlyInString: the code put into database-error.ts.
        'super(`${failure.message}${options?.statement ? ` IN ${options.statement.replace(/\\s+/g, " ").slice(0, 400)}` : ""}`, options);',
      );
    }
    if (file !== here("./src/errors.ts")) return null;
    const from = 'new OperationError("internal", "Internal error", { reason: messageOf(error) })';
    if (!code.includes(from))
      throw new Error("src/errors.ts no longer makes its internal error so");
    return code.replace(
      from,
      // biome-ignore lint/suspicious/noTemplateCurlyInString: the code put into errors.ts.
      'new OperationError("internal", `Internal error: ${messageOf(error)} IN ${String((error as { statement?: string }).statement ?? "").replace(/\\s+/g, " ").slice(0, 400)} AT ${String((error as Error).stack ?? "").split("\\n").slice(1, 4).join(" <")}`, { reason: messageOf(error) })',
    );
  },
};

export default defineNodeTestConfig({
  plugins: [internalReasons],
  // The platform's catalogue and the fixture's variant fixture-b (stage 92 Part D): a deployment
  // naming another product than its host's default.
  catalogue: TEST_CATALOGUE,
  include: TEST_FILES,
  globalSetup: [
    here("../db/testing/postgres-global-setup.ts"),
    here("../db/testing/postgres-template-setup.ts"),
  ],
  setupFiles: ["./test/postgres/schema-per-file.ts"],
  bindings: {
    PRINT_API_CONTRACT: process.env.PRINT_API_CONTRACT ?? "",
    // COS_POSTGRES_KEEP_SCHEMAS=1 keeps a file's database after it
    // (test/postgres/schema-per-file.ts), to look at. Never in CI: each is a copy of the
    // whole baseline left on the server.
    COS_POSTGRES_KEEP_SCHEMAS: process.env.COS_POSTGRES_KEEP_SCHEMAS ?? "",
    // `pnpm relevance:real` (RELEVANCE_REAL=1) runs the semantic search relevance set against
    // the real embed role on Amazon Bedrock with the caller's AWS credentials (ADR 0155).
    // Never in CI.
    ...realRelevance,
  },
  test: {
    // Vitest keeps transformed modules between runs, keyed by the file, not by this config's
    // switches (COS_POSTGRES_REASONS): a run after a reasons run would see its messages.
    fsModuleCache: false,
    hookTimeout: 120_000,
    // Files at once. Every file's statements go to one Postgres, and a file used to build a whole
    // schema first (about 13,000 objects; now it copies the run's template, ADR 1190): at vitest's
    // default (one file a core less than the machine has, 9 here) the container ran at nearly all
    // of its 10 cores, and cases that take 0.3 to 2 s alone took 5 to 20 times as long and hit
    // their limits (stage 67 step 9's numbers). COS_POSTGRES_WORKERS changes it for one run.
    maxWorkers: Number(process.env.COS_POSTGRES_WORKERS) || 4,
  },
});
