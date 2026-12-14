// A setup file of the runner's Workers suites (stage 68 step 11): the bindings the Node host gives
// the runner (apps/app/src/node/host.ts) that the Workers test config no longer declares: the rate
// limits counted in the process (BLOBS is Miniflare's R2 there; vitest.shared.ts says why). For
// the test files still on the Workers pool (test/on-workers.ts), the products and two-client suites.
import { env } from "cloudflare:workers";
import { processRateLimits } from "@composable-os/core/rate-limits";

const bindings = env as unknown as Record<string, unknown>;
Object.assign(
  bindings,
  processRateLimits({ processes: ["web", "worker"], maxKeys: 100_000 }).bindings,
);
