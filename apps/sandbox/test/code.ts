// Code in the Workers' entry shape, as the runner's code builders write it, for the tests.
export function code(body: string, head = "") {
  return {
    compatibilityDate: "2026-10-01",
    mainModule: "entry.js",
    modules: {
      "entry.js": `import { WorkerEntrypoint } from "cloudflare:workers";
import { helper } from "./lib/helper.js";
let calls = 0;
${head}
export default class extends WorkerEntrypoint {
${body}
}`,
      "lib/helper.js": "export const helper = (x) => x * 2;",
    },
  };
}

export class Host {
  readonly seen: unknown[] = [];
  async call(module: string, method: string, args: unknown[]) {
    this.seen.push([module, method, args]);
    return { ok: true, value: `${module}.${method}` };
  }
  async close() {
    return "closed";
  }
}

export type Entry = Record<string, (...args: unknown[]) => Promise<unknown>>;
