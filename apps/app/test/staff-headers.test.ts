// The staff address's headers (ADR 1520): what every answer gets, what only a page gets, and that
// an answer's own headers stand.
import { describe, expect, it } from "vitest";
import { withStaffHeaders } from "../src/server/staff-headers.ts";

const get = (url: string) => new Request(url);
const html = (headers: Record<string, string> = {}) =>
  new Response("<!doctype html>", {
    headers: { "content-type": "text/html; charset=utf-8", ...headers },
  });

describe("withStaffHeaders", () => {
  it("gives a page the headers it lacks", () => {
    const out = withStaffHeaders(get("https://staff.example.test/people"), html());
    expect(out.headers.get("x-content-type-options")).toBe("nosniff");
    expect(out.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(out.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(out.headers.get("content-security-policy")).toBe("frame-ancestors 'self'");
    expect(out.headers.get("strict-transport-security")).toBe("max-age=31536000");
  });

  it("says nothing of framing on an answer that is not a page", async () => {
    const out = withStaffHeaders(
      get("https://staff.example.test/api/v1/op/person.list"),
      Response.json({ data: [] }),
    );
    expect(out.headers.get("x-content-type-options")).toBe("nosniff");
    expect(out.headers.has("x-frame-options")).toBe(false);
    expect(out.headers.has("content-security-policy")).toBe(false);
    expect(await out.json()).toEqual({ data: [] });
  });

  it("keeps what an answer already says", () => {
    const out = withStaffHeaders(
      get("https://staff.example.test/oauth/consent"),
      html({
        "x-frame-options": "DENY",
        "content-security-policy": "default-src 'none'",
        "referrer-policy": "no-referrer",
        "strict-transport-security": "max-age=60",
      }),
    );
    expect(out.headers.get("x-frame-options")).toBe("DENY");
    expect(out.headers.get("content-security-policy")).toBe("default-src 'none'");
    expect(out.headers.get("referrer-policy")).toBe("no-referrer");
    expect(out.headers.get("strict-transport-security")).toBe("max-age=60");
  });

  it("asks for HTTPS only where the request came over it", () => {
    const out = withStaffHeaders(get("http://localhost:5173/people"), html());
    expect(out.headers.has("strict-transport-security")).toBe(false);
    expect(out.headers.get("x-frame-options")).toBe("SAMEORIGIN");
  });

  it("makes an answer again when its headers cannot be changed", async () => {
    const fixed = Response.redirect("https://staff.example.test/sign-in", 302);
    const out = withStaffHeaders(get("https://staff.example.test/"), fixed);
    expect(out.status).toBe(302);
    expect(out.headers.get("location")).toBe("https://staff.example.test/sign-in");
    expect(out.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("keeps a stream a stream", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("data: 1\n\n"));
        controller.close();
      },
    });
    const out = withStaffHeaders(
      get("https://staff.example.test/api/assistant/thread/stream"),
      new Response(body, { headers: { "content-type": "text/event-stream" } }),
    );
    expect(out.headers.get("content-type")).toBe("text/event-stream");
    expect(await out.text()).toBe("data: 1\n\n");
  });
});
