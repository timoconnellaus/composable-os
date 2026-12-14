// A setup file of the app's Workers suites (stage 68 steps 7 and 11): the deployment's environment,
// which the Node host hands over at start (`startHost`), is the pool's `env` here, with the
// bindings the Node host adds (src/node/host.ts) that the Workers test config no longer declares:
// the rate limits counted in the process and the bucket (a part of the local S3's of the file's
// own). For the test files still on the Workers pool (test/on-workers.ts).

import { env } from "cloudflare:test";
import { processRateLimits } from "@composable-os/core/rate-limits";
import { testBucket } from "@composable-os/db/testing/s3";
import { setDeploymentEnv } from "../src/server/request-env.ts";

const bindings = env as unknown as Record<string, unknown>;
Object.assign(
  bindings,
  processRateLimits({ processes: ["web", "worker"], maxKeys: 100_000 }).bindings,
);
bindings.BLOBS = testBucket();

setDeploymentEnv(env as unknown as Env);
