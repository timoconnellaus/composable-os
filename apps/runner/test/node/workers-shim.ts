// `cloudflare:workers` in the runner's Node suite (stage 68 step 11): what runner code still
// imports it for, as the Node host's stand-in (apps/app/src/node/workers-shim.ts) gives it: the
// classes stages 72 to 74 replace, declared and never constructed here, and `waitUntil`. No
// module-level `env`: a test's environment is `@composable-os/db/testing/env`.

class Base {
  protected ctx: unknown;
  protected env: unknown;
  constructor(ctx?: unknown, env?: unknown) {
    this.ctx = ctx;
    this.env = env;
  }
}

export class DurableObject extends Base {}
export class WorkerEntrypoint extends Base {}
export class WorkflowEntrypoint extends Base {}
export class RpcTarget {}
export class RpcStub {}

/** Work a test did not wait for: a failure is logged, as the host's held work logs one. */
export function waitUntil(promise: Promise<unknown>): void {
  promise.catch((error: unknown) => console.error("waitUntil:", error));
}

export const env: Record<string, never> = Object.freeze({});
const workerExports: Record<string, never> = Object.freeze({});

export { workerExports as exports };
