import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { hostAlias, productsAlias } from "@composable-os/product/node";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { applyDevPostgres, devPostgresTarget } from "./dev-database.ts";
import { devSecrets } from "./dev-secrets.ts";
import { packBlocks } from "./pack-blocks-plugin.ts";
import pkg from "./package.json" with { type: "json" };
import { packScreens } from "./screens-plugin.ts";
import { configuratorSpecs } from "./src/components/integrations/configurator/vite-plugin.ts";

function gitCommit(): string {
  // Workers Builds sets WORKERS_CI_COMMIT_SHA; fall back to the local checkout.
  const fromEnv = process.env.WORKERS_CI_COMMIT_SHA ?? process.env.GIT_COMMIT;
  if (fromEnv) return fromEnv;
  try {
    return execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "unknown";
  }
}

const PORT = Number(process.env.PORT ?? 5173);

/** Where the e2e suite serves the client template's browser-only build (browser-build.spec.ts). */
function e2eStaticOrigin(): string {
  return `http://localhost:${Number(process.env.E2E_STATIC_PORT ?? 5183)}`;
}
const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Local dev's own org extensions (stage 27): the box office fixture, which scripts/dev-setup.mjs
 * puts in local BLOBS under this hash, as `cos deploy` would. Empty when it has not run.
 */
function devOrgExtensions(): string {
  try {
    return readFileSync(
      new URL("./.wrangler/org-extensions.sha256", import.meta.url),
      "utf8",
    ).trim();
  } catch {
    return "";
  }
}

/**
 * The product local dev runs (scripts/dev-setup.mjs: COS_DEV_PRODUCT, remembered), as a deployed
 * client of it runs: its COS_PRODUCT and its label. "" for none (the fixture host's default); never
 * for the e2e suite's own server, whose specs expect the fixture.
 */
function devProductVars(): Record<string, string> {
  if (process.env.COS_E2E_DEV_SERVER === "1") return {};
  try {
    const id = readFileSync(new URL("./.wrangler/cos-product", import.meta.url), "utf8").trim();
    return id ? { COS_PRODUCT: id } : {};
  } catch {
    return {};
  }
}

/** The packs the local runner installs (scripts/dev-setup.mjs: COS_DEV_PACKS, else the fixture's), or "" for "*". */
function devPacks(): string {
  try {
    return readFileSync(new URL("./.wrangler/cos-packs", import.meta.url), "utf8").trim();
  } catch {
    return "";
  }
}

/**
 * Local dev on Postgres (stage 67; dev-database.ts): the app and the runner get the Hyperdrive
 * binding to the local Postgres and COS_DATABASE/COS_SCHEMA, in `vite dev` only, and in the
 * build scripts/check-built-server-fns.mjs makes for `vite preview` (COS_BUILT_CHECK=1), never a
 * release's.
 */
const devPostgres = devPostgresTarget(process.env, REPO_ROOT);
const builtCheck = process.env.COS_BUILT_CHECK === "1";

export default defineConfig(({ command }) => ({
  // `#/…` is src/ (tsconfig paths), as in `import { callOp } from "#/lib/operations"`.
  // COS_HOST builds for another host: the active host module becomes its definition. COS_PRODUCTS
  // builds with another catalogue (stage 92 Part A): the catalogue module becomes it.
  resolve: {
    alias: {
      "#": fileURLToPath(new URL("./src", import.meta.url)),
      ...hostAlias(),
      ...productsAlias(),
    },
  },
  server: { port: PORT, strictPort: true },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_COMMIT__: JSON.stringify(gitCommit()),
  },
  plugins: [
    // Pack web blocks where they sit: the development page (/blocks) and the shipped packs'
    // staff screens (stage 47), which the production build holds too.
    packBlocks(REPO_ROOT),
    // The shipped packs' staff screens, one lazy chunk each (screens-plugin.ts, ADR 0660).
    packScreens(REPO_ROOT),
    // cos-runner runs in the same local runtime as an auxiliary Worker, so `pnpm dev` starts both
    // and the RUNNER service binding resolves locally.
    cloudflare({
      // scripts/deploy.mjs builds with a generated config that adds the AI bindings (ADR 0150).
      ...(process.env.COS_WRANGLER_CONFIG ? { configPath: process.env.COS_WRANGLER_CONFIG } : {}),
      viteEnvironment: { name: "ssr" },
      // The e2e suite's dev server (e2e/dev-server.mjs) runs without the inspector. With a session
      // attached, workerd logs "An RPC result was not disposed properly" with a JS stack trace, and
      // when that warning fires from a finalizer during garbage collection, building the stack
      // allocates inside the collection and workerd aborts (a V8 check in GCTracer::StartCycle):
      // the "Workers runtime crashed unexpectedly" that failed e2e shards in CI.
      ...(process.env.COS_E2E_DEV_SERVER === "1" ? { inspectorPort: false as const } : {}),
      // Local dev only: declared secrets would otherwise keep optional ones in .dev.vars (provider
      // keys and the like) from reaching the Worker. Builds keep wrangler.jsonc's declaration, so
      // deploys still require BETTER_AUTH_SECRET (dev-secrets.ts, docs/deploying.md).
      ...(command === "serve"
        ? {
            config: (app) => {
              const secrets = devSecrets(app.secrets, dirname(fileURLToPath(import.meta.url)));
              if (secrets) app.secrets = secrets;
              applyDevPostgres(app, devPostgres);
              app.vars = { ...app.vars, ...devProductVars() };
              // The e2e suite's browser-only build of the client template (stage 75 step 2,
              // e2e/browser-build.spec.ts) is served by a plain static server on a port of its
              // own and calls this host cross-origin, as a client's screens on their own address
              // would: that one origin is let in, as API_ALLOWED_ORIGINS lets a client's web
              // address in. The e2e dev server only; nothing else changes.
              if (process.env.COS_E2E_DEV_SERVER === "1") {
                const listed = String(app.vars?.API_ALLOWED_ORIGINS ?? "");
                app.vars = {
                  ...app.vars,
                  API_ALLOWED_ORIGINS: [listed, e2eStaticOrigin()].filter(Boolean).join(","),
                };
              }
            },
          }
        : builtCheck
          ? { config: (app) => applyDevPostgres(app, devPostgres) }
          : {}),
      auxiliaryWorkers:
        command === "serve"
          ? [
              {
                configPath: "../runner/wrangler.jsonc",
                // Local dev and e2e also run our inbound webhook gatekeeper (ADR 0113), bound
                // as a deployment would bind it, so webhook-triggered automations run locally.
                config: (runner) => {
                  applyDevPostgres(runner, devPostgres);
                  return {
                    vars: {
                      ...runner.vars,
                      COS_ORG_EXTENSIONS: devOrgExtensions(),
                      // Local dev delivers some packs as org extensions (dev-setup.mjs); no deploy
                      // sets this, and the runner ignores it outside a Vite development build.
                      COS_DEV_ORG_PACKS: "1",
                      // A client-shaped local runner (COS_DEV_PACKS, scripts/dev-setup.mjs).
                      ...(devPacks() ? { COS_PACKS: devPacks() } : {}),
                      ...devProductVars(),
                    },
                    services: [
                      ...(runner.services ?? []),
                      {
                        binding: "GATEKEEPER_WEBHOOK",
                        service: "cos-gatekeeper-webhook",
                        entrypoint: "GatekeeperVendor",
                      },
                      // Stage 25: the payments gatekeeper with its fake provider (no Stripe keys).
                      {
                        binding: "GATEKEEPER_PAYMENTS",
                        service: "cos-gatekeeper-payments",
                        entrypoint: "GatekeeperVendor",
                      },
                      // Stage 61: the fake accounting books (packages/gatekeeper-accounting).
                      {
                        binding: "GATEKEEPER_ACCOUNTING_FAKE",
                        service: "cos-gatekeeper-accounting-fake",
                        entrypoint: "GatekeeperVendor",
                      },
                      // Stage 65: the fake booking system (packages/gatekeeper-booking-system).
                      {
                        binding: "GATEKEEPER_BOOKING_SYSTEM_FAKE",
                        service: "cos-gatekeeper-booking-system-fake",
                        entrypoint: "GatekeeperVendor",
                      },
                    ],
                  };
                },
              },
              {
                configPath: "../../packages/gatekeeper-webhook/wrangler.jsonc",
                devOnly: true,
                config: (webhook) => ({
                  vars: {
                    ...webhook.vars,
                    BASE_URL: `http://localhost:${PORT}/gatekeeper/webhook`,
                  },
                  durable_objects: {
                    bindings: [
                      ...(webhook.durable_objects?.bindings ?? []),
                      // Reached only as a facet in production; declared so the local runtime
                      // registers the class (as the package's own tests do).
                      {
                        name: "WEBHOOK_ENDPOINT_GATEKEEPER",
                        class_name: "WebhookEndpointGatekeeper",
                      },
                    ],
                  },
                }),
              },
              {
                configPath: "../../packages/gatekeeper-payments/wrangler.jsonc",
                devOnly: true,
                config: (payments) => ({
                  vars: {
                    ...payments.vars,
                    BASE_URL: `http://localhost:${PORT}/gatekeeper/payments`,
                    // Local dev and e2e only: the fake provider's hosted page and webhook.
                    PAYMENTS_FAKE_PROVIDER: "true",
                  },
                  durable_objects: {
                    bindings: [
                      ...(payments.durable_objects?.bindings ?? []),
                      // Reached only as a facet in production; declared so the local runtime
                      // registers the class.
                      { name: "PAYMENTS_GATEKEEPER", class_name: "PaymentsGatekeeper" },
                    ],
                  },
                }),
              },
              {
                // Development only, never released (its config is wrangler.fake.jsonc).
                configPath: "../../packages/gatekeeper-accounting/wrangler.fake.jsonc",
                devOnly: true,
                config: (books) => ({
                  durable_objects: {
                    bindings: [
                      ...(books.durable_objects?.bindings ?? []),
                      // Reached only as a facet; declared so the local runtime registers the class.
                      {
                        name: "FAKE_ACCOUNTING_GATEKEEPER",
                        class_name: "FakeAccountingGatekeeper",
                      },
                    ],
                  },
                }),
              },
              {
                // Development only, never released (its config is wrangler.fake.jsonc).
                configPath: "../../packages/gatekeeper-booking-system/wrangler.fake.jsonc",
                devOnly: true,
                config: (site) => ({
                  durable_objects: {
                    bindings: [
                      ...(site.durable_objects?.bindings ?? []),
                      // Reached only as a facet; declared so the local runtime registers the class.
                      {
                        name: "FAKE_BOOKING_SYSTEM_GATEKEEPER",
                        class_name: "FakeBookingSystemGatekeeper",
                      },
                    ],
                  },
                }),
              },
            ]
          : [{ configPath: "../runner/wrangler.jsonc" }],
    }),
    tailwindcss(),
    // Gatekeeper resource pickers: the vendored configurator specs, rendered with our runtime.
    configuratorSpecs(),
    tanstackStart(),
    viteReact(),
  ],
}));
