import { readFileSync } from "node:fs";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Keep in step with wrangler.jsonc. The tests run the Worker through test/worker.ts, which adds a
// host-like harness and a fake SES.
const compatibilityDate = "2026-09-04";
const compatibilityFlags = ["allow_irrevocable_stub_storage"];

// Miniflare's marker for "this Worker": binds SES_FETCHER to the test Worker's own FakeSes
// entrypoint, which answers as SES v2's SendEmail does.
const kCurrentWorker = Symbol.for("miniflare.kCurrentWorker");

// wrangler.jsonc's Text rule, for the Vite module graph the tests load the Worker through (which
// would otherwise import `types.txt` as an asset URL).
const textModules = {
  name: "text-modules",
  enforce: "pre" as const,
  load(id: string) {
    if (!id.endsWith(".txt")) return null;
    return `export default ${JSON.stringify(readFileSync(id, "utf8"))};`;
  },
};

export default defineConfig({
  esbuild: { jsxFactory: "h", jsxFragment: "Fragment" },
  plugins: [
    textModules,
    cloudflareTest({
      main: "./test/worker.ts",
      miniflare: {
        compatibilityDate,
        compatibilityFlags,
        durableObjects: {
          TEST_HOST: { className: "TestHost", useSQLite: true },
          EMAIL_SEND_GATEKEEPER: { className: "EmailSendGatekeeper", useSQLite: true },
          // A test may seed a facet's storage as an older version left it (test/worker.ts).
          SEEDABLE_EMAIL_SEND_GATEKEEPER: {
            className: "SeedableEmailSendGatekeeper",
            useSQLite: true,
          },
          // The facet as a host of many clients runs it (test/per-client.test.ts).
          PER_CLIENT_EMAIL_SEND_GATEKEEPER: {
            className: "PerClientEmailSendGatekeeper",
            useSQLite: true,
          },
        },
        bindings: {
          ALLOWED_SENDER_DOMAINS: "example.com, Example.org",
          INTERNAL_DOMAINS: "example.com,corp.example.com",
          // Keys to sign with; the fake SES checks only that a request is signed for SES.
          AWS_ACCESS_KEY_ID: "AKIDTEST",
          AWS_SECRET_ACCESS_KEY: "test-secret",
        },
        serviceBindings: {
          // The plugin's types only admit string names; miniflare accepts the symbol.
          SES_FETCHER: { name: kCurrentWorker as unknown as string, entrypoint: "FakeSes" },
        },
      },
    }),
  ],
  // The agent-facing types are served from a `types.txt -> types.d.ts` symlink imported as a Text
  // module. Resolved through the link, Vite would load the `.d.ts` as an empty TS module instead.
  resolve: { preserveSymlinks: true },
  test: {
    include: ["test/**/*.test.ts"],
    testTimeout: 20_000,
    setupFiles: ["@composable-os/gatekeeper-interface/testing/assert-workerd"],
    // The Workers pool wraps the entrypoints and Durable Object classes it re-exports (facets
    // included). When a wrapped method rejects, the wrapper's own promise also surfaces as an
    // unhandled rejection, although the RPC caller received the error and the test asserted it.
    // Those arrive marked `remote`; every other unhandled error still fails the run.
    onUnhandledError(error) {
      return (error as { remote?: unknown }).remote === true ? false : undefined;
    },
  },
});
