// The webhook module of the connections process (stage 73 step 3) against an in-memory context:
// its routes and limits, the endpoint's sealed secret set only through the configurator, a
// verified delivery stored once under its id, and the counts. integrations.test.ts and
// run-as.test.ts drive it through the host end to end, with the event delivered by its job.
import { describe, expect, it } from "vitest";
import { signForScheme } from "../../../packages/gatekeeper-webhook/src/verify.ts";
import type {
  AccountContext,
  InboundContext,
  InboundEvent,
  ResourceContext,
  Store,
} from "../src/connections/gatekeeper.ts";
import { webhookGatekeeper } from "../src/connections/modules/webhook.ts";

function memoryStore(): Store {
  const map = new Map<string, unknown>();
  return {
    async get<T>(key: string) {
      return (map.has(key) ? structuredClone(map.get(key)) : null) as T | null;
    },
    async put(key, value) {
      map.set(key, structuredClone(value));
    },
    async delete(key) {
      map.delete(key);
    },
    async list<T>(prefix = "") {
      return [...map.entries()]
        .filter(([k]) => k.startsWith(prefix))
        .sort(([a], [b]) => (a < b ? -1 : 1)) as [string, T][];
    },
  };
}

function setup() {
  const secrets = new Map<string, string>();
  const stored = new Map<string, InboundEvent>();
  const account: AccountContext = {
    connectionId: "con_1",
    vendor: "webhook",
    account: memoryStore(),
    secrets: {
      get: async (name) => secrets.get(name) ?? null,
      put: async (name, value) => void secrets.set(name, value),
      delete: async (name) => void secrets.delete(name),
    },
    baseUrl: "http://crm.test/gatekeeper/webhook",
    vars: {},
  };
  const bound = new Set<string>();
  const resource = (url: string): ResourceContext => ({
    ...account,
    resource: {
      url,
      pattern: "webhook://endpoint/:endpointId",
      title: url,
      tsType: "WebhookSession",
      bindingName: "WEBHOOK",
      key: "k1",
    },
    state: memoryStore(),
    journal: {} as ResourceContext["journal"],
    fireHook: async () => {},
    async storeEvent(event) {
      if (stored.has(event.id)) return { duplicate: true };
      stored.set(event.id, event);
      return { duplicate: false };
    },
    recentEvents: async (limit) => [...stored.values()].reverse().slice(0, limit),
  });
  const inbound: InboundContext = {
    vendor: "webhook",
    baseUrl: account.baseUrl,
    vars: {},
    stage: async () => {
      throw new Error("no connect flow");
    },
    flowOpen: async () => false,
    resourceByUrl: async (url) => (bound.has(url) ? resource(url) : null),
  };
  const post = async (
    path: string,
    body: string,
    headers: Record<string, string>,
    method = "POST",
  ) =>
    webhookGatekeeper.inbound?.(inbound, {
      url: `http://crm.test${path}`,
      method,
      headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])),
      body: new TextEncoder().encode(body),
    });
  return { account, secrets, stored, bound, post };
}

describe("the webhook module", () => {
  it("is configured only through the configurator, its secret sealed away and returned once", async () => {
    const { account, secrets } = setup();
    await expect(webhookGatekeeper.bind(account, "webhook://endpoint/billing")).rejects.toThrow(
      /not configured/,
    );
    const configured = (await webhookGatekeeper.configure?.(account, "", "configure", [
      { endpointId: "billing", scheme: "hmac-sha256" },
    ])) as { secret: string; url: string };
    expect(configured.secret).toMatch(/^[0-9a-f]{64}$/);
    expect(configured.url).toBe("http://crm.test/gatekeeper/webhook/in/billing");
    expect(secrets.get("endpoint:billing")).toBe(configured.secret);
    const status = await webhookGatekeeper.configure?.(account, "", "status", ["billing"]);
    expect(JSON.stringify(status)).not.toContain(configured.secret);
    expect(await webhookGatekeeper.bind(account, "webhook://endpoint/billing")).toMatchObject({
      bindingName: "WEBHOOK",
      tsType: "WebhookSession",
    });
  });

  it("answers its routes: 404, 405, 413, 401, then stores a verified event once", async () => {
    const { account, stored, bound, post } = setup();
    const { secret } = ((await webhookGatekeeper.configure?.(account, "", "configure", [
      { endpointId: "billing", scheme: "github" },
    ])) ?? {}) as { secret: string };

    expect((await post("/gatekeeper/webhook/in/Bad_Id", "{}", {}))?.status).toBe(404);
    expect((await post("/gatekeeper/webhook/other", "{}", {}))?.status).toBe(404);
    // Configured but not bound: it receives nothing.
    expect((await post("/gatekeeper/webhook/in/billing", "{}", {}))?.status).toBe(404);
    bound.add("webhook://endpoint/billing");
    expect((await post("/gatekeeper/webhook/in/billing", "", {}, "GET"))?.status).toBe(405);
    expect(
      (await post("/gatekeeper/webhook/in/billing", "x".repeat(256 * 1024 + 1), {}))?.status,
    ).toBe(413);

    const body = JSON.stringify({ action: "opened" });
    const signed = await signForScheme("github", secret, body, Math.floor(Date.now() / 1000));
    const bad = await signForScheme("github", "wrong-secret", body, 0);
    const headers = { ...signed, "X-GitHub-Delivery": "d-1", "X-GitHub-Event": "issues" };
    const refused = await post("/gatekeeper/webhook/in/billing", body, { ...headers, ...bad });
    expect(refused?.status).toBe(401);
    expect(JSON.parse(refused?.body ?? "{}")).toEqual({ ok: false, error: "bad signature" });
    expect(stored.size).toBe(0);

    const first = await post("/gatekeeper/webhook/in/billing", body, headers);
    expect(JSON.parse(first?.body ?? "{}")).toEqual({ ok: true, id: "d-1" });
    const again = await post("/gatekeeper/webhook/in/billing", body, headers);
    expect(JSON.parse(again?.body ?? "{}")).toEqual({ ok: true, id: "d-1", duplicate: true });
    expect([...stored.values()]).toMatchObject([
      {
        id: "d-1",
        type: "github.issues.opened",
        payload: { endpointId: "billing", scheme: "github" },
      },
    ]);
    expect(await webhookGatekeeper.configure?.(account, "", "status", ["billing"])).toMatchObject({
      accepted: 1,
      duplicates: 1,
      rejected: 1,
      lastRejectionReason: "bad signature",
    });
  });

  it("answers Slack's url_verification after verifying, and stores nothing", async () => {
    const { account, stored, bound, post } = setup();
    const { secret } = ((await webhookGatekeeper.configure?.(account, "", "configure", [
      { endpointId: "slack-in", scheme: "slack", secret: "slack-signing-secret" },
    ])) ?? {}) as { secret: string };
    expect(secret).toBe("slack-signing-secret");
    bound.add("webhook://endpoint/slack-in");
    const body = JSON.stringify({ type: "url_verification", challenge: "ch-1" });
    const headers = await signForScheme("slack", secret, body, Math.floor(Date.now() / 1000));
    const answer = await post("/gatekeeper/webhook/in/slack-in", body, headers);
    expect(JSON.parse(answer?.body ?? "{}")).toEqual({ challenge: "ch-1" });
    expect(stored.size).toBe(0);
  });
});
