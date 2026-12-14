#!/usr/bin/env node
// The local sandbox's child process (stage 68 step 10, ADR 1310 decision 25): one per sandbox key
// (src/node/sandbox.ts starts it), running the code the Worker Loader ran: its modules written to a
// directory of their own and imported, its entrypoint's methods called with the run's arguments,
// and every object argument that is not plain data (the run's host) a proxy whose method calls go
// back to the parent. It is not a security boundary: it runs only in development and tests, and
// stage 69's Lambda function is the deployment's. As there, `fetch` throws at once, as it did with
// `globalOutbound: null`.
//
// Messages, over the IPC channel (structured clone):
//   parent → child  { t: "load", code: { mainModule, modules } }
//                   { t: "call", id, entrypoint, method, args }      args: values, or { __cosTarget: n }
//                   { t: "reply", id, ok, value | error }            the answer to a host call
//   child → parent  { t: "loaded" } | { t: "load-failed", error }
//                   { t: "result", id, ok, value | error }
//                   { t: "host", id, call, target, method, args }    a call on the run's host object
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

// `cloudflare:workers` as the Worker Loader gave it, for the entries that import it.
const WORKERS = `export class WorkerEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }
export class RpcTarget {}
export class DurableObject extends WorkerEntrypoint {}
export const env = {};`;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "cloudflare:workers") {
      return { url: `data:text/javascript,${encodeURIComponent(WORKERS)}`, shortCircuit: true };
    }
    return next(specifier, context);
  },
});

// No network: as `globalOutbound: null` made it in a Dynamic Worker.
const noNetwork = () => Promise.reject(new TypeError("This code has no network access (ADR 0025)"));
globalThis.fetch = noNetwork;
globalThis.WebSocket = class {
  constructor() {
    throw new TypeError("This code has no network access (ADR 0025)");
  }
};

/** An error as the parent rebuilds it. */
function errorOf(error) {
  if (error instanceof Error) {
    return { name: error.name, message: error.message, stack: error.stack, code: error.code };
  }
  return { name: "Error", message: String(error) };
}

function send(message) {
  process.send?.(message);
}

let loaded = null;
const waiting = new Map();
let nextHostCall = 0;

/** The run's host object: each method call goes to the parent and waits for its answer. */
function targetProxy(call, target) {
  return new Proxy(
    {},
    {
      get(_object, method) {
        if (typeof method !== "string" || method === "then") return undefined;
        return (...args) =>
          new Promise((resolve, reject) => {
            const id = ++nextHostCall;
            waiting.set(id, { resolve, reject });
            send({ t: "host", id, call, target, method, args });
          });
      },
    },
  );
}

let dir = null;
process.on("exit", () => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

async function load(code) {
  dir = mkdtempSync(join(tmpdir(), "cos-sandbox-"));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));
  for (const [path, text] of Object.entries(code.modules)) {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  return import(pathToFileURL(join(dir, code.mainModule)).href);
}

async function call({ id, entrypoint, method, args }) {
  const module = await loaded;
  const Entry = entrypoint ? module[entrypoint] : module.default;
  if (typeof Entry !== "function")
    throw new Error(`The code has no entrypoint ${entrypoint ?? "default"}`);
  // A fresh instance per call, as the Workers runtime makes one per request.
  const instance = new Entry({}, {});
  if (typeof instance[method] !== "function")
    throw new Error(`The entrypoint has no method ${method}`);
  const real = args.map((arg) =>
    arg && typeof arg === "object" && typeof arg.__cosTarget === "number"
      ? targetProxy(id, arg.__cosTarget)
      : arg,
  );
  return instance[method](...real);
}

process.on("message", (message) => {
  if (message.t === "load") {
    loaded = load(message.code);
    loaded.then(
      () => send({ t: "loaded" }),
      (error) => send({ t: "load-failed", error: errorOf(error) }),
    );
  } else if (message.t === "call") {
    call(message).then(
      (value) => send({ t: "result", id: message.id, ok: true, value }),
      (error) => send({ t: "result", id: message.id, ok: false, error: errorOf(error) }),
    );
  } else if (message.t === "reply") {
    const pending = waiting.get(message.id);
    if (!pending) return;
    waiting.delete(message.id);
    if (message.ok) pending.resolve(message.value);
    else pending.reject(Object.assign(new Error(message.error.message), message.error));
  }
});
process.on("disconnect", () => process.exit(0));
