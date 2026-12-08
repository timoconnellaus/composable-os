// Core's tests on Postgres (stage 67 step 1): inside workerd, as the suite runs today, reaching
// the local Postgres (node scripts/postgres.mjs, or CI's service container) through a Hyperdrive
// binding's local connection string. Each test file gets a fresh schema, made before it and dropped
// after it (test/postgres/schema-per-file.ts).
//
// Step 1 runs one file here, integration-events.test.ts, against a throwaway fixture of the few
// tables it needs (test/postgres/fixture.ts): there is no Postgres baseline until step 3. Its
// `./helpers.ts` is swapped for test/postgres/helpers.ts, which hands the code the Postgres handle.
// A case that cannot pass before a later step is listed in KNOWN_FAILURES with the reason and run
// as `it.fails`, so it turns red, and is taken off the list, the day it passes.
import { fileURLToPath } from "node:url";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig, type Plugin } from "vitest/config";
import { postgresUrl } from "../db/testing/postgres-url.ts";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** The test files that run on Postgres so far. */
export const POSTGRES_TEST_FILES = [
  "test/integration-events.test.ts",
  "test/raw-sql.test.ts",
  "test/database-errors.test.ts",
];

/**
 * Cases that fail on Postgres until a later step, by file and name, with why. Each runs as
 * `it.fails`: it must fail, so the list is kept true.
 */
const KNOWN_FAILURES: Record<string, { name: string; until: string }[]> = {
  "test/integration-events.test.ts": [
    {
      // Every staff call reads the account's pack role in SQLite's JSON SQL (pack-roles.ts,
      // loadStaffRights: instr, json_group_array, json_extract …): "function instr(text, unknown)
      // does not exist". Core's SQL is ported in step 5.
      name: "records typed webhook events once per delivery and lists them newest first",
      until: "stage 67 step 5",
    },
  ],
};

const knownFailures: Plugin = {
  name: "cos-postgres-known-failures",
  enforce: "pre",
  transform(code, id) {
    const file = id.split("?")[0] ?? "";
    const entry = Object.entries(KNOWN_FAILURES).find(([test]) => file.endsWith(`/${test}`));
    if (!entry) return null;
    let out = code;
    for (const { name } of entry[1]) {
      const call = `it(${JSON.stringify(name)}`;
      if (!out.includes(call)) throw new Error(`${entry[0]} has no case ${JSON.stringify(name)}`);
      out = out.replace(call, `it.fails(${JSON.stringify(name)}`);
    }
    return out;
  },
};

/** `./helpers.ts`, imported by one of those files, is the Postgres helpers. */
const postgresHelpers: Plugin = {
  name: "cos-postgres-helpers",
  enforce: "pre",
  resolveId(source, importer) {
    if (source !== "./helpers.ts" || !importer) return null;
    const file = importer.split("?")[0] ?? "";
    return POSTGRES_TEST_FILES.some((test) => file.endsWith(`/${test}`))
      ? here("./test/postgres/helpers.ts")
      : null;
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
    postgresHelpers,
    postgresDatabase,
    knownFailures,
    cloudflareTest({
      miniflare: {
        compatibilityDate: "2026-10-01",
        compatibilityFlags: ["nodejs_compat"],
        hyperdrives: { HYPERDRIVE: postgresUrl() },
      },
    }),
  ],
  test: {
    include: POSTGRES_TEST_FILES,
    globalSetup: [here("../db/testing/postgres-global-setup.ts")],
    setupFiles: ["./test/postgres/schema-per-file.ts"],
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
