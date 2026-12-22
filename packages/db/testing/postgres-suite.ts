// An app's Workers suite (stage 67: Postgres the only database), as packages/core runs its own:
// the app's config (its Workers and bindings, @composable-os/db/testing/vitest's `withPostgres`: a
// HYPERDRIVE binding to the local Postgres, and postgres-env-db.ts putting each test file's own
// schema, in a copy of the run's template database, where `env.DB` is: ADR 1190), with the
// Postgres global setups, every file it includes, and its known failures marked.
//
// A known failure is a case that fails on Postgres until a later step, each with what makes it
// pass (`until`); it runs as `it.fails`, so it turns red the day it passes.
// COS_POSTGRES_FILES (comma-separated test files) runs those files only, with no known failures.
//
//   export default postgresSuite(config, { root: here, knownFailures });
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin, ViteUserConfig } from "vitest/config";

/** A case that fails on Postgres until a later step, by its name, with what makes it pass. */
export interface KnownFailure {
  /** The case's name as written in `it("…")`. */
  name: string;
  /** What makes it pass ("stage 67 step 7: the reconciler"); why it fails goes in a comment. */
  until: string;
}

/** A suite's known failures, by test file. */
export type KnownFailures = Record<string, KnownFailure[]>;

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url).href);

/**
 * `base` (the app's config) as its run: every file it includes (or COS_POSTGRES_FILES), the known
 * failures as `it.fails`, and the Postgres global setup.
 */
export function postgresSuite(
  base: ViteUserConfig,
  {
    root,
    knownFailures: listed = {},
    twoClients = false,
  }: {
    root: string;
    knownFailures?: KnownFailures;
    /**
     * A two-client suite: the run's own database (two-clients-postgres-setup.ts) in place of the
     * shared one, and one file at a time, since each file makes the fleet's fixed schemas
     * (`registry`, `c_<id>`) again in it.
     */
    twoClients?: boolean;
  },
): ViteUserConfig {
  const named = process.env.COS_POSTGRES_FILES?.trim();
  const files =
    named && named !== "all"
      ? named.split(",").map((file: string) => file.trim())
      : (base.test?.include ?? []);
  const knownFailures = named ? {} : listed;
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
  // A suite whose files each get a database of their own (postgres-env-db.ts, ADR 1190) copies
  // the run's template, built once by its global setup.
  const ownDatabases = (base.test?.setupFiles ?? []).includes(here("./postgres-env-db.ts"));
  return {
    ...base,
    plugins: [markKnownFailures, ...(base.plugins ?? [])],
    test: {
      ...base.test,
      include: files,
      // A shard of the app's CI run can hold none of the files.
      passWithNoTests: true,
      // Vitest keeps transformed modules between runs, keyed by the file, not by the marking.
      fsModuleCache: false,
      globalSetup: twoClients
        ? [here("./two-clients-postgres-setup.ts")]
        : [
            here("./postgres-global-setup.ts"),
            ...(ownDatabases ? [here("./postgres-template-setup.ts")] : []),
          ],
      ...(twoClients ? { fileParallelism: false } : {}),
      hookTimeout: 120_000,
    },
  };
}
