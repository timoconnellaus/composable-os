// Stage 68 step 1 (the spike, never merged): serves the Node build of the app (vite.config.ts
// beside this file) from Node's HTTP server, on the local Postgres. Every binding the Workers
// runtime would give is either real (the database, through a pool in place of Hyperdrive) or a
// stand-in that records each call it gets, so the findings list what the app reached for.
//   node --import ./node-spike/register.mjs node-spike/serve.mjs
import { readFileSync, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";
import { unstable_readConfig } from "wrangler";
import { devSchemaName, devPostgresUrl } from "../dev-database.ts";

const APP = fileURLToPath(new URL("..", import.meta.url));
const REPO = fileURLToPath(new URL("../../..", import.meta.url));
const PORT = Number(process.env.PORT ?? 5199);

const used = new Map();
function note(what) {
  if (!used.has(what)) console.log(`[stand-in] first use: ${what}`);
  used.set(what, (used.get(what) ?? 0) + 1);
}
/** A binding the Node host has no version of yet: every property read is recorded and throws on call. */
function standIn(name, methods = {}) {
  return new Proxy(methods, {
    get(target, prop) {
      if (typeof prop === "symbol" || prop === "then") return undefined;
      note(`${name}.${String(prop)}`);
      if (prop in target) return target[prop];
      return () => {
        throw new Error(`${name}.${String(prop)} is not on the Node host (stage 68 step 1)`);
      };
    },
  });
}

const config = unstable_readConfig({ config: join(APP, "wrangler.jsonc") });
const secrets = existsSync(join(APP, ".dev.vars"))
  ? parseEnv(readFileSync(join(APP, ".dev.vars"), "utf8"))
  : {};

const kv = new Map();
const env = globalThis.__COS_NODE_ENV__ ?? (globalThis.__COS_NODE_ENV__ = {});
Object.assign(env, config.vars, secrets, {
  COS_DATABASE: "postgres",
  COS_SCHEMA: process.env.COS_DEV_SCHEMA || devSchemaName(REPO, "dev"),
  // Hyperdrive's shape: a connection string; on Node the pool connects to it directly.
  HYPERDRIVE: { connectionString: devPostgresUrl(process.env) },
  // The runner in process is step 7's. Its one call on every staff request, the shipped packs'
  // install, answers "nothing installed"; any other call is recorded and fails.
  RUNNER: standIn("RUNNER", { installShipped: async () => [] }),
  AUTOMATION_EVENTS: standIn("AUTOMATION_EVENTS", {
    send: async () => note("AUTOMATION_EVENTS.send (dropped)"),
    sendBatch: async () => note("AUTOMATION_EVENTS.sendBatch (dropped)"),
  }),
  BLOBS: standIn("BLOBS"),
  OAUTH_KV: standIn("OAUTH_KV", {
    get: async (k, t) => {
      const v = kv.get(k);
      return v === undefined ? null : t === "json" ? JSON.parse(v) : v;
    },
    put: async (k, v) => void kv.set(k, v),
    delete: async (k) => void kv.delete(k),
    list: async () => ({ keys: [...kv.keys()].map((name) => ({ name })), list_complete: true }),
  }),
  ASSISTANT: standIn("ASSISTANT"),
  AGENT_JOB: standIn("AGENT_JOB"),
  LIVE_ROOM: standIn("LIVE_ROOM"),
  BUILDER: standIn("BUILDER"),
});
for (const limit of config.ratelimits ?? []) {
  env[limit.name] = { limit: async () => (note(`${limit.name}.limit (always allowed)`), { success: true }) };
}
// The schema dev-setup made: point at the one this checkout's `pnpm dev` uses.
console.log(`schema ${env.COS_SCHEMA}`);

const { default: server } = await import(join(APP, "dist-node/server/server.js"));

const pending = new Set();
const ctx = {
  waitUntil(promise) {
    const p = Promise.resolve(promise).catch((e) => console.error("waitUntil:", e));
    pending.add(p);
    p.finally(() => pending.delete(p));
  },
  passThroughOnException() {},
  props: {},
};

const CLIENT = join(APP, "dist-node/client");
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".ico": "image/x-icon", ".json": "application/json", ".webmanifest": "application/manifest+json" };

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host ?? `localhost:${PORT}`}`);
    const file = join(CLIENT, decodeURIComponent(url.pathname));
    if (url.pathname !== "/" && file.startsWith(CLIENT) && existsSync(file) && statSync(file).isFile()) {
      res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
      res.end(readFileSync(file));
      return;
    }
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) for (const one of v) headers.append(k, one);
      else if (v !== undefined) headers.set(k, v);
    }
    // The caller's address, as Cloudflare would give it (six reads of cf-connecting-ip).
    headers.set("cf-connecting-ip", req.socket.remoteAddress ?? "127.0.0.1");
    const body = req.method === "GET" || req.method === "HEAD" ? undefined : Readable.toWeb(req);
    const request = new Request(url, { method: req.method, headers, body, duplex: "half" });
    const response = await server.fetch(request, env, ctx);
    const out = {};
    response.headers.forEach((v, k) => {
      if (k === "set-cookie") return;
      out[k] = v;
    });
    const cookies = response.headers.getSetCookie();
    if (cookies.length) out["set-cookie"] = cookies;
    res.writeHead(response.status, out);
    if (response.body) Readable.fromWeb(response.body).pipe(res);
    else res.end();
  } catch (error) {
    console.error(error);
    res.writeHead(500).end(String(error?.stack ?? error));
  }
}).listen(PORT, () => console.log(`cos-app on Node: http://localhost:${PORT}`));

process.on("SIGINT", () => {
  console.log("stand-ins used:", Object.fromEntries(used));
  process.exit(0);
});
