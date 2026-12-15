// Code Mode scripts (ADR 0042, ADR 0043): a short ES module an MCP client model writes, run as
// throwaway code in the sandbox (new code every time, so SANDBOX.load() with no key) with no network,
// acting as the connected user. The script may import only `codemode:ops`, which is rewritten to a
// small wrapper over the per-run host RpcTarget so `ops.call` returns values and throws errors.
// The entry captures console output and returns the script's default export. Patching console is
// fine here: the worker runs once and is thrown away.
import type { SandboxCode } from "@composable-os/db/sandbox";
import { GATEKEEPER_MODULES, renamedMessage } from "@composable-os/sdk";
import { COMPATIBILITY_DATE } from "../executor/worker-code.ts";
import { loadSucrase } from "../sucrase.ts";

export const CODE_TIMEOUT_MS = 30_000;
export const CODE_MAX_CALLS = 100;
export const CODE_MAX_LOGS = 200;
export const CODE_MAX_VALUE_BYTES = 256_000;

export type ScriptBuild = { ok: true; script: string } | { ok: false; message: string };

const IMPORT_FROM_RE = /(\b(?:import|export)\b[^'"`;]*?\bfrom\s*)(["'])([^"'\n]+)\2/g;
const BARE_IMPORT_RE = /(?<!["'`])(\bimport\s*)(["'])([^"'\n]+)\2/g;

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

/** Transpiles a script's TypeScript to JavaScript (no other transforms); a syntax error fails. */
export async function transpile(source: string): Promise<ScriptBuild> {
  const { transform } = await loadSucrase();
  try {
    const { code } = transform(source, {
      transforms: ["typescript"],
      disableESTransforms: true,
      filePath: "script.ts",
    });
    return { ok: true, script: code };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

/** Transpiles the script (TypeScript allowed) and points `codemode:ops` at the wrapper. */
export async function buildScript(source: string): Promise<ScriptBuild> {
  const transpiled = await transpile(source);
  if (!transpiled.ok) return transpiled;
  const code = transpiled.script;
  const scan = stripComments(code);
  if (/\bimport\s*\(/.test(scan)) return { ok: false, message: "Dynamic import() is not allowed" };
  if (/\brequire\s*\(/.test(scan)) {
    return {
      ok: false,
      message: 'require() is not available; use import { ops } from "codemode:ops"',
    };
  }
  let bad: string | null = null;
  const rewrite = (_m: string, head: string, quote: string, specifier: string) => {
    if (specifier === "codemode:ops") return `${head}${quote}./ops.js${quote}`;
    const gatekeeper = specifier.startsWith("codemode:") ? specifier.slice(9) : "";
    if ((GATEKEEPER_MODULES as readonly string[]).includes(gatekeeper)) {
      return `${head}${quote}./gk-${gatekeeper}.js${quote}`;
    }
    bad ??= specifier;
    return `${head}${quote}${specifier}${quote}`;
  };
  const script = code.replace(IMPORT_FROM_RE, rewrite).replace(BARE_IMPORT_RE, rewrite);
  if (bad) {
    return {
      ok: false,
      message:
        renamedMessage(bad) ??
        `Cannot import "${bad}": a Code Mode script may import only "codemode:ops" and codemode:<gatekeeper> (${GATEKEEPER_MODULES.join(", ")})`,
    };
  }
  return { ok: true, script };
}

/** Holds the run's host RpcTarget; only the entry and the wrapper import it. */
export const OPS_HOST = `let host = null;
export function bind(value) { host = value; }
export function call(operation, input) {
  if (!host) throw new Error("codemode:ops is not available until the script runs");
  return host.call("ops", "call", [operation, input]);
}
export function gatekeeper(name, method, args) {
  if (!host) throw new Error("codemode modules are not available until the script runs");
  return host.call(name, method, args);
}
`;

/** `codemode:<gatekeeper>` over the host (stage 6a): connections, call and types. */
export function gatekeeperWrapper(name: string): string {
  return `import { gatekeeper } from "./ops-host.js";
const NAME = ${JSON.stringify(name)};
export class GatekeeperCallError extends Error {
  constructor(error) { super(error.message); this.name = "GatekeeperCallError"; this.code = error.code; }
}
export function connections() { return gatekeeper(NAME, "connections", []); }
export function types(connectionId, resource) { return gatekeeper(NAME, "types", [connectionId, resource]); }
export async function call(connectionId, resource, method, ...args) {
  const reply = await gatekeeper(NAME, "call", [connectionId, resource, method, args]);
  if (reply && reply.ok) return reply.value;
  throw new GatekeeperCallError((reply && reply.error) || { code: "internal", message: "No reply" });
}
export default { connections, types, call };
`;
}

/** `ops.call` over the host: returns the value, throws a OpsCallError on failure. */
export const OPS_WRAPPER = `import * as host from "./ops-host.js";
export class OpsCallError extends Error {
  constructor(error) {
    super(error.message);
    this.name = "OpsCallError";
    this.code = error.code;
    this.details = error.details;
  }
}
async function call(operation, input) {
  const reply = await host.call(String(operation), input ?? {});
  if (reply && reply.ok) return reply.value;
  throw new OpsCallError((reply && reply.error) || { code: "internal", message: "No reply" });
}
export const ops = { call };
export default ops;
`;

/** The entry: console capture, then the script's default export (called if a function). */
export const CODE_ENTRY = `import { WorkerEntrypoint } from "cloudflare:workers";
import { bind } from "./ops-host.js";
import * as script from "./script.js";
const MAX_LOGS = ${CODE_MAX_LOGS};
async function main() {
  const logs = [];
  let dropped = false;
  const show = (v) => {
    if (typeof v === "string") return v;
    if (v instanceof Error) return v.stack || v.message;
    try { return JSON.stringify(v); } catch { return String(v); }
  };
  for (const level of ["log", "info", "warn", "error", "debug"]) {
    console[level] = (...args) => {
      if (logs.length >= MAX_LOGS) { dropped = true; return; }
      logs.push({ level: level === "debug" ? "log" : level, message: args.map(show).join(" ").slice(0, 2000) });
    };
  }
  try {
    let value = script.default;
    value = typeof value === "function" ? await value() : await value;
    return { ok: true, value: value === undefined ? null : JSON.parse(JSON.stringify(value)), logs, dropped };
  } catch (error) {
    return {
      ok: false,
      error: { code: (error && error.code) || "script_error", message: String((error && error.message) || error) },
      logs,
      dropped,
    };
  }
}
export default class extends WorkerEntrypoint {
  async run(host) {
    bind(host);
    return main();
  }
}
`;

/** The throwaway code for one script: new code every run, so SANDBOX.load() with no key. */
export function codeWorkerCode(script: string): SandboxCode {
  return {
    compatibilityDate: COMPATIBILITY_DATE,
    mainModule: "entry.js",
    modules: {
      "entry.js": CODE_ENTRY,
      "script.js": script,
      "ops.js": OPS_WRAPPER,
      "ops-host.js": OPS_HOST,
      ...Object.fromEntries(GATEKEEPER_MODULES.map((g) => [`gk-${g}.js`, gatekeeperWrapper(g)])),
    },
    // No network (ADR 0025); the per-run host RpcTarget is the only way out.
    globalOutbound: null,
    env: {},
  };
}
