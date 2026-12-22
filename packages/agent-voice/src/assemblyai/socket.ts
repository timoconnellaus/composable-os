// Opening a provider's WebSocket from the host's process (Node, stage 72 step 6): Node's WebSocket
// takes request headers as an option, the way to send an Authorization header on a socket. The key
// never goes in a URL.

/** The part of a WebSocket the providers use, so tests can stand in for the far end. */
export interface ProviderSocket {
  send(data: string | ArrayBuffer | ArrayBufferView): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
  addEventListener(
    type: "close",
    listener: (event: { code: number; reason: string }) => void,
  ): void;
  addEventListener(type: "error", listener: (event: unknown) => void): void;
}

export type SocketOpener = (url: string, apiKey: string) => Promise<ProviderSocket>;

/** Node's WebSocket constructor: the standard one, plus request headers (undici's option). */
type HeaderedWebSocket = new (url: string, init: { headers: Record<string, string> }) => WebSocket;

/** The default opener. `url` is `wss://…`; the error says only how the provider answered. */
export const openProviderSocket: SocketOpener = (url, apiKey) =>
  new Promise((resolve, reject) => {
    const Socket = globalThis.WebSocket as unknown as HeaderedWebSocket;
    const socket = new Socket(url, { headers: { Authorization: apiKey } });
    socket.binaryType = "arraybuffer";
    const opened = () => {
      socket.removeEventListener("error", failed);
      resolve(socket as unknown as ProviderSocket);
    };
    const failed = () => {
      socket.removeEventListener("open", opened);
      reject(new Error("The speech provider refused the connection"));
    };
    socket.addEventListener("open", opened, { once: true });
    socket.addEventListener("error", failed, { once: true });
  });
