// cos-app's Worker entry. Its entries are in src/server/entry.ts: each decides the client first
// (stage 66, ADR 0615; on a single-client deployment, one constant check), then runs as before.
// The desk origin (its own hostname, src/server/http/desk.ts) is answered first and serves
// nothing else; then /support/enter and /support/exit (hosted support access,
// src/server/support.ts) come first; the HTTP surface for client apps (/api/v1/*,
// src/server/http/api.ts) next; OAuth 2.1 and /mcp (src/server/mcp/handler.ts) wrap TanStack
// Start, which handles every other request; the cron trigger in wrangler.jsonc runs the scheduled
// Trash purge and expires pending approvals; a 10-minute one catches up embeddings and the policy
// adjudicator.

import { provideStaffCodes } from "@composable-os/auth";
import {
  setDeployedProduct,
  setDeployedTestEnvironment,
  setVideoHost,
  setVideoHostResolver,
} from "@composable-os/core";
import { servesManyClients } from "@composable-os/db/client-entries";
import { clientNameOf, setProductLabel } from "@composable-os/product";
import handler from "@tanstack/react-start/server-entry";
import { type AppParts, hostFetch, hostQueue, hostScheduled } from "./server/entry.ts";
import { staffCodesFor } from "./server/host-mail.ts";
import type { ApiEnv } from "./server/http/api.ts";
import { createAppHandler } from "./server/mcp/handler.ts";
import { clientVideoHosts, type VideoEnv, videoHostFor } from "./server/media.ts";
import { deploymentEnv } from "./server/request-env.ts";

// A client product's label (issue #155): a deploy-time var, read once per isolate, which every
// surface that shows the product's name uses. Unset: the build's own name.
setProductLabel(clientNameOf(deploymentEnv));

// The deployment's product (stage 79 step 4, stage 81 step 6): a single client's menu; a many-client
// host reads each client's from its scope instead. A bespoke product pinned by hash
// (COS_PRODUCT_DEFINITION) is read from BLOBS, which a Worker may read only inside a request: the
// first request reads it (`deployedProduct`), and one refused is logged and read again by the next.
let productRead: Promise<void> | null = null;
function deployedProduct(): Promise<void> {
  productRead ??= setDeployedProduct(deploymentEnv).catch((error: unknown) => {
    console.error(`cos-app: ${(error as Error).message}`);
    productRead = null;
  });
  return productRead;
}
setDeployedTestEnvironment(deploymentEnv);

// Videos in Cloudflare Stream (stage 42, ADR 0475): the account, its token and signing key are
// this Worker's own vars and secrets, read once per isolate.
// On a many-client host the token reaches every client's videos, so each client has a video host
// of its own (stage 66 step 5, ADR 0617): its uploads stamped with it as their creator, and any
// call for a video another client created refused. One per client environment.
if (!servesManyClients(deploymentEnv)) {
  setVideoHost(videoHostFor(deploymentEnv as unknown as VideoEnv));
} else {
  setVideoHostResolver(clientVideoHosts(deploymentEnv as unknown as VideoEnv));
}

// Staff sign-in codes go out as the host's own mail (ADR 0455). Given for the module env that
// TanStack Start's routes read (/api/auth/*) as well as the fetch handler's own; a client's
// environment is given them at its entry (src/server/entry.ts).
provideStaffCodes(deploymentEnv, staffCodesFor(deploymentEnv as unknown as ApiEnv));

// Each client's parked messages, counted and capped (stage 66, ADR 0615): bound only on a
// many-client host, by the deploy engine (step 7).
export { ParkingLedger } from "@composable-os/db/client-parking";
// Each person's assistant thread (ADR 0340), bound as ASSISTANT in wrangler.jsonc.
export { AssistantAgent } from "./server/assistant/agent.ts";
// One object per agent (ADR 0344), bound as AGENT_JOB.
export { AgentJob } from "./server/assistant/job.ts";
// The business's builder (stage 87, ADR 1090), bound as BUILDER.
export { BuilderAgent } from "./server/build/agent.ts";
// The door a company's web app binds to (stage 24, ADR 0421): customers and the public only.
export { ClientApp } from "./server/http/bound.ts";
// One live room per client (stage 83, ADR 1030), bound as LIVE_ROOM.
export { LiveRoom } from "./server/live/room.ts";

const parts: AppParts = {
  app: createAppHandler({ fetch: (request) => handler.fetch(request) }),
  start: (request) => handler.fetch(request),
};

export default {
  fetch: async (request, env, ctx) => {
    await deployedProduct();
    return hostFetch(request, env, ctx, parts);
  },
  queue: async (batch, env) => {
    await deployedProduct();
    return hostQueue(batch, env);
  },
  scheduled: async (controller, env, ctx) => {
    await deployedProduct();
    return hostScheduled(controller, env, ctx);
  },
} satisfies ExportedHandler<Env>;
