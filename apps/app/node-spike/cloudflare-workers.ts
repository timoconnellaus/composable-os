// Stage 68 step 1 (the spike, never merged): a stand-in for `cloudflare:workers` so the app's
// server bundle loads in Node. `env` is the process's environment object, which serve.mjs fills
// before it imports the bundle. The classes the runtime would construct are plain bases: nothing
// on the Node host constructs a Durable Object, an entrypoint or a Workflow.
const g = globalThis as { __COS_NODE_ENV__?: Record<string, unknown> };
export const env: Record<string, unknown> = (g.__COS_NODE_ENV__ ??= {});

class Base {
  ctx: unknown;
  env: unknown;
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
export function waitUntil(promise: Promise<unknown>): void {
  void promise.catch((error: unknown) => console.error("waitUntil:", error));
}
// The Worker's own exports as loopback bindings (`agents` reads them): none on Node.
const workerExports: Record<string, unknown> = {};
export { workerExports as exports };
