// What the app's code reads of its environment beyond what wrangler.test.jsonc lists: the bucket
// and the rate limits the Node host binds (stage 68 step 9), and (stage 67): `DB`, the
// client's database (its schema's handle), which `singleClientEnv` puts in a single-client
// deployment's environment and the directory in each client's; and the bindings the deploy engine
// adds on Postgres (packages/release postgres.ts): HYPERDRIVE, with COS_DATABASE and COS_SCHEMA for
// one client or COS_REGISTRY for a fleet. Local dev adds the same (apps/app/dev-database.ts). And
// what the Node host keeps of the assistant's threads and the builder's chats in each process
// (stage 72 step 3, src/node/host.ts).
import type { ProcessRateLimits } from "@composable-os/core/rate-limits";
import type { CrmDb } from "@composable-os/db";
import type { Bucket } from "@composable-os/db/bucket";
import type { AssistantHub } from "./src/server/assistant/hub.ts";
import type { BuilderHub } from "./src/server/build/hub.ts";

/** A rate limit counted in the process (`processRateLimits`, stage 68 step 9). */
type ProcessRateLimit = ProcessRateLimits["bindings"][string];

interface HostEnv {
  DB: CrmDb;
  /** The fleet's bucket on S3 (the local S3 in development), stage 68 step 9. */
  BLOBS: Bucket;
  ADDRESS_LOOKUP_RATE_LIMIT: ProcessRateLimit;
  CODE_MODE_RATE_LIMIT: ProcessRateLimit;
  CUSTOMER_CODE_ADDRESS_RATE_LIMIT: ProcessRateLimit;
  CUSTOMER_CODE_NEW_RATE_LIMIT: ProcessRateLimit;
  CUSTOMER_CODE_RATE_LIMIT: ProcessRateLimit;
  CUSTOMER_FEED_ADDRESS_RATE_LIMIT: ProcessRateLimit;
  CUSTOMER_FEED_RATE_LIMIT: ProcessRateLimit;
  CUSTOMER_RATE_LIMIT: ProcessRateLimit;
  DESK_RATE_LIMIT: ProcessRateLimit;
  MCP_RATE_LIMIT: ProcessRateLimit;
  MCP_WRITE_RATE_LIMIT: ProcessRateLimit;
  PUBLIC_ASSET_RATE_LIMIT: ProcessRateLimit;
  PUBLIC_CALLER_RATE_LIMIT: ProcessRateLimit;
  PUBLIC_CODE_SURGE_RATE_LIMIT: ProcessRateLimit;
  PUBLIC_RATE_LIMIT: ProcessRateLimit;
  PUBLIC_SHARED_RATE_LIMIT: ProcessRateLimit;
  PUBLIC_WRITE_RATE_LIMIT: ProcessRateLimit;
  STAFF_FEED_ADDRESS_RATE_LIMIT: ProcessRateLimit;
  STAFF_FEED_RATE_LIMIT: ProcessRateLimit;
  /** The process's assistant threads (stage 72 step 3). */
  ASSISTANT?: AssistantHub;
  /** The process's builder chats (stage 72 step 3). */
  BUILDER?: BuilderHub;
  HYPERDRIVE?: Hyperdrive;
  COS_DATABASE?: string;
  COS_SCHEMA?: string;
  COS_REGISTRY?: string;
}

declare global {
  interface Env extends HostEnv {}
  namespace Cloudflare {
    interface Env extends HostEnv {}
  }
}
