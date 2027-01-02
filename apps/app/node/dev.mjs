#!/usr/bin/env node
// `pnpm dev` (stage 68 step 7, ADR 1310 decision 25): the host on Node, with the role `all`, and
// Vite's dev server for the app in the same process. Like node/main.mjs it is an entry, one of the
// modules that read the process environment (scripts/check-module-env.mjs): it reads it, adds
// local development's settings (.dev.vars, the local Postgres and the checkout's schema, the
// packs dev-setup chose, the local S3's bucket), loads src/server.ts through Vite and starts the
// host from it, so a page, a server function and an API call all reach the one host. `docker
// compose up -d` (compose.yaml at the repository's root) starts Postgres and the local S3;
// scripts/dev-setup.mjs (the `predev`) applies the migrations and starts both if they are not up.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { sourcePictureFiles } from "@composable-os/pictures/files";
import { createServer } from "vite";
import { localBucketSettings } from "../../../scripts/s3.mjs";
import { devPostgresTarget } from "../dev-database.ts";

const APP = fileURLToPath(new URL("..", import.meta.url));
const REPO = fileURLToPath(new URL("../../..", import.meta.url));
const PORT = Number(process.env.PORT ?? 5173);

/** A file dev-setup wrote under .wrangler (its name kept from the Workers' local state), or "". */
function setupFile(name) {
  const file = new URL(`../.wrangler/${name}`, import.meta.url);
  return existsSync(file) ? readFileSync(file, "utf8").trim() : "";
}

/** A checkout's `.dev.vars` under `dir`, or nothing. */
function devVarsOf(dir) {
  return existsSync(`${dir}/.dev.vars`) ? parseEnv(readFileSync(`${dir}/.dev.vars`, "utf8")) : {};
}
const devVars = devVarsOf(APP);
// The runner runs in this process (stage 68 step 7), so what its Worker's .dev.vars gave it is
// read too, under the app's, when the file is there.
const runnerVars = devVarsOf(`${REPO}/apps/runner`);

/**
 * Local development's stand-ins, which the runner's .dev.vars and the payments gatekeeper's dev
 * config gave the Workers: the fake integration provider, the fake payment provider (on
 * localhost only, provider.ts), Cloudflare's always-passing Turnstile test secret beside the app's
 * test site key, a test environment (ADR 1060), and the fake text provider (it sends nothing and
 * runs only on localhost, ADR 0672) with a sender number from the range kept for fiction, so a
 * staff member's text can be tried once the text connection is made. Never a deployment's:
 * node/main.mjs has none.
 */
const LOCAL_STAND_INS = {
  INTEGRATIONS_FAKE_PROVIDER: "true",
  PAYMENTS_FAKE_PROVIDER: "true",
  PUSH_PROVIDER: "fake",
  DOORS_PROVIDER: "fake",
  TEXT_PROVIDER: "fake",
  TEXT_SENDER_NUMBER: "+61491570156",
  TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
  COS_TEST_ENVIRONMENT: "true",
};
const postgres = devPostgresTarget(process.env, REPO);
const origin = `http://localhost:${PORT}`;
const e2e = process.env.COS_E2E_DEV_SERVER === "1";
const product = e2e ? process.env.COS_DEV_PRODUCT : setupFile("cos-product");

const source = {
  // The local S3 (scripts/s3.mjs) unless the developer names another bucket.
  ...localBucketSettings(),
  ...LOCAL_STAND_INS,
  ...runnerVars,
  ...devVars,
  ...process.env,
  COS_ROLE: process.env.COS_ROLE ?? "all",
  NODE_ENV: "development",
  // Pack and Code Mode code in child processes (@composable-os/sandbox's local sandbox, stage 69).
  COS_SANDBOX: process.env.COS_SANDBOX ?? "local",
  PORT: String(PORT),
  HOST: process.env.HOST ?? "localhost",
  DATABASE_URL: postgres.url,
  COS_SCHEMA: postgres.schema,
  APP_ORIGIN: process.env.APP_ORIGIN ?? origin,
  // Local dev delivers some packs as org extensions (dev-setup.mjs); the runner reads the flag
  // only in a Vite development build.
  COS_ORG_EXTENSIONS: setupFile("org-extensions.sha256"),
  COS_DEV_ORG_PACKS: "1",
  // A client-shaped local host (COS_DEV_PACKS, scripts/dev-setup.mjs).
  ...(setupFile("cos-packs") ? { COS_PACKS: setupFile("cos-packs") } : {}),
  // The product local dev runs (COS_DEV_PRODUCT, scripts/dev-setup.mjs), as a deployed client of it
  // does; never for the e2e suite's own server, whose specs expect the fixture, unless the server
  // names one itself (e2e-gym/server.mjs).
  ...(product ? { COS_PRODUCT: product } : {}),
};
// The e2e suite's browser-only build of the client template (e2e/browser-build.spec.ts) calls this
// host from its own static server's origin, as a client's web address would: that origin is let in.
if (e2e) {
  const statik = `http://localhost:${Number(process.env.E2E_STATIC_PORT ?? 5183)}`;
  source.API_ALLOWED_ORIGINS = [devVars.API_ALLOWED_ORIGINS, statik].filter(Boolean).join(",");
}

const vite = await createServer({
  root: APP,
  configFile: `${APP}/vite.config.ts`,
  server: { port: PORT, strictPort: true, host: source.HOST },
  plugins: [
    {
      // The caller's address, decided here as the production entry decides it (src/node/http.ts):
      // the socket's, never a header the browser sent.
      name: "cos-dev-caller-address",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          const socket = req.socket.remoteAddress ?? "";
          delete req.headers["cf-connecting-ip"];
          if (socket) req.headers["cf-connecting-ip"] = socket.replace(/^::ffff:/, "");
          next();
        });
      },
    },
  ],
});

let host;
let server;
try {
  server = await vite.environments.ssr.runner.import("/src/server.ts");
  host = server.startHost({ ...server.readSettings(source), pictures: sourcePictureFiles() });
} catch (error) {
  console.error(`cos-host: ${error?.message ?? error}`);
  await vite.close();
  process.exit(1);
}
await vite.listen();
// WebSockets (stage 74): every upgrade goes to the host, as src/node/serve.ts sends them, except
// Vite's own (its module reloading, by its subprotocol). One left unanswered would hang, and a
// browser holds a host's later handshakes behind one still connecting.
const VITE_PROTOCOLS = new Set(["vite-hmr", "vite-ping"]);
vite.httpServer?.on("upgrade", (req, socket, head) => {
  if (!VITE_PROTOCOLS.has(req.headers["sec-websocket-protocol"] ?? "")) {
    server.devUpgrade(req, socket, head);
  }
});
vite.printUrls();
console.log(`cos-host: ${host.settings.role}, schema ${postgres.schema}`);

let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, async () => {
    if (stopping) return;
    stopping = true;
    await vite.close();
    // After an edit the serving host is the module's newer copy's (src/server.ts, devHostAfterEdit).
    await (server.currentDevHost() ?? host).close();
    process.exit(0);
  });
}
