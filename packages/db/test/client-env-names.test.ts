// Every name the app's and the runner's environments declare (wrangler types, .dev.vars.example,
// deploy-inputs.json) or their code reads (`env.NAME`) says what it becomes in a client's
// environment (src/client-env-names.ts, stage 66 step 3). A name with no line is left out of
// every client's environment, so adding one to a Worker without deciding fails here first.

import { describe, expect, it } from "vitest";
import { ENV_NAMES } from "../src/client-env-names.ts";
import { envNameUse } from "../src/client-environment.ts";
import { CLIENT_SETTINGS } from "../src/registry.ts";
import { env } from "../testing/env.ts";

const declared = new Set(env.WORKER_ENV_NAMES);

describe("the names of the host's environment", () => {
  it("were found (the scan of the Workers' files works)", () => {
    for (const name of ["DB", "BLOBS", "APPROVAL_FLOOR", "BETTER_AUTH_SECRET", "SANDBOX", "AI"]) {
      expect(declared.has(name), name).toBe(true);
    }
    expect(declared.has("DEV")).toBe(true);
    // Set at deploy time by `cos deploy` and read through a constant, not in any wrangler.jsonc.
    expect(declared.has("COS_PRODUCT_LABEL")).toBe(true);
  });

  it("each shared name says why it reaches no client's part", () => {
    for (const [name, use] of Object.entries(ENV_NAMES)) {
      if (use.use === "shared") expect(use.why.length, name).toBeGreaterThan(5);
    }
  });

  it("keep the account-wide Stream credentials and the Settings → AI token out", () => {
    for (const name of ["STREAM_API_TOKEN", "STREAM_SIGNING_JWK", "STREAM_SIGNING_KEY_ID"]) {
      expect(envNameUse(name), name).toMatchObject({ use: "kept-apart" });
    }
    expect(envNameUse("CLOUDFLARE_API_TOKEN")).toMatchObject({ use: "host" });
  });

  it("each say what they become in a client's environment", () => {
    const unlisted = [...declared].filter((name) => envNameUse(name) === null);
    expect(unlisted).toEqual([]);
  });

  it("list nothing no Worker declares or reads (except the host's own bindings to come)", () => {
    const toCome = new Set([
      "REGISTRY",
      "COS_HOST_ENVIRONMENT",
      "COS_BINDING_KEY",
      // Stage 66 step 4's hardening (#515): set by the deploy engine on a many-client deployment.
      "COS_PROPS_KEY",
      "COS_PROPS_KEY_PREVIOUS",
      // Stage 66 step 6 (ADR 0616): set by the deploy engine on a many-client deployment (step 7).
      "COS_ROOT_KEY",
      "COS_SECRETS_PRIVATE_KEY",
      "COS_SECRETS_PRIVATE_KEY_PREVIOUS",
      "COS_CALLBACK_HOSTNAME",
      // Read where a client's environment is built, not by a Worker: the client's packs are
      // derived from its product and it (stage 81 step 3, `clientPacks`).
      "COS_ADDITIONS",
      // Set by the builder alone, read through `previewCopyOf` (stage 87 step 2, ADR 1091).
      "COS_PREVIEW_COPY",
      // Stage 67 step 10: a fleet on Postgres, bound by the deploy engine from step 12.
      "HYPERDRIVE",
      "COS_REGISTRY",
      // Stage 67 step 12: a single-client deployment on Postgres, set by the deploy engine.
      "COS_DATABASE",
      "COS_SCHEMA",
      // Stage 73 step 2: the Node host's, not a Worker's: the local call to the connections
      // process, and its key (the connections process's alone).
      "CONNECTIONS",
      "CONNECTIONS_KEY",
      // Nothing reads it since the side menu is always on (ADR 2700): a client that has it stored
      // still upgrades, until the setting itself is deleted.
      "COS_SIDE_MENU",
      // Set by the Cloudflare deploy engine (packages/release) until stage 97 retires it; no host
      // code reads them since stage 71, and no Worker config declares them since stage 68.
      "AI_GATEWAY_ID",
      "AI_GATEWAY_REST",
      "AI_GATEWAY_BYOK",
      "CLOUDFLARE_ACCOUNT_ID",
    ]);
    const stale = [...Object.keys(ENV_NAMES), ...Object.keys(CLIENT_SETTINGS)].filter(
      (name) => !declared.has(name) && !toCome.has(name),
    );
    expect(stale).toEqual([]);
  });

  it("never make a secret or an address shared, nor a setting the host's own", () => {
    for (const name of ["BETTER_AUTH_SECRET", "CUSTOMER_AUTH_SECRET", "DESK_SECRET"]) {
      expect(envNameUse(name), name).toMatchObject({ use: "per-client", what: "secret" });
    }
    for (const name of ["BETTER_AUTH_URL", "CUSTOMER_AUTH_URL", "APP_ORIGIN", "MCP_RESOURCE"]) {
      expect(envNameUse(name), name).toMatchObject({ use: "per-client", what: "address" });
    }
    for (const name of Object.keys(CLIENT_SETTINGS)) {
      expect(Object.hasOwn(ENV_NAMES, name), `${name} is a setting, listed once`).toBe(false);
    }
  });
});
