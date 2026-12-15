// The runner's Node suite (stage 68 step 11): after @composable-os/db/testing/postgres-env-db.ts
// has put the file's schema in `env.DB`, the bindings the Node host gives the runner
// (apps/app/src/node/host.ts): the in-process rate limits, the bucket (a part of the local S3's of
// the file's own), the local sandbox, a fake SES and the connections process in process (stage 73, with a key
// of the file's own); then the runner is started with it, as the host starts it.
import { processRateLimits } from "@composable-os/core/rate-limits";
import { localSandbox } from "@composable-os/db/local-sandbox";
import { env } from "@composable-os/db/testing/env";
import { testBucket } from "@composable-os/db/testing/s3";
import { afterAll } from "vitest";
import { connectionsProcess, inProcessConnections } from "../../src/connections/gatekeepers.ts";
import { newConnectionsKey } from "../../src/connections/seal.ts";
import { startRunner } from "../../src/runner.ts";
import { fakeSes, outbox } from "../fake-ses.ts";

const bindings = env as unknown as Record<string, unknown>;
const limits = processRateLimits({ processes: ["web", "worker"], maxKeys: 100_000 });
Object.assign(bindings, limits.bindings);
bindings.BLOBS = testBucket();
const sandbox = localSandbox();
bindings.LOADER = sandbox;
// SES for the email-send module (stage 73 step 6): the fake, and the outbox tests read.
bindings.SES_FETCHER = fakeSes;
bindings.TEST_EMAIL_OUTBOX = outbox;
const runnerEnv = env as unknown as Env;
bindings.CONNECTIONS = inProcessConnections(
  await connectionsProcess(runnerEnv, newConnectionsKey(), async () => runnerEnv),
);

startRunner(env as unknown as Env);

afterAll(() => sandbox.close());
