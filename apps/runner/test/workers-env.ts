// A setup file of the runner's Workers suites (stage 68 step 11): the bindings the Node host gives
// the runner (apps/app/src/node/host.ts) that the Workers test config no longer declares: the rate
// limits counted in the process and the bucket (a part of the local S3's of the file's own). For
// the test files still on the Workers pool (test/on-workers.ts), the products and two-client suites.

import { env } from "cloudflare:workers";
import { processRateLimits } from "@composable-os/core/rate-limits";
import { testBucket } from "@composable-os/db/testing/s3";

const bindings = env as unknown as Record<string, unknown>;
Object.assign(
  bindings,
  processRateLimits({ processes: ["web", "worker"], maxKeys: 100_000 }).bindings,
);
bindings.BLOBS = testBucket();
