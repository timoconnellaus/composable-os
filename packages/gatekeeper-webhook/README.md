# @composable-os/gatekeeper-webhook

The inbound webhook gatekeeper's own parts: the signature schemes (`src/verify.ts`), the shaping of
a verified delivery into a typed `WebhookEvent` (`src/shape.ts`), the input guards
(`src/validate.ts`), the types agents code against (`src/types.d.ts`) and the endpoint's
configurator spec. Since stage 73 step 3 it is a module of the connections process
(`apps/runner/src/connections/modules/webhook.ts`, ADR 1310 decision 17), not a Worker: the
`cos-gatekeeper-webhook` Worker and its `WebhookEndpoint` Durable Object are deleted. External
systems POST events to the host; the connections process verifies each delivery's signature with
the endpoint's sealed secret, refuses the ones that do not verify, and stores the rest with their
id in the client's schema, in one transaction with the job that delivers them to the event log
(ADR 0113). Stage 5 turns them into automation triggers.

It is auto-provisioned (no connect flow, no credentials of the provider's) and has no outbound
actions.

## Resource

One grantable type, **Webhook endpoint**, URL pattern `webhook://endpoint/:endpointId`. An endpoint
id is 3 to 64 characters of `[a-z0-9-]`. The suggested binding name is `WEBHOOK`. An endpoint is
configured on the connection's account, then bound; a bound endpoint delivers into the event log.

## Routes

`POST <origin>/gatekeeper/webhook/in/:endpointId`. The web process passes the request to the
connections process unchanged (body bytes and headers).

| Answer | When |
| --- | --- |
| `200 {"ok":true,"id":"<event id>"}` | Verified and stored, with the job that delivers it. |
| `200 {"ok":true,"id":"…","duplicate":true}` | Verified, but the delivery id was seen before: acknowledged, not stored or delivered again. |
| `200 {"challenge":"…"}` | A verified Slack `url_verification` request. Nothing is stored. |
| `401 {"ok":false,"error":"<reason>"}` | Missing, malformed or wrong signature, or a stale timestamp. Nothing is stored; the rejection is counted. |
| `404` | Unknown path, invalid endpoint id, or an endpoint not configured and bound. |
| `405` | Not a POST. |
| `413` | Body over 256 KB. |

## Signature schemes

All are HMAC-SHA256 with the endpoint's secret, compared in constant time
(`crypto.subtle.verify`). Signatures are lower- or upper-case hex. Timestamps are Unix seconds and
must be within 5 minutes of now (either direction).

| Scheme | Headers | Signed bytes |
| --- | --- | --- |
| `hmac-sha256` (generic) | `X-Webhook-Signature: sha256=<hex>`, optional `X-Webhook-Timestamp: <unix seconds>` | the raw body, or `${timestamp}.${body}` when the timestamp header is present |
| `github` | `X-Hub-Signature-256: sha256=<hex>` | the raw body |
| `stripe` | `Stripe-Signature: t=<ts>,v1=<hex>[,v1=<hex>…]` (any `v1` may match; other keys ignored) | `${t}.${body}` |
| `slack` | `X-Slack-Signature: v0=<hex>`, `X-Slack-Request-Timestamp: <ts>` | `v0:${ts}:${body}` |

Stripe and Slack secrets are the provider's (`whsec_…`, the app's signing secret) and are used as
given. For GitHub and the generic scheme, let the gatekeeper generate one.

## Events

```ts
type WebhookEvent = {
  id: string;          // provider delivery id, or a generated UUID
  endpointId: string;
  scheme: "hmac-sha256" | "github" | "stripe" | "slack";
  type: string;
  receivedAt: string;  // ISO 8601
  payload: unknown;    // parsed JSON, or { raw: string } when the body is not JSON
  headers: Record<string, string>; // allowlisted, lower-case names
};
```

| Scheme | `id` | `type` |
| --- | --- | --- |
| `github` | `X-GitHub-Delivery` | `github.<X-GitHub-Event>[.<payload.action>]` |
| `stripe` | `payload.id` (the event id) | `payload.type` |
| `slack` | `payload.event_id` | `slack.<payload.event.type>` (else `slack.<payload.type>`) |
| `hmac-sha256` | `X-Webhook-Id` | `X-Webhook-Event`, else `payload.type`, else `webhook` |

An id or type must be printable ASCII without spaces, at most 200 characters; an unusable id is
replaced with a generated one. The kept headers are `content-type`, `user-agent`, the
`x-github-event`/`-delivery`/`-hook-*` headers, `x-slack-request-timestamp`, `x-slack-retry-num`,
`x-slack-retry-reason`, `x-webhook-event`, `x-webhook-id` and `x-webhook-timestamp`. Signature,
authorization and cookie headers are never kept.

Each event is kept in `core_connection_event` under its id (a repeat is not stored again); a
delivered one is kept for 30 days.

## The session

```ts
interface WebhookSession {
  getEndpoint(): Promise<{ endpointId: string; url: string; scheme: WebhookScheme; configured: boolean }>;
  subscribe(hook: WebhookEventHook): Promise<void>; // kept for agents written to it: a bound endpoint already delivers
  listEvents(options?: { limit?: number }): Promise<WebhookEvent[]>; // 1..100, default 20, newest first
}
```

`listEvents` records an observation first. `getEndpoint` never returns the secret. There is no way
to set or read the secret from a session.

## Configuring an endpoint (host and Settings only)

The secret is set only through the configurator (`connection.configure`, pattern
`webhook://endpoint/:endpointId`):

- `configure({ endpointId, scheme, secret? })` → `{ endpointId, scheme, secret, url }`. Without
  `secret`, one is generated (32 random bytes, hex). It is sealed with the connections process's
  key, returned this once, and reconfiguring rotates it.
- `status(endpointId)` → `{ endpointId, url, configured, scheme, configuredAt, hookEnabled,
  accepted, duplicates, rejected, lastReceivedAt, lastRejectedAt, lastRejectionReason }`. Never
  the secret.
- `resourceUrl(endpointId)` → `webhook://endpoint/<endpointId>`.

An endpoint belongs to its connection, in its client's schema. The secret is never logged.

## Development

```sh
pnpm --filter @composable-os/gatekeeper-webhook typecheck
pnpm --filter @composable-os/gatekeeper-webhook test        # the schemes and the shaping, in Node
```

The module's routes, storage and delivery are tested with the runner
(`apps/runner/test/connections-webhook.test.ts`, `apps/runner/test/integrations.test.ts`).
