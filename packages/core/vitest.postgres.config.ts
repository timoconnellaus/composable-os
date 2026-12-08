// Core's tests on Postgres (stage 67): inside workerd, as the suite runs today, reaching the local
// Postgres (node scripts/postgres.mjs, or CI's service container) through a Hyperdrive binding's
// local connection string. Each test file gets a schema of its own built from the whole baseline
// (packages/db/postgres) before it, dropped after it (test/postgres/schema-per-file.ts).
//
// Which files run, and which of their cases are known to fail, is kept in one small file per area of
// step 5's work list (test/postgres/areas/, README.md there), so sessions working side by side never
// edit the same list. A known failure is run and may fail; one that passes is not an error (another
// area's merge may be what fixed it, and that merge must not turn red for it): it prints
// "STALE KNOWN FAILURE" so the area takes it off its list, and scripts/check-postgres-forms.mjs and
// step 9 are where a stale entry is finally refused.
//
// COS_POSTGRES_FILES (comma-separated test files, or "all") runs those files instead of the lists,
// with no known failures: how step 5's work list was surveyed, and how an area tries a file before
// adding it to its list.
import { fileURLToPath } from "node:url";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { TEST_CATALOGUE } from "@composable-os/config/vitest";
import { CATALOGUE_MODULE } from "@composable-os/product/node";
import { defineConfig, type Plugin } from "vitest/config";
import { postgresUrl } from "../db/testing/postgres-url.ts";
import type { KnownFailure } from "./test/postgres/areas/area.ts";
import { POSTGRES_AREAS } from "./test/postgres/areas/index.ts";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const named = process.env.COS_POSTGRES_FILES?.trim();

/** The test files that run on Postgres: every area's list, or the files named. */
export const POSTGRES_TEST_FILES: string[] = named
  ? named === "all"
    ? ["test/**/*.test.ts"]
    : named.split(",").map((file) => file.trim())
  : Object.values(POSTGRES_AREAS).flatMap((area) => area.files);

const KNOWN_FAILURES: Record<string, KnownFailure[]> = named
  ? {}
  : Object.assign({}, ...Object.values(POSTGRES_AREAS).map((area) => area.knownFailures));

{
  const seen = new Map<string, string>();
  for (const [name, area] of Object.entries(POSTGRES_AREAS)) {
    for (const file of area.files) {
      const other = seen.get(file);
      if (other) throw new Error(`${file} is in two areas' lists: ${other} and ${name}`);
      seen.set(file, name);
    }
    for (const file of Object.keys(area.knownFailures)) {
      if (!area.files.includes(file)) {
        throw new Error(`${name}'s known failures name ${file}, which is not in its files`);
      }
    }
  }
}

/**
 * What a known failure runs as: the case itself, whose failure is swallowed and whose pass is said
 * aloud. A function declaration, so it is hoisted above the cases that call it.
 */
const KNOWN_FAILURE_HELPER = `
function __cosKnownFailure(name, ...rest) {
  const at = rest.findIndex((part) => typeof part === "function");
  const run = rest[at];
  rest[at] = async (...given) => {
    try {
      await run(...given);
    } catch {
      return;
    }
    console.warn("STALE KNOWN FAILURE: " + name);
  };
  return it(name, ...rest);
}
`;

const knownFailures: Plugin = {
  name: "cos-postgres-known-failures",
  enforce: "pre",
  transform(code, id) {
    const file = id.split("?")[0] ?? "";
    // Only core's own test file: a pack's test of the same name, imported as text, is not it.
    const entry = Object.entries(KNOWN_FAILURES).find(([test]) => file === here(`./${test}`));
    if (!entry) return null;
    let out = code;
    for (const { name } of entry[1]) {
      const call = `it(${JSON.stringify(name)}`;
      if (!out.includes(call)) throw new Error(`${entry[0]} has no case ${JSON.stringify(name)}`);
      out = out.replace(call, `__cosKnownFailure(${JSON.stringify(name)}`);
    }
    return `${out}\n${KNOWN_FAILURE_HELPER}`;
  },
};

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

/**
 * `./database.ts` (the test run's database and `rawSql`, stage 67 step 4), imported from anywhere in
 * test/, is test/postgres/database.ts: the same exports over the file's schema.
 */
const postgresDatabase: Plugin = {
  name: "cos-postgres-database",
  enforce: "pre",
  resolveId(source, importer) {
    if (source !== "./database.ts" || !importer) return null;
    const file = importer.split("?")[0] ?? "";
    return file.startsWith(here("./test/")) && !file.startsWith(here("./test/postgres/"))
      ? here("./test/postgres/database.ts")
      : null;
  },
};

export default defineConfig({
  plugins: [
    postgresDatabase,
    knownFailures,
    internalReasons,
    cloudflareTest({
      miniflare: {
        compatibilityDate: "2026-10-01",
        compatibilityFlags: ["nodejs_compat"],
        hyperdrives: { HYPERDRIVE: postgresUrl() },
        // As vitest.config.ts, but for the databases: the media library's bucket, and the contract
        // printer's switch.
        r2Buckets: ["MEDIA_TEST"],
        bindings: {
          PRINT_API_CONTRACT: process.env.PRINT_API_CONTRACT ?? "",
          // COS_POSTGRES_KEEP_SCHEMAS=1 keeps a file's schemas after it
          // (test/postgres/schema-per-file.ts). Never in CI: a schema kept is about 13,000 more rows
          // in Postgres's catalogue, and the catalogue reads that scan pg_class whole (the
          // reconciler's `catalogue`) grew from milliseconds to seconds a call by the end of a
          // shard, cases that take 0.03-0.2 s alone hitting 20 s (run 48084126052).
          COS_POSTGRES_KEEP_SCHEMAS: process.env.COS_POSTGRES_KEEP_SCHEMAS ?? "",
        },
      },
    }),
  ],
  // As the D1 run (vitest.config.ts): the platform's catalogue and the fixture's variant fixture-b.
  resolve: { alias: { [CATALOGUE_MODULE]: TEST_CATALOGUE } },
  test: {
    // Vitest keeps transformed modules between runs, keyed by the file, not by this config's
    // switches (COS_POSTGRES_REASONS): a run after a reasons run would see its messages.
    fsModuleCache: false,
    include: POSTGRES_TEST_FILES,
    // A shard of core's CI run can hold none of the files on Postgres (scripts/test.mjs).
    passWithNoTests: true,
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
