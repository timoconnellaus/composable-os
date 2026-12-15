// What the app sets up once, from the deployment's own environment, before its first request
// (stage 68 step 7: the Node host's `startNodeHost` calls it; until then it ran at the Worker's
// load, from the module-level `env`).

import { provideStaffCodes } from "@composable-os/auth";
import {
  setDeployedProduct,
  setDeployedTestEnvironment,
  setVideoHost,
  setVideoHostResolver,
} from "@composable-os/core";
import { servesManyClients } from "@composable-os/db/client-entries";
import { clientNameOf, setProductLabel } from "@composable-os/product";
import { staffCodesFor } from "./host-mail.ts";
import type { ApiEnv } from "./http/api.ts";
import { clientVideoHosts, type VideoEnv, videoHostFor } from "./media.ts";
import { setDeploymentEnv } from "./request-env.ts";

export interface StartedApp {
  /** Settles once what the first request needs is read (the deployment's product). */
  ready(): Promise<void>;
}

/** Starts the app on `env`, the deployment's own environment. Once per process. */
export function startApp(env: Env): StartedApp {
  setDeploymentEnv(env);

  // A client product's label (issue #155): a deploy-time var, read once, which every surface that
  // shows the product's name uses. Unset: the build's own name.
  setProductLabel(clientNameOf(env));

  // The deployment's product (stage 79 step 4, stage 81 step 6): a single client's menu; a
  // many-client host reads each client's from its scope instead. A bespoke product pinned by hash
  // (COS_PRODUCT_DEFINITION) is read from BLOBS: the first request reads it, and one refused is
  // logged and read again by the next.
  let productRead: Promise<void> | null = null;
  const ready = (): Promise<void> => {
    productRead ??= setDeployedProduct(env).catch((error: unknown) => {
      console.error(`cos-app: ${(error as Error).message}`);
      productRead = null;
    });
    return productRead;
  };
  setDeployedTestEnvironment(env);

  // Videos in Cloudflare Stream (stage 42, ADR 0475): the account, its token and signing key are
  // the deployment's own settings. On a many-client host each client has a video host of its own
  // (stage 66 step 5, ADR 0617), one per client environment.
  if (!servesManyClients(env)) {
    setVideoHost(videoHostFor(env as unknown as VideoEnv));
  } else {
    setVideoHostResolver(clientVideoHosts(env as unknown as VideoEnv));
  }

  // Staff sign-in codes go out as the host's own mail (ADR 0455). Given for the deployment's env
  // that TanStack Start's routes read (/api/auth/*) as well as the fetch handler's own; a client's
  // environment is given them at its entry (src/server/entry.ts).
  provideStaffCodes(env, staffCodesFor(env as unknown as ApiEnv));

  return { ready };
}
