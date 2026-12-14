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
import { bundleGatekeeper, FAKE_EMAIL_SERVICE } from "./vitest.gatekeepers.ts";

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
      // Each client's parked messages, counted and capped (client-parking.ts), as step 7 binds it.
      durableObjects: {
        CLIENT_PARKING_LEDGER: { className: "ParkingLedger", useSQLite: true },
      },
      bindings: {
        COS_PROPS_KEY: TEST_PROPS_KEY,
        COS_HOST_ENVIRONMENT: "live",
        COS_BINDING_KEY: "two-client-suite-binding-key-0123456789abcdef",
        TURNSTILE_SECRET_KEY: "",
      },
      // The email-send gatekeeper as a many-client deployment runs it (ADR 0616, "Email
      // sending per client"): SENDER_DOMAINS_PER_CLIENT set, and a deployment's list it must
      // never read; Email Service is the fake, whose outbox the suite reads.
      serviceBindings: {
        GATEKEEPER_EMAIL_SEND: {
          name: "cos-gatekeeper-email-send",
          entrypoint: "GatekeeperVendor",
        },
        TEST_EMAIL_OUTBOX: { name: "fake-email-service", entrypoint: "Outbox" },
      },
      workers: [
        {
          name: "cos-gatekeeper-email-send",
          modules: true,
          scriptPath: await bundleGatekeeper("email-send"),
          compatibilityDate: "2026-09-04",
          compatibilityFlags: ["allow_irrevocable_stub_storage"],
          bindings: {
            ALLOWED_SENDER_DOMAINS: "everyone.test",
            INTERNAL_DOMAINS: "",
            SENDER_DOMAINS_PER_CLIENT: "true",
          },
          serviceBindings: { EMAIL: { name: "fake-email-service", entrypoint: "FakeEmail" } },
          durableObjects: {
            EMAIL_SEND_GATEKEEPER: { className: "EmailSendGatekeeper", useSQLite: true },
          },
        },
        {
          name: "fake-email-service",
          modules: [{ type: "ESModule", path: "fake-email.mjs", contents: FAKE_EMAIL_SERVICE }],
          compatibilityDate: "2026-09-04",
          durableObjects: { SENT: { className: "Sent", useSQLite: true } },
        },
      ],
    }),
  }),
});

export default postgresSuite(config, {
  root: fileURLToPath(new URL(".", import.meta.url)),
  twoClients: true,
});
