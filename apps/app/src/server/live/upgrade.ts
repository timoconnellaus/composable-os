// A socket offered with a request (stage 74): the web process's HTTP server (src/node/upgrade.ts)
// hands an `Upgrade: websocket` request to the app's ordinary entry with a way to accept it, so the
// entry decides as it does for any request (the client from the hostname, the path, the origin)
// and only then takes the socket. A request no entry accepts gets the entry's answer and is closed.
//
// No Node types here: the entry reads this module, and `LiveServerSocket` is all it sees of a
// socket.

/** The little of a server-side WebSocket the live sockets use. */
export interface LiveServerSocket {
  send(text: string): void;
  close(code: number, reason: string): void;
  /** Each text message, in order. */
  onMessage(handler: (text: string) => void): void;
  /** A binary message (a voice call's audio, stage 72 step 6). Absent where none is carried. */
  sendBinary?(data: ArrayBuffer): void;
  /** Each binary message, in order. Absent where none is carried. */
  onBinary?(handler: (data: ArrayBuffer) => void): void;
  /** Once, when it closed or failed, from either side. */
  onClose(handler: () => void): void;
}

/** Takes the offered socket: `opened` is given it once the handshake is done. */
export type AcceptSocket = (opened: (socket: LiveServerSocket) => void) => void;

const offers = new WeakMap<Request, AcceptSocket>();

/** Offers the socket of an upgrade request to whichever entry answers `request`. */
export function offerSocket(request: Request, accept: AcceptSocket): void {
  offers.set(request, accept);
}

/** The offered socket's acceptor, or none (a plain request, or one already taken). */
export function takeSocket(request: Request): AcceptSocket | undefined {
  const accept = offers.get(request);
  offers.delete(request);
  return accept;
}
