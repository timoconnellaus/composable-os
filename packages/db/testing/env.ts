// A test's environment in Node (stage 68 step 2, ADR 1310 decision 25), in place of the `env` of
// `cloudflare:test` and `cloudflare:workers`: what the code under test is handed as its client's
// environment. It holds:
// - `HYPERDRIVE`: the local Postgres (testing/postgres-url.ts) as `{ connectionString }`, the one
//   thing the code reads of the binding (`hyperdriveConnection`, `singleClientEnv`). A suite's
//   setup file points it at the test file's own database (file-database.ts) and puts the file's
//   schema where `DB` is (postgres-env-db.ts), as today.
// - the suite's own values, from its config (`defineNodeTestConfig`'s `bindings`, given to the test
//   files through vitest's `provide`).
//
// One object per test file: vitest loads a file's modules apart from every other file's, so what a
// setup file puts here is the file's alone. Code under test that needs a binding Node does not have
// (a Queue, a Durable Object) is given its stand-in by the test that reaches it, until stage 68
// replaces the binding.
//
// The app's and the runner's suites still run on the Workers pool (until stage 68 step 11), and
// read this module too: their config (`defineWorkersTestConfig`) gives them
// `packages/config/workers-test-env.ts` in its place, the pool's own `env`.
import { inject } from "vitest";
import { postgresUrl } from "./postgres-url.ts";

declare module "vitest" {
  interface ProvidedContext {
    /** A Node suite's values for its test files' `env` (packages/config/vitest.ts). */
    cosTestBindings: Record<string, unknown>;
  }
}

/**
 * The test file's environment, typed as the Workers' `Env` the package's tests declare
 * (`test/env.d.ts`) until stage 68 step 7 gives the host its own settings type. `HYPERDRIVE` is
 * `{ connectionString }` only: the one thing the code reads of the binding.
 */
export type TestEnv = Cloudflare.Env & Record<string, unknown>;

const provided = (inject("cosTestBindings") ?? {}) as Record<string, unknown>;

export const env = {
  ...structuredClone(provided),
  HYPERDRIVE: { connectionString: postgresUrl() } as Hyperdrive,
} as TestEnv;
