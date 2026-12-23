// What the assistant tests share: a turn, the thread, and a window's socket, through the host's
// own HTTP handlers (stage 72 step 3: the thread is rows, its sockets in the web process).

import type { Principal } from "@composable-os/auth";
import type { AssistantEvent, AssistantThreadState, ThreadServerFrame } from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { expect } from "vitest";
import {
  type AssistantHttpEnv,
  handleSocket,
  handleState,
  handleTurn,
  type SocketRecheck,
} from "../src/server/assistant/http.ts";
import { type LiveServerSocket, offerSocket } from "../src/server/live/upgrade.ts";

const ORIGIN = "https://crm.test";
const appEnv = env as unknown as AssistantHttpEnv;

/** One turn of `principal`'s thread; the events it streamed. */
export async function turn(
  principal: Principal,
  body: Record<string, unknown>,
): Promise<AssistantEvent[]> {
  const response = await handleTurn(
    new Request(`${ORIGIN}/api/assistant/turn`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify(body),
    }),
    appEnv,
    principal,
  );
  expect(response.status).toBe(200);
  return readEvents(response);
}

/** The events of a server-sent stream, in order. */
export async function readEvents(response: Response): Promise<AssistantEvent[]> {
  return (await response.text())
    .split("\n\n")
    .map((frame) => frame.split("\n").find((l) => l.startsWith("data: ")))
    .filter((l): l is string => Boolean(l))
    .map((l) => JSON.parse(l.slice(6)) as AssistantEvent);
}

/** `principal`'s thread as the app reads it. */
export async function threadState(principal: Principal): Promise<AssistantThreadState> {
  const response = await handleState(
    new Request(`${ORIGIN}/api/assistant/thread`),
    appEnv,
    principal,
  );
  return (await response.json()) as AssistantThreadState;
}

/** A window's socket on its thread, as the browser holds it: what the server sent, and sending. */
export interface TestWindow {
  frames: ThreadServerFrame[];
  /** The next frame (from index `from`) that passes `test`. */
  next(test: (f: ThreadServerFrame) => boolean, from?: number): Promise<ThreadServerFrame>;
  send(frame: unknown): void;
  close(): void;
  /** How the server closed it, if it did. */
  closed: { code: number; reason: string } | null;
}

/**
 * Opens a window's socket on `principal`'s thread through `handleSocket`, as the web process's
 * HTTP server offers it (src/node/upgrade.ts), in `on` (another process's environment, to test
 * two web processes).
 */
export async function openWindow(
  principal: Principal,
  options: { on?: AssistantHttpEnv; path?: string; recheck?: SocketRecheck } = {},
): Promise<TestWindow> {
  const request = new Request(`${ORIGIN}${options.path ?? "/api/assistant/socket"}`, {
    headers: { upgrade: "websocket", origin: ORIGIN },
  });
  const messageHandlers: ((text: string) => void)[] = [];
  const closeHandlers: (() => void)[] = [];
  const frames: ThreadServerFrame[] = [];
  const waiters: {
    test: (f: ThreadServerFrame) => boolean;
    resolve: (f: ThreadServerFrame) => void;
  }[] = [];
  const window: TestWindow = {
    frames,
    closed: null,
    next: (test, from = 0) =>
      new Promise<ThreadServerFrame>((resolve, reject) => {
        const seen = frames.slice(from).find(test);
        if (seen) return resolve(seen);
        waiters.push({ test, resolve });
        setTimeout(() => reject(new Error("timed out waiting for a frame")), 10_000);
      }),
    send: (frame) => {
      for (const handler of messageHandlers) handler(JSON.stringify(frame));
    },
    close: () => {
      for (const handler of closeHandlers.splice(0)) handler();
    },
  };
  const server: LiveServerSocket = {
    send(text) {
      const frame = JSON.parse(text) as ThreadServerFrame;
      frames.push(frame);
      for (const w of [...waiters]) {
        if (w.test(frame)) {
          waiters.splice(waiters.indexOf(w), 1);
          w.resolve(frame);
        }
      }
    },
    close(code, reason) {
      window.closed = { code, reason };
      for (const handler of closeHandlers.splice(0)) handler();
    },
    onMessage: (handler) => messageHandlers.push(handler),
    onClose: (handler) => closeHandlers.push(handler),
  };
  let opened = false;
  offerSocket(request, (open) => {
    opened = true;
    open(server);
  });
  const response = await handleSocket(request, options.on ?? appEnv, principal, options.recheck);
  if (!opened) throw new Error(`the socket was refused: ${response.status}`);
  return window;
}
