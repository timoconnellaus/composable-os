// The app's suite in Node (stage 68 step 11): after @composable-os/db/testing/postgres-env-db.ts
// has put the file's schema in `env.DB`, the bindings the Node host gives the app
// (src/node/host.ts): the in-process rate limits, the bucket (a part of the local S3's of the
// file's own), the local sandbox, the runner (a stand-in here, test/node/runner-stub.ts), and the
// process's assistant threads and builder chats (stage 72 step 3); then the deployment's
// environment is handed over, as the host hands it over at start.
import { processRateLimits } from "@composable-os/core/rate-limits";
import { localSandbox } from "@composable-os/db/local-sandbox";
import { env } from "@composable-os/db/testing/env";
import { testBucket } from "@composable-os/db/testing/s3";
import { afterAll } from "vitest";
import { createAssistantHub } from "../../src/server/assistant/hub.ts";
import { createBuilderHub } from "../../src/server/build/hub.ts";
import { setDeploymentEnv } from "../../src/server/request-env.ts";
import { runnerStub } from "./runner-stub.ts";

const bindings = env as unknown as Record<string, unknown>;
Object.assign(
  bindings,
  processRateLimits({ processes: ["web", "worker"], maxKeys: 100_000 }).bindings,
);
bindings.BLOBS = testBucket();
const sandbox = localSandbox();
bindings.LOADER = sandbox;
bindings.RUNNER = runnerStub;
bindings.ASSISTANT = createAssistantHub();
bindings.BUILDER = createBuilderHub();

setDeploymentEnv(env as unknown as Env);

afterAll(() => sandbox.close());
