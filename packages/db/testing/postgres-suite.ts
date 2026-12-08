// An app's suite on Postgres (stage 67 step 10), as packages/core runs its own
// (vitest.postgres.config.ts there): the D1 config's Workers and bindings, with `COS_TEST_DB=postgres`
// (vitest.ts: a HYPERDRIVE binding to the local Postgres, and postgres-env-db.ts in place of the
// SQLite migrations), running only the files its list names.
//
// The list (`test/postgres/list.ts` in the app) starts small and honest: a file is listed only when
// it passes whole on Postgres, but for its known failures, each with what makes it pass (`until`);
// a known failure runs as `it.fails`, so it turns red the day it passes.
// COS_POSTGRES_FILES (comma-separated test files, or "all") runs those files instead, with no
// known failures: how a file is tried before it is listed.
//
//   const base = await postgresBase(() => import("./vitest.config.ts"));
//   export default postgresSuite(base, { root: here, list });
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin, ViteUserConfig } from "vitest/config";
import { POSTGRES_MODE, TEST_DB_VAR } from "./vitest.ts";

/** A case that fails on Postgres until a later step, by its name, with what makes it pass. */
export interface KnownFailure {
  /** The case's name as written in `it("…")`. */
  name: string;
  /** What makes it pass ("stage 67 step 7: the reconciler"); why it fails goes in a comment. */
  until: string;
}

/** The files of a suite that run on Postgres, every case passing but the known failures. */
export interface PostgresList {
  files: string[];
  knownFailures: Record<string, KnownFailure[]>;
}

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url).href);

/**
 * The app's D1 config, loaded with `COS_TEST_DB=postgres` set first (so its `withClientDb` and
 * `clientDbSetupFiles` make the Postgres run's bindings and setup).
 */
export async function postgresBase(
  load: () => Promise<{ default: ViteUserConfig | Promise<ViteUserConfig> }>,
): Promise<ViteUserConfig> {
  process.env[TEST_DB_VAR] = POSTGRES_MODE;
  return await (await load()).default;
}

/**
 * `base` (the app's D1 config, from `postgresBase`) as its Postgres run: the listed files (or
 * COS_POSTGRES_FILES), the known failures as `it.fails`, the suite's `test/database.ts` swapped
 * for postgres-database.ts, and the Postgres global setup.
 */
export function postgresSuite(
  base: ViteUserConfig,
  {
    root,
    list,
    helper = "test/database.ts",
    twoClients = false,
  }: {
    root: string;
    list: PostgresList;
    helper?: string;
    /**
     * A two-client suite (`vitest.two-client.postgres.config.ts`): the run's own database
     * (two-clients-postgres-setup.ts) in place of the shared one, and one file at a time, since
     * each file makes the fleet's fixed schemas (`registry`, `c_<id>`) again in it.
     */
    twoClients?: boolean;
  },
): ViteUserConfig {
  const named = process.env.COS_POSTGRES_FILES?.trim();
  const files = named
    ? named === "all"
      ? (base.test?.include ?? [])
      : named.split(",").map((file) => file.trim())
    : list.files;
  const knownFailures = named ? {} : list.knownFailures;
  for (const file of Object.keys(knownFailures)) {
    if (!list.files.includes(file)) {
      throw new Error(`The known failures name ${file}, which is not in the list's files`);
    }
  }
  const helperPath = resolve(root, helper);
  const swapDatabase: Plugin = {
    name: "cos-postgres-database",
    enforce: "pre",
    resolveId(source, importer) {
      if (!importer || !source.endsWith("database.ts") || !source.startsWith(".")) return null;
      const from = importer.split("?")[0] ?? "";
      return resolve(dirname(from), source) === helperPath ? here("./postgres-database.ts") : null;
    },
  };
  const markKnownFailures: Plugin = {
    name: "cos-postgres-known-failures",
    enforce: "pre",
    transform(code, id) {
      const file = id.split("?")[0] ?? "";
      const entry = Object.entries(knownFailures).find(([test]) => file === resolve(root, test));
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
  return {
    ...base,
    plugins: [swapDatabase, markKnownFailures, ...(base.plugins ?? [])],
    test: {
      ...base.test,
      include: files,
      // A shard of the app's CI run can hold none of the listed files.
      passWithNoTests: true,
      // Vitest keeps transformed modules between runs, keyed by the file, not by the run's swaps.
      fsModuleCache: false,
      globalSetup: [
        here(twoClients ? "./two-clients-postgres-setup.ts" : "./postgres-global-setup.ts"),
      ],
      ...(twoClients ? { fileParallelism: false } : {}),
      hookTimeout: 120_000,
    },
  };
}
