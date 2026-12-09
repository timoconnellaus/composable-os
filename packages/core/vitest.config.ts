// Core's tests (stage 67: Postgres the only database): inside workerd, reaching the local Postgres
// (node scripts/postgres.mjs, or CI's service container) through a Hyperdrive binding's local
// connection string. Each test file gets a schema of its own built from the whole baseline
// (packages/db/postgres) before it, dropped after it (test/postgres/schema-per-file.ts).
//
// COS_POSTGRES_FILES (comma-separated test files) runs those files only.
import { fileURLToPath } from "node:url";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { TEST_CATALOGUE } from "@composable-os/config/vitest";
import { CATALOGUE_MODULE } from "@composable-os/product/node";
import { defineConfig, type Plugin } from "vitest/config";
import { postgresUrl } from "../db/testing/postgres-url.ts";

const realRelevance =
  process.env.RELEVANCE_REAL === "1" &&
  process.env.CLOUDFLARE_ACCOUNT_ID &&
  process.env.CLOUDFLARE_API_TOKEN
    ? {
        RELEVANCE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID,
        RELEVANCE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN,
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

export default defineConfig({
  plugins: [
    internalReasons,
    cloudflareTest({
      miniflare: {
        compatibilityDate: "2026-10-01",
        compatibilityFlags: ["nodejs_compat"],
        hyperdrives: { HYPERDRIVE: postgresUrl() },
        // The media library's originals (stage 28, ADR 0444): a real local R2 bucket.
        r2Buckets: ["MEDIA_TEST"],
        bindings: {
          PRINT_API_CONTRACT: process.env.PRINT_API_CONTRACT ?? "",
          // COS_POSTGRES_KEEP_SCHEMAS=1 keeps a file's schemas after it
          // (test/postgres/schema-per-file.ts). Never in CI: a schema kept is about 13,000 more rows
          // in Postgres's catalogue, and the catalogue reads that scan pg_class whole (the
          // reconciler's `catalogue`) grew from milliseconds to seconds a call by the end of a
          // shard, cases that take 0.03-0.2 s alone hitting 20 s (run 48084126052).
          COS_POSTGRES_KEEP_SCHEMAS: process.env.COS_POSTGRES_KEEP_SCHEMAS ?? "",
          // `pnpm relevance:real` (RELEVANCE_REAL=1) runs the semantic search relevance set against
          // the real Workers AI embedding model with the caller's Cloudflare credentials (ADR 0155).
          // Never in CI.
          ...realRelevance,
        },
      },
    }),
  ],
  // The platform's catalogue and the fixture's variant fixture-b (stage 92 Part D): a deployment
  // naming another product than its host's default.
  resolve: { alias: { [CATALOGUE_MODULE]: TEST_CATALOGUE } },
  test: {
    // Vitest keeps transformed modules between runs, keyed by the file, not by this config's
    // switches (COS_POSTGRES_REASONS): a run after a reasons run would see its messages.
    fsModuleCache: false,
    include: TEST_FILES,
    globalSetup: [here("../db/testing/postgres-global-setup.ts")],
    setupFiles: ["./test/postgres/schema-per-file.ts"],
    testTimeout: 20_000,
    hookTimeout: 120_000,
    // Files at once. Every file's statements go to one Postgres, and a file builds a whole schema
    // first (about 13,000 objects): at vitest's default (one file a core less than the machine has,
    // 9 here) the container ran at nearly all of its 10 cores, and cases that take 0.3 to 2 s alone
    // took 5 to 20 times as long and hit their limits (stage 67 step 9's numbers). COS_POSTGRES_WORKERS
    // changes it for one run.
    maxWorkers: Number(process.env.COS_POSTGRES_WORKERS) || 4,
  },
});
