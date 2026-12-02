// healthSmoke: a good answer is ok, at the version, schema up to date. With `settle`, it takes that
// many in a row: a new workers.dev address answers some requests with Cloudflare's own "Page not
// found" for a while after the first good answer (the install test, beta.23).
import { describe, expect, it } from "vitest";
import { healthSmoke } from "../src/index.ts";

const good = () =>
  Response.json({ status: "ok", version: "1.0.0", migrations: { upToDate: true } });
const notServedYet = () =>
  new Response("<!DOCTYPE html><title>Page not found</title>", {
    status: 404,
    headers: { "content-type": "text/html" },
  });

/** A fetch that gives these answers in turn, then the last one forever; counts the calls. */
function answers(...list: (() => Response)[]) {
  let calls = 0;
  const fetch = (async () => {
    const next = list[Math.min(calls, list.length - 1)] as () => Response;
    calls++;
    return next();
  }) as unknown as typeof globalThis.fetch;
  return { fetch, calls: () => calls };
}

describe("healthSmoke", () => {
  it("takes the first good answer by default", async () => {
    const host = answers(notServedYet, good);
    await healthSmoke("demo.example.workers.dev", "1.0.0", { fetch: host.fetch, delayMs: 0 });
    expect(host.calls()).toBe(2);
  });

  it("with settle, starts counting again after Cloudflare's 404 between good answers", async () => {
    const host = answers(good, notServedYet, good, good, good);
    await healthSmoke("demo.example.workers.dev", "1.0.0", {
      fetch: host.fetch,
      delayMs: 0,
      settle: 3,
    });
    expect(host.calls()).toBe(5);
  });

  it("fails when the address never answers steadily, saying what it last got", async () => {
    const host = answers(good, notServedYet);
    await expect(
      healthSmoke("demo.example.workers.dev", "1.0.0", {
        fetch: host.fetch,
        delayMs: 0,
        settle: 3,
        attempts: 6,
      }),
    ).rejects.toThrow(/smoke check failed for demo\.example\.workers\.dev: HTTP 404/);
    expect(host.calls()).toBe(6);
  });

  it("does not take a good answer at another version", async () => {
    const old = () =>
      Response.json({ status: "ok", version: "0.9.0", migrations: { upToDate: true } });
    const host = answers(old);
    await expect(
      healthSmoke("demo.example.workers.dev", "1.0.0", {
        fetch: host.fetch,
        delayMs: 0,
        attempts: 2,
      }),
    ).rejects.toThrow(/version 0\.9\.0/);
  });
});
