// WebSockets in the web process (stage 74): Node's HTTP server hands an `Upgrade: websocket`
// request here. It is turned into a web `Request` as any request is (http.ts), offered with a way
// to accept its socket (server/live/upgrade.ts), and run through the host's ordinary `fetch`, so
// the entry decides the client, the path and the origin as for any request. An entry that takes
// the socket finishes the handshake (`ws`); any other answer is written back and the connection
// closed.
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { type WebSocket, WebSocketServer } from "ws";
import { type LiveServerSocket, offerSocket } from "../server/live/upgrade.ts";
import { type RequestOptions, toRequest } from "./http.ts";

/**
 * The largest message a socket takes: a ticket is a few kilobytes, a voice call's audio chunk
 * (100 ms of 16 kHz 16-bit mono) about 3.
 */
const MAX_MESSAGE_BYTES = 64 * 1024;

/** A binary message's bytes as one ArrayBuffer of its own. */
function arrayBufferOf(data: Buffer | ArrayBuffer | Buffer[]): ArrayBuffer {
  if (data instanceof ArrayBuffer) return data;
  const bytes = Array.isArray(data) ? Buffer.concat(data) : data;
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

/** A `ws` socket as the live sockets see it. */
export function serverSocket(ws: WebSocket): LiveServerSocket {
  return {
    send: (text) => ws.send(text),
    close: (code, reason) => ws.close(code, reason),
    onMessage(handler) {
      ws.on("message", (data, binary) => {
        if (!binary) handler(data.toString());
      });
    },
    sendBinary: (data) => ws.send(data),
    onBinary(handler) {
      ws.on("message", (data, binary) => {
        if (binary) handler(arrayBufferOf(data));
      });
    },
    onClose(handler) {
      let told = false;
      const once = () => {
        if (told) return;
        told = true;
        handler();
      };
      ws.on("close", once);
      ws.on("error", once);
    },
  };
}

/** Writes a plain HTTP answer on a socket that was not upgraded, then closes it. */
async function refuse(socket: Duplex, response: Response): Promise<void> {
  const body = response.status === 204 ? "" : await response.text().catch(() => "");
  const head = [
    `HTTP/1.1 ${response.status} ${response.statusText || "Refused"}`,
    "connection: close",
    "content-type: text/plain; charset=utf-8",
    `content-length: ${Buffer.byteLength(body)}`,
    "",
    "",
  ].join("\r\n");
  socket.end(head + body);
}

export interface Upgrader {
  /** One upgrade request, answered by `fetch`. */
  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void;
  /** Closes the sockets it opened that are still open. */
  close(): void;
}

/** Hands upgrade requests to `fetch` (the host's) with their socket on offer. */
export function createUpgrader(
  fetch: (request: Request) => Promise<Response>,
  options: RequestOptions,
): Upgrader {
  const server = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  return {
    upgrade(req, socket, head) {
      socket.on("error", () => socket.destroy());
      let taken = false;
      let request: Request;
      try {
        request = toRequest(req, options);
      } catch {
        socket.destroy();
        return;
      }
      offerSocket(request, (opened) => {
        taken = true;
        server.handleUpgrade(req, socket, head, (ws) => opened(serverSocket(ws)));
      });
      fetch(request)
        .then((response) => (taken ? undefined : refuse(socket, response)))
        .catch((error: unknown) => {
          console.error("cos-host: an upgrade request failed:", error);
          if (!taken) socket.destroy();
        });
    },
    close() {
      for (const ws of server.clients) ws.terminate();
      server.close();
    },
  };
}
