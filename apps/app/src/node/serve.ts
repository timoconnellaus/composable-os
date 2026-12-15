// The `web` process's HTTP server (stage 68 step 7): the client's built files from `clientDir`,
// every other request through the host, and an upgrade request (a live socket, stage 74) through
// the host's `upgrade`. On close it stops accepting connections, and the host finishes what it
// holds (host.ts).

import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import type { NodeHost } from "./host.ts";
import { closedByClient, toRequest, writeResponse } from "./http.ts";

const TYPES: Readonly<Record<string, string>> = {
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".map": "application/json",
};

/** The file under `root` a GET for `pathname` names, if there is one; never outside `root`. */
async function staticFile(root: string, pathname: string): Promise<string | null> {
  if (pathname === "/" || pathname.endsWith("/")) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const file = normalize(join(root, decoded));
  if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) return null;
  try {
    return (await stat(file)).isFile() ? file : null;
  } catch {
    return null;
  }
}

/** Sends the built file: hashed assets are kept for a year, everything else revalidated. */
function sendFile(req: IncomingMessage, res: ServerResponse, file: string, size: number): void {
  const immutable = file.includes(`${sep}assets${sep}`);
  res.writeHead(200, {
    "content-type": TYPES[extname(file)] ?? "application/octet-stream",
    "content-length": String(size),
    "cache-control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
    "x-content-type-options": "nosniff",
  });
  if (req.method === "HEAD") res.end();
  else createReadStream(file).pipe(res);
}

export interface WebServer {
  readonly server: Server;
  /** Where it listens. */
  readonly address: { host: string; port: number };
  /** Stops accepting connections and closes idle ones. */
  close(): Promise<void>;
}

/** Serves `host` over HTTP on the settings' port, its client's files from `clientDir`. */
export async function serveHost(
  host: NodeHost,
  options: { clientDir: string | null; port?: number; hostname?: string },
): Promise<WebServer> {
  const { settings } = host;
  const server = createServer(async (req, res) => {
    let request: Request | null = null;
    try {
      const method = req.method ?? "GET";
      if (options.clientDir && (method === "GET" || method === "HEAD")) {
        const pathname = new URL(req.url ?? "/", "http://x").pathname;
        const file = await staticFile(options.clientDir, pathname);
        if (file) {
          sendFile(req, res, file, (await stat(file)).size);
          return;
        }
      }
      request = toRequest(req, { callerAddressHeader: settings.callerAddressHeader, res });
      await writeResponse(res, await host.fetch(request), method);
    } catch (error) {
      // A client that went away mid-request is not the host's failure (stage 68 step 12).
      if (request && closedByClient(request, error)) {
        res.destroy();
        return;
      }
      console.error("cos-host: a request failed:", error);
      if (!res.headersSent) res.writeHead(500, { "content-type": "text/plain" });
      res.end("Internal error");
    }
  });
  server.on("upgrade", (req, socket, head) => host.upgrade(req, socket, head));
  const port = options.port ?? settings.port;
  const hostname = options.hostname ?? settings.host;
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, hostname, () => resolve());
  });
  const bound = server.address();
  const address = {
    host: hostname,
    port: typeof bound === "object" && bound ? bound.port : port,
  };
  return {
    server,
    address,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeIdleConnections();
      }),
  };
}

/**
 * Shuts the process down on SIGTERM or SIGINT: stops taking work (the server, then the host's
 * clock and new requests), finishes what it holds within the grace, then exits.
 */
export function shutDownOnSignal(host: NodeHost, web: WebServer | null): void {
  let stopping = false;
  const stop = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    console.log(`cos-host: ${signal}: finishing what is held, then exiting`);
    const listening = web?.close();
    const finished = await host.close();
    await listening;
    if (!finished) console.error("cos-host: the grace ran out with work still held; it is cut off");
    process.exit(0);
  };
  process.once("SIGTERM", () => void stop("SIGTERM"));
  process.once("SIGINT", () => void stop("SIGINT"));
}
