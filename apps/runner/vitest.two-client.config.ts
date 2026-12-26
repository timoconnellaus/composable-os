// The runner as a many-client host's (stage 66 step 4, ADR 0615): its Workers test config,
// plus what the deploy engine adds for a fleet deployment and never commits (step 7): the
// registry on Postgres. Its suite is test-two-clients/:
// two clients on one deployment, through the runner's real entries.
import { fileURLToPath } from "node:url";
import { defineWorkersTestConfig, TEST_CATALOGUE } from "@composable-os/config/vitest";
import { postgresSuite } from "@composable-os/db/testing/postgres-suite";
import {
  manyClientWranglerConfig,
  TEST_PROPS_KEY,
  twoClientRegistry,
} from "@composable-os/db/testing/vitest";

const config = defineWorkersTestConfig({
  include: ["test-two-clients/**/*.test.ts"],
  // The bucket and the rate limits the Node host binds (stage 68 step 11).
  setupFiles: ["./test/workers-env.ts"],
  // Two products (stage 92 Part D): gym-a runs the fixture, gym-b its variant fixture-b.
  catalogue: TEST_CATALOGUE,
  workers: async () => ({
    // The Workers test config as a many-client deployment had it: no fake gatekeeper.
    wrangler: {
      configPath: manyClientWranglerConfig(fileURLToPath(new URL(".", import.meta.url))),
    },
    // A fleet on Postgres: the registry and the clients' schemas in the run's own database through
    // HYPERDRIVE (stage 67 step 10).
    miniflare: twoClientRegistry({
      // BLOBS in workerd: Miniflare's R2, a Bucket as the Node host's S3 is (packages/db bucket.ts).
      // The S3 client does not run in workerd (it needs DOMParser); the Node suites use the local S3.
      r2Buckets: ["BLOBS"],
      bindings: {
        COS_PROPS_KEY: TEST_PROPS_KEY,
        COS_HOST_ENVIRONMENT: "live",
        COS_BINDING_KEY: "two-client-suite-binding-key-0123456789abcdef",
        TURNSTILE_SECRET_KEY: "",
        // Packs in the host process share it between clients (ADR 2600; in-host.test.ts).
        COS_IN_HOST_PACKS: "deals",
      },
    }),
  }),
});

export default postgresSuite(config, {
  root: fileURLToPath(new URL(".", import.meta.url)),
  twoClients: true,
});
