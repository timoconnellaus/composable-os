// The webhook gatekeeper as a module of the connections process (stage 73 step 3). External
// systems POST signed events to `<origin>/gatekeeper/webhook/in/<endpointId>`; web passes the
// request through unchanged, and here the endpoint's signature is checked against its sealed
// secret, the delivery shaped into a typed event and stored with its id in the client's schema,
// in one transaction with the job that delivers it (store.ts). A repeat of an id is acknowledged
// and stored once. The pure parts (the signature schemes, the shaping, the guards) are the
// Worker's, from packages/gatekeeper-webhook, unchanged.
//
// An endpoint is configured on the connection's account (scheme, signing secret) and receives
// once its resource `webhook://endpoint/<id>` is bound: a bound endpoint delivers into the event
// log from then on, as before (ADR 0113).

import { shapeDelivery } from "../../../../../packages/gatekeeper-webhook/src/shape.ts";
import type {
  WebhookEvent,
  WebhookScheme,
} from "../../../../../packages/gatekeeper-webhook/src/types.js";
import TYPES_CODE from "../../../../../packages/gatekeeper-webhook/src/types.txt";
import {
  assertEndpointId,
  ENDPOINT_URL_PATTERN,
  endpointIdFromUrl,
  endpointUrl,
  isEndpointId,
  parseConfigureInput,
  parseListLimit,
} from "../../../../../packages/gatekeeper-webhook/src/validate.ts";
import {
  type RejectionReason,
  verifySignature,
} from "../../../../../packages/gatekeeper-webhook/src/verify.ts";
import { type AccountContext, type Gatekeeper, jsonAnswer } from "../gatekeeper.ts";

/** The largest body accepted (web refuses a larger one before it gets here). */
const MAX_BODY_BYTES = 256 * 1024;

interface EndpointConfig {
  scheme: WebhookScheme;
  configuredAt: string;
}

interface EndpointStats {
  accepted: number;
  duplicates: number;
  rejected: number;
  lastReceivedAt: string | null;
  lastRejectedAt: string | null;
  lastRejectionReason: RejectionReason | null;
}

const NO_STATS: EndpointStats = {
  accepted: 0,
  duplicates: 0,
  rejected: 0,
  lastReceivedAt: null,
  lastRejectedAt: null,
  lastRejectionReason: null,
};

const configKey = (endpointId: string) => `endpoint:${endpointId}`;
const statsKey = (endpointId: string) => `stats:${endpointId}`;
const secretName = (endpointId: string) => `endpoint:${endpointId}`;

function deliveryUrl(account: { baseUrl: string }, endpointId: string): string {
  return `${account.baseUrl}/in/${endpointId}`;
}

function newSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function statusOf(account: AccountContext, endpointId: string) {
  const config = await account.account.get<EndpointConfig>(configKey(endpointId));
  const stats = (await account.account.get<EndpointStats>(statsKey(endpointId))) ?? NO_STATS;
  return {
    endpointId,
    url: deliveryUrl(account, endpointId),
    configured: config !== null,
    scheme: config?.scheme ?? null,
    configuredAt: config?.configuredAt ?? null,
    // A bound endpoint delivers into the event log; there is no separate hook to enable.
    hookEnabled: config !== null,
    ...stats,
  };
}

async function count(
  account: AccountContext,
  endpointId: string,
  change: (stats: EndpointStats) => void,
): Promise<void> {
  const stats = {
    ...((await account.account.get<EndpointStats>(statsKey(endpointId))) ?? NO_STATS),
  };
  change(stats);
  await account.account.put(statsKey(endpointId), stats);
}

export const webhookGatekeeper: Gatekeeper = {
  vendor: "webhook",

  describe() {
    return { displayName: "Inbound webhooks", autoProvisionsAccount: true };
  },

  types() {
    return TYPES_CODE;
  },

  async provision() {
    // Nothing to make: an endpoint is configured, then bound.
  },

  async describeAccount() {
    return { label: "Inbound webhooks" };
  },

  async revoke(account) {
    for (const [key] of await account.account.list(`endpoint:`)) {
      await account.secrets.delete(key);
    }
  },

  async supportedResources() {
    return [
      {
        urlPattern: ENDPOINT_URL_PATTERN,
        title: "Webhook endpoint",
        description: "Receive signed events that an external system posts to a CRM URL.",
        grantable: true,
      },
    ];
  },

  async bind(account, url) {
    const endpointId = endpointIdFromUrl(url);
    if (!(await account.account.get<EndpointConfig>(configKey(endpointId)))) {
      throw new Error(`Webhook endpoint ${endpointId} is not configured yet`);
    }
    return {
      url: endpointUrl(endpointId),
      pattern: ENDPOINT_URL_PATTERN,
      title: `Webhook endpoint ${endpointId}`,
      tsType: "WebhookSession",
      bindingName: "WEBHOOK",
      hookTsType: "WebhookEventHook",
    };
  },

  configureReads: ["resourceUrl", "status"],

  /** The configurator: host and Settings only. The only way to set an endpoint's secret. */
  async configure(account, _pattern, method, args) {
    if (method === "resourceUrl") return endpointUrl(assertEndpointId(args[0]));
    if (method === "status") return statusOf(account, assertEndpointId(args[0]));
    if (method === "configure") {
      const { endpointId, scheme, secret: given } = parseConfigureInput(args[0]);
      const secret = given ?? newSecret();
      await account.secrets.put(secretName(endpointId), secret);
      await account.account.put(configKey(endpointId), {
        scheme,
        configuredAt: new Date().toISOString(),
      } satisfies EndpointConfig);
      // Returned this once; never readable again.
      return { endpointId, scheme, secret, url: deliveryUrl(account, endpointId) };
    }
    throw new Error("Not a configurator method");
  },

  session(context) {
    const endpointId = endpointIdFromUrl(context.resource.url);
    const queue = context.queue;
    return {
      /** The endpoint's public URL, scheme and whether its secret is set. Never the secret. */
      async getEndpoint() {
        const status = await statusOf(context, endpointId);
        return {
          endpointId,
          url: status.url,
          scheme: status.scheme ?? "hmac-sha256",
          configured: status.configured,
        };
      },
      /** A bound endpoint already delivers into the event log; kept for agents written to it. */
      async subscribe() {},
      /** The most recent verified events, newest first, after recording the read. */
      async listEvents(options?: { limit?: number }): Promise<WebhookEvent[]> {
        const limit = parseListLimit(options);
        await queue.authorizeObservation({
          title: `List webhook events (${endpointId})`,
          description: `Read up to ${limit} recent events received at webhook endpoint \`${endpointId}\`.`,
        } as never);
        const events = await context.recentEvents(limit);
        return events.map((e) => e.payload as WebhookEvent);
      },
    };
  },

  async apply() {
    throw new Error("Webhook endpoints implement no actions.");
  },

  async reject() {
    throw new Error("Webhook endpoints implement no actions.");
  },

  async inbound(context, request) {
    const url = new URL(request.url);
    const match = /^\/gatekeeper\/webhook\/in\/([^/]+)$/.exec(url.pathname);
    const endpointId = match?.[1];
    if (!endpointId || !isEndpointId(endpointId)) {
      return jsonAnswer({ ok: false, error: "not found" }, 404);
    }
    if (request.method !== "POST") {
      const answer = jsonAnswer({ ok: false, error: "method not allowed" }, 405);
      return { ...answer, headers: { ...answer.headers, allow: "POST" } };
    }
    if (request.body.byteLength > MAX_BODY_BYTES) {
      return jsonAnswer({ ok: false, error: "payload too large" }, 413);
    }
    const resource = await context.resourceByUrl(endpointUrl(endpointId));
    const config = resource && (await resource.account.get<EndpointConfig>(configKey(endpointId)));
    const secret = resource && (await resource.secrets.get(secretName(endpointId)));
    if (!resource || !config || !secret) {
      return jsonAnswer({ ok: false, error: "unknown endpoint" }, 404);
    }
    const now = Date.now();
    const verified = await verifySignature(
      config.scheme,
      secret,
      request.headers,
      request.body,
      Math.floor(now / 1000),
    );
    if (!verified.ok) {
      await count(resource, endpointId, (s) => {
        s.rejected++;
        s.lastRejectedAt = new Date(now).toISOString();
        s.lastRejectionReason = verified.reason;
      });
      return jsonAnswer({ ok: false, error: verified.reason }, 401);
    }
    const shaped = shapeDelivery({
      endpointId,
      scheme: config.scheme,
      headers: request.headers,
      body: request.body,
      receivedAt: new Date(now),
    });
    if (shaped.kind === "slack-challenge") return jsonAnswer({ challenge: shaped.challenge });
    const { event } = shaped;
    const { duplicate } = await resource.storeEvent({
      id: event.id,
      type: event.type,
      payload: event,
    });
    await count(resource, endpointId, (s) => {
      if (duplicate) s.duplicates++;
      else {
        s.accepted++;
        s.lastReceivedAt = event.receivedAt;
      }
    });
    return jsonAnswer(
      duplicate ? { ok: true, id: event.id, duplicate: true } : { ok: true, id: event.id },
    );
  },
};
