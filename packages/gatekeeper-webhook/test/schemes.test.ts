// The webhook gatekeeper's pure parts in Node (stage 73 step 3): each scheme's signature, the
// timestamp window, and the shaping of a verified delivery. The module's routes, storage and
// delivery are tested with the runner (apps/runner/test/connections-webhook.test.ts).
import { describe, expect, it } from "vitest";
import { shapeDelivery } from "../src/shape.ts";
import type { WebhookScheme } from "../src/types.js";
import { parseConfigureInput, parseListLimit } from "../src/validate.ts";
import { signForScheme, TIMESTAMP_TOLERANCE_SECONDS, verifySignature } from "../src/verify.ts";

const SECRET = "whsec_test_secret_value";
const NOW = 1_800_000_000;
const bytes = (text: string) => new TextEncoder().encode(text);
const lower = (headers: Record<string, string>) =>
  Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));

describe("signatures", () => {
  const schemes: WebhookScheme[] = ["hmac-sha256", "github", "stripe", "slack"];
  for (const scheme of schemes) {
    it(`${scheme}: accepts its own signature and refuses another secret's`, async () => {
      const body = JSON.stringify({ id: "evt_1", type: "thing.happened" });
      const headers = lower(await signForScheme(scheme, SECRET, body, NOW));
      expect(await verifySignature(scheme, SECRET, headers, bytes(body), NOW)).toEqual({
        ok: true,
      });
      expect(await verifySignature(scheme, "another-secret", headers, bytes(body), NOW)).toEqual({
        ok: false,
        reason: "bad signature",
      });
      expect(await verifySignature(scheme, SECRET, {}, bytes(body), NOW)).toMatchObject({
        ok: false,
      });
    });
  }

  it("refuses a timestamp outside the window", async () => {
    const body = "{}";
    const headers = lower(await signForScheme("stripe", SECRET, body, NOW));
    const late = NOW + TIMESTAMP_TOLERANCE_SECONDS + 1;
    expect(await verifySignature("stripe", SECRET, headers, bytes(body), late)).toEqual({
      ok: false,
      reason: "stale timestamp",
    });
  });

  it("accepts a Stripe header carrying several v1 signatures when one matches", async () => {
    const body = "{}";
    const good = (await signForScheme("stripe", SECRET, body, NOW))["Stripe-Signature"] ?? "";
    const header = `${good.split(",")[0]},v1=${"0".repeat(64)},${good.split(",")[1]}`;
    expect(
      await verifySignature("stripe", SECRET, { "stripe-signature": header }, bytes(body), NOW),
    ).toEqual({ ok: true });
  });
});

describe("shaping", () => {
  const shape = (scheme: WebhookScheme, headers: Record<string, string>, body: string) =>
    shapeDelivery({
      endpointId: "billing",
      scheme,
      headers,
      body: bytes(body),
      receivedAt: new Date(NOW * 1000),
    });

  it("takes each scheme's id and type, and keeps only allowlisted headers", () => {
    const github = shape(
      "github",
      {
        "x-github-delivery": "d-1",
        "x-github-event": "issues",
        "x-hub-signature-256": "sha256=…",
        authorization: "Bearer x",
      },
      JSON.stringify({ action: "opened" }),
    );
    expect(github).toMatchObject({
      kind: "event",
      event: { id: "d-1", type: "github.issues.opened", endpointId: "billing" },
    });
    if (github.kind === "event") {
      expect(Object.keys(github.event.headers)).toEqual(["x-github-event", "x-github-delivery"]);
    }
    expect(
      shape("stripe", {}, JSON.stringify({ id: "evt_9", type: "invoice.paid" })),
    ).toMatchObject({ event: { id: "evt_9", type: "invoice.paid" } });
    expect(shape("hmac-sha256", {}, "not json")).toMatchObject({
      event: { type: "webhook", payload: { raw: "not json" } },
    });
  });

  it("answers Slack's url_verification with its challenge", () => {
    expect(
      shape("slack", {}, JSON.stringify({ type: "url_verification", challenge: "c" })),
    ).toEqual({ kind: "slack-challenge", challenge: "c" });
  });
});

describe("guards", () => {
  it("checks a configure input and a list limit", () => {
    expect(parseConfigureInput({ endpointId: "billing", scheme: "github" })).toEqual({
      endpointId: "billing",
      scheme: "github",
    });
    expect(() => parseConfigureInput({ endpointId: "Bad Id", scheme: "github" })).toThrow();
    expect(() => parseConfigureInput({ endpointId: "billing", scheme: "md5" })).toThrow();
    expect(parseListLimit(undefined)).toBe(20);
    expect(() => parseListLimit({ limit: 1000 })).toThrow();
  });
});
