import { fileURLToPath } from "node:url";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineWorkersTestConfig } from "@composable-os/config/vitest";
import { addClientDb, clientDbQueriesBinding, TEST_PROPS_KEY } from "./testing/vitest.ts";
import { workerEnvNames } from "./testing/worker-env-names.ts";

const migrationsDir = fileURLToPath(new URL("./migrations", import.meta.url));
// The registry's own migrations (stage 66 step 3), beside the host's.
const registryMigrationsDir = fileURLToPath(new URL("./registry-migrations", import.meta.url));

export default defineWorkersTestConfig({
  workers: async () => ({
    // A client's database beside D1 (stage 66): test/client-db.test.ts runs both.
    miniflare: await addClientDb({
      compatibilityDate: "2026-10-01",
      compatibilityFlags: ["nodejs_compat"],
      // DB2: a second D1 database, the target of an import (test/sql-export.test.ts). REGISTRY: a
      // many-client host's registry (test/registry.test.ts and test/client-environment.test.ts).
      // DRAFT_DB: a single-client deployment's preview copy (test/client-draft.test.ts).
      d1Databases: ["DB", "DB2", "REGISTRY", "DRAFT_DB"],
      // The shared bindings a many-client host keeps apart (test/client-bindings.test.ts).
      // EXPORTS: the operator's Worker's kept exports (test/operator.test.ts, stage 66 step 7).
      r2Buckets: ["BLOBS", "EXPORTS"],
      kvNamespaces: ["OAUTH_KV"],
      // The query path of every client's database, as the host's Workers bind it (step 2).
      serviceBindings: {
        CLIENT_DB_QUERIES: clientDbQueriesBinding("cos-app"),
      },
      bindings: {
        TEST_MIGRATIONS: await readD1Migrations(migrationsDir),
        REGISTRY_MIGRATIONS: await readD1Migrations(registryMigrationsDir),
        // Every name the app and the runner declare or read (test/client-env-names.test.ts).
        WORKER_ENV_NAMES: workerEnvNames(),
        PRINT_CONFORMANCE: process.env.PRINT_CONFORMANCE ?? "",
        // MEASURE_COPY=1: test/client-draft-measure.test.ts fills a 50 MB copy and prints the hold.
        MEASURE_COPY: process.env.MEASURE_COPY ?? "",
        // The host's props key, for the many-client fixtures' own `env` (client-proofs.ts).
        TEST_PROPS_KEY,
      },
    }),
  }),
});
