// The door (stage 69 step 3, ADR 1310 decision 18): a second listener in each host process that
// runs code (web and worker), through which the sandbox function's runs reach the run's host. On
// the box it is bound to the private address, on a port only the fleet's sandbox security group
// may reach (`ports.doors` in the deployment contract); locally, to 127.0.0.1 on a port of the
// system's choosing.
//
// It answers these requests, each with `authorization: Bearer <token>`:
//   GET  /code     the run's code (only for a run of code by key that the function does not have)
//   POST /call     { target, method, args }: `call` on one of the run's host objects
//   GET  /checks   a check run's extensions, for the checks function (stage 69 step 8)
//   POST /checks   a check run's answer
// and nothing else. A token is random, made for one run, held only in this process's memory, and
// dead when the run ends or passes its deadline; a request with no token, an unknown one or a dead
// one is refused. The code a run reads holds its own token, which allows exactly what that run may
// do, in this process, until it ends.
import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import {
  type CallAnswer,
  DOOR_CALL_PATH,
  DOOR_CHECKS_PATH,
  DOOR_CODE_PATH,
  type FunctionCode,
  wireError,
} from "../protocol.ts";

/** The largest host call the door reads: a call's arguments, as JSON. */
export const DOOR_MAX_BODY_BYTES = 8 * 1024 * 1024;

/** The one method a run may call on its host objects (RunHost.call). */
const CALLABLE = new Set(["call"]);

export interface DoorRun {
  /** The run's host objects, by the index the invocation gives them. */
  targets: object[];
  /** The run's code, for a function that does not have it; asked for at most once a run. */
  code?: () => Promise<FunctionCode>;
  /** When the token dies, whatever happens (epoch ms). */
  deadline: number;
  /**
   * A check run (the checks function's, stage 69 step 8): what it reads, asked for at most once,
   * and where its answer goes, taken at most once. A run without it answers 404 on /checks.
   */
  checks?: { input: () => Promise<unknown>; answer: (value: unknown) => void };
}

export interface OpenRun {
  token: string;
  /** Ends the run: its token is refused from now on. */
  close(): void;
}

export interface Door {
  /** Resolves when the door listens; its URL as the function reaches it. */
  ready(): Promise<string>;
  /** Opens a run: a new token naming it. */
  open(run: DoorRun): OpenRun;
  /** How many runs are open (tests). */
  readonly openRuns: number;
  close(): Promise<void>;
}

export interface DoorOptions {
  /** The address the listener binds: the box's private address, or 127.0.0.1. */
  bind: string;
  /** Its port; 0 for one of the system's choosing (development and tests). */
  port: number;
  /** The address a function reaches it on, when not `bind` (the box's private address). */
  advertise?: string;
  /** The clock (tests). */
  now?: () => number;
}

interface Held extends DoorRun {
  token: Buffer;
  codeAsked: boolean;
  checksAsked: boolean;
  checksAnswered: boolean;
}

function send(response: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  response.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(text),
  });
  response.end(text);
}

function refuse(response: ServerResponse, status: number, message: string): void {
  send(response, status, { error: { message } });
}

async function readBody(request: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > DOOR_MAX_BODY_BYTES) return null;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function createDoor(options: DoorOptions): Door {
  const now = options.now ?? Date.now;
  const runs = new Map<string, Held>();

  /** The run a request's token names, if it is alive. */
  function runOf(request: IncomingMessage): Held | null {
    const header = request.headers.authorization ?? "";
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(header);
    if (!match?.[1]) return null;
    const run = runs.get(match[1]);
    if (!run) return null;
    // The map's lookup found it; compare again in constant time, as a habit for secrets.
    const given = Buffer.from(match[1]);
    if (given.length !== run.token.length || !timingSafeEqual(given, run.token)) return null;
    if (now() > run.deadline) {
      runs.delete(match[1]);
      return null;
    }
    return run;
  }

  /** A check run's read (GET) and its answer (POST), each once. */
  async function checks(
    run: Held,
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    if (!run.checks) return refuse(response, 404, "This run is not a check run");
    if (request.method === "GET") {
      if (run.checksAsked) return refuse(response, 404, "This run has been read");
      run.checksAsked = true;
      try {
        return send(response, 200, await run.checks.input());
      } catch (error) {
        return refuse(response, 500, wireError(error).message);
      }
    }
    if (request.method !== "POST") return refuse(response, 405, "GET or POST only");
    if (run.checksAnswered) return refuse(response, 409, "This run has answered");
    const text = await readBody(request);
    if (text === null) return refuse(response, 413, "The answer is too large");
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      return refuse(response, 400, "The answer is not JSON");
    }
    run.checksAnswered = true;
    run.checks.answer(value);
    return send(response, 200, { ok: true });
  }

  async function answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const path = (request.url ?? "").split("?")[0];
    if (path !== DOOR_CODE_PATH && path !== DOOR_CALL_PATH && path !== DOOR_CHECKS_PATH) {
      return refuse(response, 404, "Not found");
    }
    const run = runOf(request);
    if (!run) return refuse(response, 401, "This run has ended, or there is no such run");
    if (path === DOOR_CODE_PATH) {
      if (request.method !== "GET") return refuse(response, 405, "GET only");
      if (!run.code || run.codeAsked) return refuse(response, 404, "No code for this run");
      run.codeAsked = true;
      try {
        return send(response, 200, await run.code());
      } catch (error) {
        return refuse(response, 500, wireError(error).message);
      }
    }
    if (path === DOOR_CHECKS_PATH) return checks(run, request, response);
    if (request.method !== "POST") return refuse(response, 405, "POST only");
    const text = await readBody(request);
    if (text === null) return refuse(response, 413, "The call is too large");
    let call: { target?: unknown; method?: unknown; args?: unknown };
    try {
      call = JSON.parse(text) as typeof call;
    } catch {
      return refuse(response, 400, "The call is not JSON");
    }
    const target =
      typeof call.target === "number"
        ? (run.targets[call.target] as Record<string, unknown>)
        : null;
    const method = typeof call.method === "string" ? call.method : "";
    let reply: CallAnswer;
    if (!target || !CALLABLE.has(method) || typeof target[method] !== "function") {
      reply = { ok: false, error: { name: "Error", message: `The run's host has no ${method}` } };
    } else {
      try {
        const args = Array.isArray(call.args) ? call.args : [];
        const value = await (target[method] as (...args: unknown[]) => unknown).apply(target, args);
        reply = value === undefined ? { ok: true } : { ok: true, value };
      } catch (error) {
        const e = wireError(error);
        reply = { ok: false, error: { name: e.name, message: e.message } };
      }
    }
    try {
      return send(response, 200, reply);
    } catch {
      return send(response, 200, {
        ok: false,
        error: { name: "Error", message: "The host's answer is not JSON" },
      });
    }
  }

  const server: Server = createServer((request, response) => {
    answer(request, response).catch((error: unknown) => {
      if (!response.headersSent) refuse(response, 500, wireError(error).message);
      else response.destroy();
    });
  });
  // The function's runs keep a connection open between host calls.
  server.keepAliveTimeout = 60_000;
  const listening = new Promise<string>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, options.bind, () => {
      const { port } = server.address() as AddressInfo;
      resolve(`http://${options.advertise ?? options.bind}:${port}`);
    });
  });
  listening.catch(() => undefined);
  // The door never keeps the process alive on its own.
  server.unref();

  return {
    ready: () => listening,
    open(run) {
      const token = randomBytes(32).toString("base64url");
      runs.set(token, {
        ...run,
        token: Buffer.from(token),
        codeAsked: false,
        checksAsked: false,
        checksAnswered: false,
      });
      return {
        token,
        close: () => {
          runs.delete(token);
        },
      };
    },
    get openRuns() {
      return runs.size;
    },
    close: () =>
      new Promise<void>((resolve) => {
        runs.clear();
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
