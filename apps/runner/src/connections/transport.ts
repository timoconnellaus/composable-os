// The local call to the connections process (stage 73 step 2, ADR 1310 decision 17): plain JSON over
// HTTP on a Unix socket in a volume only the fleet's three containers share. The process opens no
// network port. A request carries the client's scope, the method and its input; the answer is the
// value, or the error's code and message. In a test, and in local development with one process
// (`COS_ROLE=all`), the same requests go to the process in this process, through the same JSON.
//
// What web and worker hold is `CONNECTIONS`, a binding whose every method takes the method's input
// and the client's scope (`CONNECTIONS.call(input, scope)`), so a draft's environment can refuse
// it method by method as it refused the integration host's (`@composable-os/db/client-draft`).

import { rm } from "node:fs/promises";
import { createServer, request as httpRequest, type Server } from "node:http";
import type { ConnectionsProcess } from "./process.ts";

export interface ConnectionsRequest {
  scope: string;
  method: string;
  input: unknown;
}

export type ConnectionsAnswer =
  | { ok: true; value: unknown }
  | { ok: false; error: { code: string | null; message: string } };

export type Transport = (request: ConnectionsRequest) => Promise<ConnectionsAnswer>;

/** A failure the connections process answered with, as its code and message. */
export class ConnectionsError extends Error {
  readonly code: string | null;
  constructor(code: string | null, message: string) {
    super(message);
    this.name = "ConnectionsError";
    this.code = code;
  }
}

/** What web and worker hold: each method takes its input and the client's scope. */
export type ConnectionsBinding = Record<
  string,
  (input: unknown, scope: string) => Promise<unknown>
>;

/** The binding over a transport. */
export function connectionsBinding(transport: Transport): ConnectionsBinding {
  return new Proxy(Object.freeze({}) as ConnectionsBinding, {
    get(_target, method) {
      if (typeof method !== "string" || method === "then" || method === "toJSON") return undefined;
      return async (input: unknown, scope: string) => {
        const answer = await transport({ scope, method, input: input ?? null });
        if (answer.ok) return answer.value;
        throw new ConnectionsError(answer.error.code, answer.error.message);
      };
    },
  });
}

/** The answer to one request, from the process. */
async function answer(
  process: ConnectionsProcess,
  request: ConnectionsRequest,
): Promise<ConnectionsAnswer> {
  try {
    if (typeof request?.scope !== "string" || typeof request.method !== "string") {
      throw new Error("Not a connections request");
    }
    const value = await process.handle(request.scope, request.method, request.input);
    return { ok: true, value: value === undefined ? null : value };
  } catch (error) {
    const code = (error as { code?: unknown })?.code;
    return {
      ok: false,
      error: {
        code: typeof code === "string" ? code : null,
        message: (error instanceof Error ? error.message : String(error)).slice(0, 2000),
      },
    };
  }
}

/** The process in this process: the same JSON, no socket (tests; `COS_ROLE=all` in development). */
export function inProcessTransport(process: ConnectionsProcess): Transport {
  return async (request) => {
    const sent = JSON.parse(JSON.stringify(request)) as ConnectionsRequest;
    return JSON.parse(JSON.stringify(await answer(process, sent))) as ConnectionsAnswer;
  };
}

/** The most a request may carry (an inbound body is at most 256 KB, base64). */
const REQUEST_MAX_BYTES = 2 * 1024 * 1024;

/** Serves `process` on a Unix socket at `path`. */
export async function serveConnections(
  process: ConnectionsProcess,
  path: string,
): Promise<{ server: Server; close(): Promise<void> }> {
  const server = createServer((req, res) => {
    if (req.method !== "POST" || req.url !== "/call") {
      res.writeHead(404).end();
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.byteLength;
      if (size > REQUEST_MAX_BYTES) {
        res.writeHead(413).end();
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", async () => {
      if (res.writableEnded) return;
      let body: ConnectionsAnswer;
      try {
        body = await answer(
          process,
          JSON.parse(Buffer.concat(chunks).toString("utf8")) as ConnectionsRequest,
        );
      } catch {
        body = { ok: false, error: { code: null, message: "Not a connections request" } };
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    });
  });
  // A socket left by a process that died is removed first.
  await rm(path, { force: true });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(path, () => resolve());
  });
  return {
    server,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeIdleConnections();
      }),
  };
}

/** Requests to the process listening at the Unix socket `path`. */
export function socketTransport(path: string, options: { timeoutMs?: number } = {}): Transport {
  const timeout = options.timeoutMs ?? 120_000;
  return (request) =>
    new Promise<ConnectionsAnswer>((resolve, reject) => {
      const body = Buffer.from(JSON.stringify(request));
      const req = httpRequest(
        {
          socketPath: path,
          path: "/call",
          method: "POST",
          headers: { "content-type": "application/json", "content-length": body.byteLength },
          timeout,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk: Buffer) => chunks.push(chunk));
          res.on("end", () => {
            if (res.statusCode !== 200) {
              reject(new Error(`The connections process answered ${res.statusCode}`));
              return;
            }
            try {
              resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")) as ConnectionsAnswer);
            } catch (error) {
              reject(error);
            }
          });
        },
      );
      req.on("timeout", () => req.destroy(new Error("The connections process did not answer")));
      req.on("error", (error) =>
        reject(new Error(`The connections process could not be reached: ${error.message}`)),
      );
      req.end(body);
    });
}
