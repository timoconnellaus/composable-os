// What the runner's code reads of its environment beyond what wrangler.jsonc lists (stage 67): `DB`, the
// client's database (its schema's handle), which `singleClientEnv` puts in a single-client
// deployment's environment and the directory in each client's; and the bindings the deploy engine
// adds on Postgres (packages/release postgres.ts): HYPERDRIVE, with COS_DATABASE and COS_SCHEMA for
// one client or COS_REGISTRY for a fleet. Local dev adds the same (apps/app/dev-database.ts).
import type { CrmDb } from "@composable-os/db";

interface HostEnv {
  DB: CrmDb;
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
