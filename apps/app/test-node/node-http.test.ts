// Node's HTTP server in front of the app's `fetch` (stage 68 step 7): requests and responses as
// the web's, the caller's address decided by the host alone, and a process that, on shutdown,
// finishes what it holds within the grace (criterion 13).

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createHeld } from "@composable-os/core/held";
import { afterEach, describe, expect, it } from "vitest";
import { closedByClient, toRequest, writeResponse } from "../src/node/http.ts";

let server: Server | null = null;
afterEach(async () => {
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = null;
});

/** A server whose every request goes through `toRequest`, `handle`, then `writeResponse`. */
async function serve(
  handle: (request: Request) => Promise<Response>,
  callerAddressHeader: string | null = null,
): Promise<string> {
  server = createServer(async (req, res) => {
    const request = toRequest(req, { callerAddressHeader, res });
    await writeResponse(res, await handle(request), req.method);
  });
  await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe("a request through Node's server", () => {
  it("reaches the app as a web Request, with its method, URL, headers and body", async () => {
    const origin = await serve(async (request) =>
      Response.json({
        method: request.method,
        url: request.url,
        type: request.headers.get("content-type"),
        body: await request.text(),
      }),
    );
    const response = await fetch(`${origin}/api/v1/op/task.create?x=1`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"title":"Call Ada"}',
    });
    expect(await response.json()).toEqual({
      method: "POST",
      url: `${origin}/api/v1/op/task.create?x=1`,
      type: "application/json",
      body: '{"title":"Call Ada"}',
    });
  });

  it("writes back the status, every cookie on its own and a streamed body", async () => {
    const origin = await serve(async () => {
      const headers = new Headers({ "content-type": "text/plain" });
      headers.append("set-cookie", "a=1; Path=/; HttpOnly");
      headers.append("set-cookie", "b=2; Path=/");
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("one "));
          controller.enqueue(new TextEncoder().encode("two"));
          controller.close();
        },
      });
      return new Response(body, { status: 201, headers });
    });
    const response = await fetch(origin);
    expect(response.status).toBe(201);
    expect(response.headers.getSetCookie()).toEqual(["a=1; Path=/; HttpOnly", "b=2; Path=/"]);
    expect(await response.text()).toBe("one two");
  });

  it("gives the caller's address as the socket's, never one the caller sent", async () => {
    const origin = await serve(
      async (request) => new Response(request.headers.get("cf-connecting-ip") ?? "none"),
    );
    const response = await fetch(origin, { headers: { "cf-connecting-ip": "203.0.113.9" } });
    expect(await response.text()).toBe("127.0.0.1");
  });

  it("behind a trusted proxy, gives the address its header names, first of a list", async () => {
    const origin = await serve(
      async (request) => new Response(request.headers.get("cf-connecting-ip") ?? "none"),
      "x-viewer-address",
    );
    const named = await fetch(origin, {
      headers: { "x-viewer-address": "198.51.100.7, 10.0.0.1", "cf-connecting-ip": "203.0.113.9" },
    });
    expect(await named.text()).toBe("198.51.100.7");
    // The proxy named none: no address, not the one the caller sent.
    const none = await fetch(origin, { headers: { "cf-connecting-ip": "203.0.113.9" } });
    expect(await none.text()).toBe("none");
  });

  it("aborts the request's signal when the client goes away, and calls that closed by the client", async () => {
    let seen: { aborted: boolean; quiet: boolean } | null = null;
    let answered = () => {};
    const done = new Promise<void>((resolve) => {
      answered = resolve;
    });
    const origin = await serve(async (request) => {
      const error = await new Promise<unknown>((resolve) =>
        request.signal.addEventListener("abort", () => resolve(request.signal.reason)),
      );
      seen = { aborted: request.signal.aborted, quiet: closedByClient(request, error) };
      answered();
      return new Response("nobody reads this");
    });
    const leaving = new AbortController();
    const call = fetch(origin, { signal: leaving.signal }).catch(() => null);
    await new Promise((resolve) => setTimeout(resolve, 50));
    leaving.abort();
    await call;
    await done;
    expect(seen).toEqual({ aborted: true, quiet: true });
  });

  it("calls nothing closed by the client while the client is there", () => {
    const request = new Request("http://x/");
    expect(closedByClient(request, new DOMException("gone", "AbortError"))).toBe(false);
    const aborted = new AbortController();
    aborted.abort();
    const left = new Request("http://x/", { signal: aborted.signal });
    expect(closedByClient(left, new Error("relation does not exist"))).toBe(false);
    expect(closedByClient(left, aborted.signal.reason)).toBe(true);
  });
});

describe("what a process holds", () => {
  it("waits for held work and what it starts, within the grace", async () => {
    const held = createHeld();
    const done: string[] = [];
    held.waitUntil(
      (async () => {
        await new Promise((r) => setTimeout(r, 30));
        done.push("first");
        held.waitUntil(
          new Promise<void>((r) =>
            setTimeout(() => {
              done.push("second");
              r();
            }, 30),
          ),
        );
      })(),
    );
    expect(await held.drain(5_000)).toBe(true);
    expect(done).toEqual(["first", "second"]);
    expect(held.size).toBe(0);
  });

  it("gives up at the grace, telling the caller it was cut off", async () => {
    const held = createHeld();
    held.waitUntil(new Promise(() => {}));
    const started = Date.now();
    expect(await held.drain(50)).toBe(false);
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  it("logs held work that fails, and still drains", async () => {
    const failures: unknown[] = [];
    const held = createHeld((_message, error) => failures.push(error));
    held.waitUntil(Promise.reject(new Error("boom")));
    expect(await held.drain(1_000)).toBe(true);
    expect(failures).toHaveLength(1);
  });
});
