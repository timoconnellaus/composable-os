// `cloudflare:workers` on the Node host (stage 68 step 7): the Node build resolves the module to
// this file (vite.config.ts). What still imports it is code the Node host loads but does not run as
// the Workers runtime would: the Durable Objects and entrypoints stages 72 to 74 replace (their
// classes are declared at load, never constructed here), the runner's entrypoint (constructed once,
// in process, host.ts), and `waitUntil`. Each step of the switch removes imports of it, and step 11
// leaves only the parts stages 72 to 74 replace.
//
// There is no module-level `env` here: the Node host has none (the entry hands its settings to
// `startHost`). Reading it is an empty object.

import { processHeld } from "@composable-os/core/held";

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

/** Keeps `promise` alive past its request: the process waits for it at shutdown. */
export function waitUntil(promise: Promise<unknown>): void {
  processHeld().waitUntil(promise);
}

/** No module-level environment on the Node host. */
export const env: Record<string, never> = Object.freeze({});

// The Worker's own exports as loopback bindings (the `agents` package reads them): none on Node.
const workerExports: Record<string, never> = Object.freeze({});

export { workerExports as exports };
