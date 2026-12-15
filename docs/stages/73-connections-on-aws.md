# Stage 73: Connections on AWS

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/architecture.md`](../architecture.md)
(Integrations), [`CONTEXT.md`](../../CONTEXT.md) (Gatekeeper, Connection, Integration host,
Outbound action, Connection binding), [`UPSTREAMS.md`](../../UPSTREAMS.md) (Vendored from
cloudflare-os; Our own gatekeepers), ADRs
[1310](../adr/1310-one-target-aws.md),
[0007](../adr/0007-integrations-are-gatekeepers.md),
[0050](../adr/0050-integration-host-and-connections.md),
[0110](../adr/0110-integration-host-per-connection.md),
[0111](../adr/0111-outbound-actions-in-the-approval-queue.md),
[0112](../adr/0112-email-calendar-sync-service.md),
[0113](../adr/0113-inbound-webhooks-and-integration-events.md),
[0114](../adr/0114-own-gatekeepers-pickers-and-host-modules.md),
[0429](../adr/0429-payments-gatekeeper-verified-events-and-refunds.md) and
[0456](../adr/0456-the-hosts-sign-in-mail.md); stages [68](68-host-on-node.md),
[69](69-lambda-sandbox.md), [70](70-deploy-to-aws.md) and [71](71-models-vectors-mail-on-aws.md);
code: `apps/runner/src/integrations/` (`host.ts`, `queue.ts`, `sync.ts`, `senders.ts`),
`packages/core/src/integrations/runtime.ts`, `packages/gatekeeper-interface/src/gatekeeper.ts`,
`packages/gatekeeper-kit/src/`, `packages/gatekeeper-payments/src/` (`stripe.ts`, `events.ts`),
`packages/gatekeeper-text/src/events.ts`, `packages/gatekeeper-email-send/src/worker.ts`.

Status: **spec agreed (2026-12-14)**. The owner agreed it in that day's interview (ADR 1310 decision 40). The owner's answers: Telnyx for text messages,
Google calendar before Microsoft (decision 36).

> Revised 2026-12-14 ([ADR 1310](../adr/1310-one-target-aws.md)): AWS is the only target, and the
> owner chose the shape: gatekeepers become modules in a separate connections process on the box,
> the only process that decrypts and holds provider credentials (decision 17). The old options (a)
> and (b) and the question between them are gone. Each step moves a gatekeeper and deletes its
> Worker; the last deletes the integration host's Durable Object. Residency (decision 10) answers
> the old question 2: providers hold what they hold, and each is named to the client. The
> owner's answer later the same day settles this revision's question on the gatekeepers no product
> uses: they are deleted in this stage, not ported (decision 29).

## Goal

The Node host can take payments, send text messages, send and receive mail, receive webhooks and
read a calendar, through a connections process that alone holds provider credentials, with
everything a connection stores kept in the client's schema in Sydney. The rule that external
access goes only through gatekeepers holds. The gatekeeper Workers and the integration host's
Durable Object are deleted.

## What exists today (from the code)

- **Core sees a port.** `IntegrationRuntime` (`packages/core/src/integrations/runtime.ts`) is
  what operations call: `startConnect`, `provision`, `redeem`, `reconnect`, `disconnect`, binding
  a resource, calling a gatekeeper, applying an outbound action. Core imports nothing from
  Cloudflare. The database holds a mirror for the UI only (`core_integration_connection`, ADR
  0110).
- **The port's only implementation is a Durable Object.** `IntegrationHost`
  (`apps/runner/src/integrations/host.ts`, about 1,700 lines), one object per connection. In its
  own storage it keeps the connected account, a staged account during a connect, one gatekeeper
  facet per bound resource (`ctx.facets.get`), hook controllers, and sync state driven by its
  alarm.
- **What it stores are RPC stubs.** The account is a `Fetcher<GatekeeperUser>`; a facet is made
  from a stored Durable Object class stub; a hook controller is a stored stub. The runner sets
  the compatibility flag `allow_irrevocable_stub_storage` for this (ADR 0110).
- **The interface is vendored.** `packages/gatekeeper-interface/src/gatekeeper.ts` (2,033 lines,
  unchanged from upstream) types everything as `WorkerEntrypoint`, `DurableObject`, `RpcTarget`
  and `RpcStub` from `cloudflare:workers`. Methods return `DurableObjectClass` values
  (`getGatekeeperClassFor`), take stubs (`startSession(approvalQueue: RpcStub<ApprovalQueue>)`,
  `bindHook`), and pass `ReadableStream`s.
- **`packages/gatekeeper-kit`** (vendored) is written over Durable Object key-value storage:
  the action journal, the hook delivery queue, credentials, cursors, observers.
- **The gatekeepers.** Twelve packages have a Worker configuration: `email`, `email-send`,
  `google`, `mcp`, `microsoft`, `payments`, `slack`, `slack-post`, `text`, `webhook`,
  `websearch`, `zoominfo`. Two more (`accounting`, `booking-system`) have only a fake provider's
  configuration. A search for `extends DurableObject` in their sources finds 46 lines and for
  `extends WorkerEntrypoint` 59 (fakes included). Seven are vendored (UPSTREAMS.md: `email`,
  `google`, `mcp`, `microsoft`, `slack`, `websearch`, `zoominfo`); the rest are ours.
- **What a gatekeeper keeps at rest,** as far as the first survey read:

  | Gatekeeper | Kept in its Durable Objects |
  | --- | --- |
  | `payments` | `PaymentsEvents`: each verified provider event as JSON until delivered, and seen ids; provider references in key-value storage |
  | `text` | `TextEvents`: seen ids, provider references, hashes of numbers that said stop or help, and events waiting for delivery, which name a member's number |
  | `webhook` | `WebhookEndpoint`: each received event with its payload until delivered |
  | `email-send` | A send history (recipients and subject, later scrubbed) and the journal of messages waiting for approval |
  | `email` | The owner, the hook and a nonce. It parses each message and hands it on; the host keeps bodies in its own bucket (`email-bodies/`, `packages/core/src/sync/ingest.ts`) |
  | `google`, `microsoft`, `slack` | OAuth tokens, watch and cursor state, and per-resource state. Not read in full |

- **Sender domains per client** are passed by the host to `email-send` (`senders.ts`, the
  registry's sender domains; stage 71 moves their check to SES).
- **Extension code reaches a gatekeeper** only through a `codemode:<gatekeeper>` host module,
  which calls the integration host as the caller (ADR 0114).
- **Mail in** is the `email()` handler of `packages/gatekeeper-email`.
- **The text gatekeeper** ships with a fake provider only; a real provider is one more
  implementation of `TextProvider`.

## The audit (step 1)

Read from the code on 2026-12-15, per gatekeeper: what it keeps at rest, where it keeps it today,
and where it goes in the connections process. "Kit" is the vendored `gatekeeper-kit`'s Durable
Object key-value storage (the action journal, the hook delivery queue, credentials, observers).
Everything in the last column is a row in the client's own schema, in Sydney with the fleet's
Postgres; nothing leaves it but the call to the provider.

| Gatekeeper | Keeps at rest today | Where today | In the connections process |
| --- | --- | --- | --- |
| integration host | the account stub, a staged account, a facet per resource (class stubs), hook controllers, the sync config and cursors, a staged connect's nonce hash | `IntegrationHost`'s storage, one object per connection | `core_connection_state` parts `meta`, `account`, `staged-account`, `resource`, `hook`, `r:<key>`; wake-ups are `connection-wake` jobs |
| `webhook` | the endpoint's scheme and signing secret, counts, the last 100 events, seen ids for 30 days, the hook's initiator and its delivery queue | `WebhookEndpoint`, one object per endpoint id (global to a deployment) | config and counts in `core_connection_state` (`account`), the secret sealed in `core_connection_secret`, events and their ids in `core_connection_event` (built, step 3) |
| `payments` | `events` (each verified event as JSON until delivered) and `seen` tables; the client's provider key and webhook secret; refunds in the kit's journal | `PaymentsEvents` SQLite; Worker secrets (`STRIPE_*`, `FAKE_WEBHOOK_SECRET`); kit | events in `core_connection_event`, keys sealed in `core_connection_secret`, the journal in `core_connection_action` (step 4) |
| `text` | `seen`, `refs`, `stops` and `help` tables (hashes of numbers that said stop or help), events waiting for delivery naming a member's number, `code:`/`sent:`/`refuse:` keys, a sequence | `TextEvents` SQLite and key-value | the same as rows: events in `core_connection_event`, stops and refs in `core_connection_state` (step 5) |
| `email-send` | a send history (recipients and subject, later scrubbed), the journal of messages waiting for approval, idempotency slots | kit | the journal in `core_connection_action`, slots and history in `core_connection_state` (step 6; the fake provider's outbox already does this) |
| `email` (inbound) | the owner, the hook and a nonce; `email:` keys per message handed on; bodies in the host's bucket (`email-bodies/`) | its Durable Object; R2 | SES receiving into the fleet's bucket, then the host's ingest (step 6) |
| `google` | `accessToken`, `refreshToken`, `grantedScopes`, `grantedResources`, `selfEmail`, `credentialsId`, `watch`, `cursor`, `syncAt`, Gmail's binding label, Chat's actions and conversations, the pending journal, observers | kit and its own keys | calendar only: tokens sealed, watch and cursor in `core_connection_state` (step 8); the rest deleted (decision 29) |
| `microsoft` | the identity, requested scopes, the callback, a hook driver per resource, tokens through the kit | kit | as Google (step 8) |
| `slack`, `slack-post` | tokens, team and enterprise ids, granted scopes, tracked conversations, the callback | kit | deleted (decision 29, step 9) |
| `zoominfo` | tokens and their expiry, the PKCE verifier, the enrichment journal | kit | deleted (step 9) |
| `mcp`, `websearch` | nothing of their own beyond the kit's observers | kit | deleted (step 9) |
| `accounting` (fake), `booking-system` (fake) | the fake books' or site's `state`, `accounting-ref:` keys | their fakes' objects | deleted with their gatekeepers (step 9) |

Our interface is `apps/runner/src/connections/gatekeeper.ts`: plain data in and out, a store, sealed
secrets, a journal and an event store handed in by the process, and ids where the vendored one
passed stubs.

## Decided by the owner

From [ADR 1310](../adr/1310-one-target-aws.md) (2026-12-14), the numbers being its decisions:

1. **One target** (1, 2): each pull request swaps a Cloudflare piece for its Node one and deletes
   the old.
2. **Connections run in a separate small process** (17), the only one that decrypts and holds
   provider credentials. Gatekeepers become modules in it, not Workers. Web and worker reach it
   with a local call.
3. **The box** (11): each fleet's web, worker and connections processes on one EC2 box, Postgres
   on it, a schema per client.
4. **Residency** (10): what we store stays in Sydney; outside providers may be elsewhere.
5. **Mail is SES in Sydney** (22, stage 71). Sending from a person's own Gmail or Microsoft 365
   mailbox is connection work after this stage.
6. **Pack and extension code run in the Lambda sandbox** (18), whose one path back is to the host
   process that invoked it.
7. **The gatekeepers no product uses are deleted in this stage, not ported** (29): Slack, Slack
   posting, ZoomInfo, web search, the MCP gatekeeper, accounting, the booking system, and
   Google's and Microsoft's services other than calendar. One comes back when a product needs it.
   This was question 2 of this spec.

## The design in one page

```
 web / worker ── operation ─► IntegrationRuntime (core's port, unchanged)
                                  │ a local call (a Unix socket on the fleet's shared volume)
                                  ▼
                        the connections process
                          │ one lock per connection
                          ├─ connection, resources, credentials (encrypted), journal, events:
                          │  tables in the client's schema
                          ├─ gatekeepers: modules behind our own interface (payments, text, …)
                          ├─ wake-ups: stage 68's schedules
                          └─ the only process that holds provider credentials
 provider ── POST /gatekeeper/* ─► CloudFront ─► web (passes the request through unchanged) ─┘
 extension code (Lambda, no network) ─► the host process ─► codemode:<gatekeeper> ─► as above
```

## The model

### Our own gatekeeper interface

A small TypeScript interface, written by us, covering what core's port needs and no more:
describe the vendor, connect or provision an account, list and bind resources, start a session and
call a method, submit, simulate, apply and reject an outbound action, receive an inbound request,
run a sync step. Arguments and results are plain data. Where the vendored interface passes a stub,
ours passes an id the process looks up.

### The connections process

- **One per fleet,** a container on the box beside web and worker, started from the same host
  image with its own entry. It listens on a Unix socket in a volume shared only by the fleet's
  three containers; it opens no network port.
- **The call** from web and worker is plain JSON over HTTP on that socket, carrying the client,
  the caller and the request. `IntegrationRuntime`'s implementation in web and worker is this
  client; core's port does not change.
- **State** is rows in the client's schema: the connection, its bound resources, the action
  journal, inbound events and sync cursors. The existing mirror table stays what the UI reads.
- **Credentials** (OAuth tokens, a client's provider keys, webhook signing secrets) are encrypted
  before they are stored and decrypted only in this process. The key is a fleet secret (an SSM
  SecureString under `/<name>/secret/`, stage 70) that `cos` hands to the connections container
  alone when it writes the processes' units; web and worker never receive it. No operation,
  extension or assistant tool can read a credential.
- **One connection at a time:** a Postgres advisory lock per connection, taken for each call,
  gives what one Durable Object per connection gives today.
- **Alarms** (staged-connect expiry, sync passes, catch-up) are one-off wake-ups in stage 68's
  schedules, delivered to this process.
- **Outbound actions** go through core's `submitOutbound` and the approval queue exactly as
  ADR 0111 says. The journal is a table.
- **Calls out to providers** leave from the box's own address, as every call out does.

### Inbound

Provider calls arrive at CloudFront on the same `/gatekeeper/*` paths. The web process passes each
one to the connections process unchanged (body bytes and headers), so the signature is checked
where the secret is. The connections process verifies it, stores the event and its id in one
transaction, and a job on stage 68's queue delivers it to the operation that applies it. Delivery
is at least once and the seen-id table makes it apply once, as `PaymentsEvents` and `TextEvents`
do.

### The gatekeepers that move

| Gatekeeper | In the connections process | Note |
| --- | --- | --- |
| Inbound webhooks | The verify-and-store path above | ADR 0113 |
| Payments | The provider code of `gatekeeper-payments` | ADR 0429's verified events and refunds through approval hold |
| Text messages | `TextProvider` and the stop and help rules | Telnyx (decision 36) |
| Outbound mail | `email-send` on stage 71's SES transport | The host's sign-in mail included |
| Inbound mail | SES receiving into the fleet's bucket in Sydney, then the host's existing ingest | Step 1 checks SES receives mail in Sydney |
| Calendar | New, small Google and Microsoft calendar gatekeepers for our interface, reusing the vendored API clients where they do not depend on the kit | The vendored gatekeepers are not ported |

Provider code moves into files with no Worker imports. Each move deletes the gatekeeper's Worker
shell and configuration.

### The gatekeepers that are deleted

`slack`, `slack-post`, `zoominfo`, `websearch`, `mcp`, `accounting`, `booking-system`, and the
vendored `google` and `microsoft` gatekeepers past their calendars (Gmail, Drive, Docs, Chat and
BigQuery; Outlook mail, OneDrive and SharePoint) have no product on the fleet that uses them. The
owner decided they are deleted in this stage, not ported (decision 29). They go in step 9, with
their packages, their Worker configurations, the vendored interface and kit, and their
UPSTREAMS.md entries. A later product that needs one ports it onto our interface from git history.
Any pack, block, operation or doc page that names one of them is changed in the same step so
nothing points at a deleted gatekeeper.

### What extension code sees

Nothing changes in the contract. `codemode:<gatekeeper>` and `ctx.gatekeeper("<name>")` reach the
host process through the sandbox's one path back (stage 69), and the host process calls the
connections process as the caller. A gatekeeper that is not offered is left out by
`availableVendors`, and an extension that declares its module fails install with a clear message.

### What providers hold

A payments, text, mail or calendar provider stores what passes through it, where it chooses. The
host names each provider a client has connected in the residency statement (stage 70) and on
Settings, Connections, and prefers a provider's Australian region where it has one.

## Out of scope

- Sending from a person's own Gmail or Microsoft 365 mailbox, and Gmail or Outlook mail sync:
  connection work after this stage.
- Porting any gatekeeper listed as deleted.
- Video (Stream), which is not a gatekeeper.
- A client's own gatekeeper.

## Acceptance criteria

1. The audit of step 1 is recorded: per gatekeeper, what it stores and where.
2. Core's integration tests pass against the connections process with the fake provider.
3. A test payment is taken, the provider's webhook is verified and applied once when delivered
   twice, and a refund goes through approval.
4. A text message is sent through the approval rules; a "stop" reply stops further texts to that
   number.
5. Mail is sent through SES, including sign-in mail; a received message reaches the host's
   ingest with its body in the client's part of the bucket.
6. A staff calendar is connected by OAuth and its events sync; a reconnect after expiry works.
7. Stored credentials are unreadable without the connections process's key; the web and worker
   containers cannot read that key; no operation returns a credential.
8. An extension tool in the sandbox calls a moved gatekeeper through its host module and is
   refused one that is not offered.
9. Two calls on one connection never interleave, with web and worker calling at once.
10. Nothing a moved gatekeeper stores leaves Sydney: checked by listing every store it writes.
11. No gatekeeper has a Worker configuration, `IntegrationHost` and the vendored interface and kit
    are gone, and no source file outside tests imports `cloudflare:workers` for a connection.
12. The packages of the gatekeepers no product uses are gone, UPSTREAMS.md no longer lists them,
    and nothing in the repository names one as available.

## Dependencies

Stage 68 (the Node host, the queue, schedules), stage 69 (the sandbox's path back), stage 70 (the
box, the connections container and its key, the bucket), stage 71 (SES).

## Migrations and numbers

No numbers are picked here. The first build step claims a block for its ADR and Postgres
migrations in [`docs/parallel-work.md`](../parallel-work.md).

## Suggested build order

1. **Audit and spike.** Read every gatekeeper's storage and record it; draft our interface; run
   payments' provider code on Node against the fake provider; check SES receiving in Sydney and
   two-way texts on an Australian number with Telnyx, and what its Australian numbers need
   (the business's identity check, which takes days, so it starts early).
2. **The connections process:** our interface, its tables, encrypted credentials, the lock per
   connection, wake-ups, the local call, `IntegrationRuntime` over it, the fake provider. Criteria
   2, 7, 9.
3. **Inbound webhooks:** the pass-through, verify, store and deliver; the `webhook` Worker
   deleted.
4. **Payments;** its Worker deleted. Criterion 3.
5. **Text messages** through Telnyx; its Worker deleted. Criterion 4.
6. **Outbound mail, then inbound mail;** the `email-send` and `email` Workers deleted. Criterion 5.
7. **Host modules from the sandbox,** and the catalogue of what is offered. Criterion 8.
8. **Calendar:** Google, then Microsoft. Criterion 6.
9. **The rest deleted:** `IntegrationHost`; the gatekeepers no product uses (decision 29: Slack,
   Slack posting, ZoomInfo, web search, MCP, accounting, the booking system, and Google's and
   Microsoft's services other than calendar), with their packages and UPSTREAMS.md entries; the
   vendored interface and kit; `allow_irrevocable_stub_storage`; the region check, docs and the
   ADR. Criteria 1, 10, 11, 12.

Steps 4, 5 and 6 can run side by side after step 3.

## Decided by this spec, open to override

- **Core's port does not change.** Web and worker get a client of the connections process.
- **Our own interface, plain data only.**
- **A Unix socket on a shared volume** for the local call; the connections process opens no
  network port.
- **Inbound requests pass through the web process unchanged,** so CloudFront has one origin on the
  box.
- **Credentials are encrypted and stored in the client's schema,** with a key only the connections
  container reads.
- **A lock per connection** stands in for an object per connection.
- **Calendar gets new small gatekeepers** in place of ports of the vendored ones.
- **The same public paths** for provider callbacks.
- **Telnyx for text messages** (ADR 1310 decision 36, the owner, 2026-12-14): calls come later, and
  Telnyx does texts and calls under one account, so the text gatekeeper can grow to calls. AWS's
  own SMS service has no real calls (that is Amazon Connect). Telnyx stores what passes through
  it where it chooses, as any outside provider does.
- **Google calendar first, then Microsoft** (decision 36).

## Status

Spec agreed (2026-12-14). Each build step changes its own
line here (CONTRIBUTING.md, Working in parallel).

- **Step 1** — built — commit cc0adc08d — The audit (branch `aws/73-connections`) above and our interface (`apps/runner/src/connections/gatekeeper.ts`). Deviation: the spike's live checks (payments' provider code against Stripe's test mode, SES receiving in Sydney, two-way texts with Telnyx) need accounts this branch has none of; payments' provider code runs on Node against its fake in step 4, the rest wait for their steps.

- **Step 2** — built — commit cc0adc08d; commit b5d2d0a4b — The connections process (branch `aws/73-connections`) (`apps/runner/src/connections/`): `core_connection_state`, `_secret`, `_action` and `_event` (migration 1790, in the 1790s the coordinator gave this branch, beside block CU's claim), credentials sealed with AES-GCM under `CONNECTIONS_KEY` and bound to the client, connection and name, an advisory lock per connection, wake-ups as `connection-wake` jobs, the local call over a Unix socket, `integrationRuntime` over it when `CONNECTIONS` is bound, and the fake provider as a module; `COS_ROLE=connections` on the Node host (`all` runs it in process; development without a key gets one per start). Deviations: (1) the deploy side (the container unit, the socket volume and the key in SSM) is stage 70 step 5's, not built; (2) the old `IntegrationHost` path stays for the Workers host and the tests still on Workers until step 9; (3) the fake provider's mailboxes are in the process's memory (a fake, development and tests only) and its Slack resource is gone (decision 29); (4) the lock is re-entrant within one call, so an operation a call invokes on the same connection runs, as a Durable Object's own calls did; (5) the host's own mail (`con_host_mail`) stays on the old host until step 6. Tests moved to Node: integrations, run-as, callbacks-one-address and the others that reach only the fake provider (test/on-workers.ts lists what waits for steps 4 to 9, with its step).

- **Step 3** — built — commit cc0adc08d; commit b5d2d0a4b — Inbound webhooks (branch `aws/73-connections`): `/gatekeeper/webhook/in/<id>` passes through web unchanged, the module verifies with the endpoint's sealed secret, stores the event with its id and its `connection-event` job in one transaction, and the job delivers it to the event log (applied once by its id); the `cos-gatekeeper-webhook` Worker, its Durable Object and its Workers tests are deleted, its schemes, shaping and types kept in `packages/gatekeeper-webhook` and tested in Node. Deviations: an endpoint now belongs to its connection in the client's schema (it was global to a deployment) and receives only while bound; `subscribe()` is kept for agents but does nothing, as a bound endpoint already delivers.

- **Step 4** — built — commit 8c9100b2e — Payments (branch `aws/73-payments`): `apps/runner/src/connections/modules/payments.ts` runs `packages/gatekeeper-payments`' provider code (Stripe and the fake, its routes and guards, now with no Worker imports) in the connections process; a verified event is stored once under its id with its `connection-event` job, which records and applies it to its order (deliver.ts); refunds, subscription changes, readers and a customer's new email are journalled in `core_connection_action` and applied once (a claim before the provider call; a claim found later is an unknown outcome, tagged for core as before); the `cos-gatekeeper-payments` Worker, its `PaymentsEvents` and `FakePaymentsLedger` Durable Objects, its config and its Workers tests are deleted; the gatekeeper's own tests are ported to `apps/runner/test/payments-module-*.test.ts` over an in-memory context, its Stripe, tax and echo tests stay in the package on Node, and the 14 runner files that waited for this step run on Node. Deviations: (1) a business's Stripe keys and connected account are set on its connection through the configurator (`setStripeKeys`), sealed and never read back; no screen calls it yet (`connection.configure` does), and on a host of one business the process's `STRIPE_*` stand in, on a host of many none do and the fake is off; (2) the fake's signing secret is `PAYMENTS_FAKE_WEBHOOK_SECRET` (the text fake's `FAKE_WEBHOOK_SECRET` shares the Node env); (3) the fake's books are the bound fake resource's own rows (`core_connection_state`, one call at a time over a snapshot), so each business's fake is its own, not one per deployment; (4) `subscribe()` binds nothing and no observation is recorded for a delivered event, as in step 3; (5) a webhook for a provider no connection has bound is `404`, and a delivery of several events stores each as `<id>#<n>`; (6) a rejected action asked to apply again answers "no longer pending" (refused), not "unknown pending action"; (7) two ticketing tests that send routine mail through `email-send` are skipped until step 6, the file being off the Workers pool; (8) fixes found on the way: `stateStore` read a stored bare string back through JSON (step 2), and the text-module plugin loaded a `types.txt` link as its empty `.d.ts`, so a gatekeeper's served types were empty on Node (step 3's webhook too).

- **Step 5** — built — commit be07ea0a6 — Text messages (branch `aws/73-text-mail`): `apps/runner/src/connections/modules/text.ts` runs `packages/gatekeeper-text`'s provider code (the interface, the fake provider, the webhook's route, the words' rules, now with no Worker imports) in the connections process; only the host's `routine-mail` and `phone-check` queues may use the session; what `TextEvents` held (the salt, delivery ids seen, each text's host key, stops and HELP's once a day as salted hashes, the day's codes, idempotency keys) is under the sender resource's keys in `core_connection_state`; a verified receipt or reply is stored once under its id with its `connection-event` job, which applies it to its row and number; sends are journalled in `core_connection_action`; the `cos-gatekeeper-text` Worker, its `TextEvents` and `FakeTextLedger` Durable Objects, its config and its Workers tests are deleted, its tests ported to `apps/runner/test/text-module.test.ts` and `routine-texts` on Node. Deviations: (1) Telnyx is parked by the owner: built and tested against the fake provider only, no real provider module; (2) the deploy side (`TEXT_*` on the box, the provider's webhook) is stage 70's; (3) the fake's phones are in the process's memory (development and tests only) and its secret is `TEXT_FAKE_WEBHOOK_SECRET`; (4) the salt is one per connection, not per deployment, and idempotency keys are kept by age; (5) `subscribe()` and the `text-events` queue are gone: a STOP is kept whether or not a hook was ever bound (ADR 0672 amended).

- **Step 6** — built — commit be07ea0a6 — Outbound and inbound mail (branch `aws/73-text-mail`): `modules/email-send.ts` runs `packages/gatekeeper-email-send`'s rules in the connections process and sends through SES v2 in Sydney (stage 71's `sesTransport`), signed with the box's role; the sent history and idempotency slots are under the sender's keys, the journal is `core_connection_action`; on a host of many clients the sender domains are the client's environment's (`COS_SENDER_DOMAINS`) and the host's built-in mail (`con_host_mail`) is bound in the process and refuses any caller but the host. Inbound: `modules/email.ts` takes SES receiving's SNS posts at `/gatekeeper/email/in/ses` (the signature, the certificate only from `sns.<region>.amazonaws.com`, the topic), confirms the subscription, stores one event per bound mailbox; its `connection-event` job reads the raw message from the deployment's bucket (`inbound-mail/`), parses it (postal-mime), hands it to `sync.ingest` as the connection's owner, keeps the body in the client's part of the bucket (`email-bodies/`) and deletes the raw message. The `cos-gatekeeper-email-send` and `cos-gatekeeper-email` Workers, their Durable Objects, configs and Workers tests are deleted; the email-send tests are ported to `apps/runner/test/email-send-module-*.test.ts`, the two-client host-mail test to `host-mail-clients.test.ts` on Node, and inbound has `email-inbound.test.ts`; the ticketing tests skipped until this step run, and the demo test runs again. Deviations: (1) no test calls SES: a fake SES (`test/fake-ses.ts`) answers through `SES_FETCHER` and also answers the instance metadata as the box's role, so the suite carries no AWS keys; (2) a client's environment carries no AWS keys, so the account context gained `processVars` (the process's own settings) for the transport; (3) the deploy side (the SES identities, the receipt rule, the SNS topic and its subscription, `EMAIL_RECEIVE_DOMAIN`, `EMAIL_SNS_TOPIC_ARN`, the role's permissions) is stage 70's; (4) received mail goes to the host's ingest, not to an extension's hook (`subscribe` does nothing), and receiving is offered on a host of one business only, since one local part would be every client's; the catalogue's email entry now says SES receiving; (5) the vendored `gatekeeper-email` keeps only its types and configurator, with our `mailbox.ts`, `parse.ts` and README (UPSTREAM.md); (6) a settled send's journal row keeps no message, so scrubbing a failed agreement copy finds nothing left to drop, and a rejected send asked to apply answers "no longer pending"; (7) the two-client stored-bodies check stays on Workers (`email-bodies.test.ts`) and the paused and removed client checks of the old email-sending test wait for step 9; (8) the Slack notification test is skipped (decision 29: the fake lost Slack in step 2); (9) the demo test's skip was caused by its provider-events step waiting on `connection-event` jobs that no worker ran in the suite: `loadAll` now drains jobs while a step waits; (10) `INTEGRATION_HOST` stays pending until step 9, which deletes the old host.

- **Step 7** — built — commit 9da2f2464 — Host modules from the sandbox, and the catalogue

  Host modules from the sandbox, and the catalogue (branch `aws/73-modules`): an extension tool or Code Mode script in the sandbox reaches a gatekeeper through `codemode:<gatekeeper>`, the door and the run's host, which calls the connections process as the caller (the path stages 69 and 73 step 2 left in place). What is offered is the connections process's `availableVendors` (a module it has, the fake only where it is turned on, email-send only with sender domains, calendars only with their settings, receiving only on a host of one business), read once a run by the run's host: a gatekeeper not offered is refused before any connection is read (`call` answers `forbidden`, `connections` and `types` throw, with `gatekeeperNotOffered`'s words, core's catalogue), and a runtime extension declaring its module fails `extension.check` and `extension.install` with a `not_offered` issue at `permissions.modules.<i>`. Tested in `apps/runner/test/gatekeeper-modules.test.ts` on Node (the local sandbox, the connections process with the fake provider). Deviations: (1) a shipped pack is not refused at install, only at the call: what is offered to a business changes with its settings (a sender domain not yet verified), and forms, bookings and ticketing declare `email-send`; (2) `cos ext check` has no host, so it does not check what is offered; (3) the SDK's `GATEKEEPER_MODULES` and core's `CATALOGUE` still name the deleted gatekeepers (Slack, MCP, ZoomInfo, web search): on Node they are never offered, so they are refused as above, and step 9 removes them (criterion 12).

- **Step 8** — built — commit 6d214e659 — Calendar: Google, then Microsoft (branch `aws/73-calendar`): `apps/runner/src/connections/modules/calendar.ts` runs the two calendars in the connections process: sign-in by OAuth with PKCE (the verifier sealed while the link is open), tokens sealed in `core_connection_secret`, refreshed a minute before they lapse and once more on a 401, a refused refresh (`invalid_grant`) marks the connection expired so a person reconnects it; the agent's session lists calendars and events (a window of at most 366 days, 2500 events) and each read is an observation; sync reads the calendar into timelines as before. Small read-only provider code of our own in `packages/gatekeeper-google` and `packages/gatekeeper-microsoft` (`src/calendar.ts`, types and calendar pickers), tested in Node; fakes of both providers in `apps/runner/test/calendar-fakes.ts`, the module tested end to end in `connections-calendar.test.ts`. The vendored Workers, their configs, Durable Objects and Workers tests are deleted. Deviations: (1) the vendored packages are deleted whole, so Gmail, Drive, Docs, Sheets, Slides, Chat, BigQuery, Outlook mail and SharePoint go now (decision 29) rather than in step 9: every vendored API client depended on the kit; their Workers AI calls went with them and `CLOUDFLARE_AI_ALLOW` names only web search; (2) read only: no event is written and no invitation sent, so nothing is journalled (`apply` refuses); `sends.ts`' Google and Microsoft cases are left for step 9; (3) the Gmail and Outlook mail sync adapters and the cursor pages are gone (`sync-cursor-pages.test.ts` deleted), the catalogue's entries are "Google Calendar" and "Outlook calendar", syncing calendars only; (4) the settings are `GOOGLE_CALENDAR_CLIENT_ID`/`_SECRET` and `MICROSOFT_CALENDAR_CLIENT_ID`/`_SECRET`/`_TENANT` (apart from sign-in's), a calendar is offered only when they are set (a new optional `Gatekeeper.offered`), and they are not yet a client's own settings on a host of many (as payments' `STRIPE_*`); (5) on a host of many the callback on `COS_CALLBACK_HOSTNAME` still needs the client routing on Node (step 9); (6) `AccountContext` gains an optional `credentialsExpired()`; (7) our own small calendar pickers replace the vendored ones (Microsoft's included), so the configurator specs go from 18 to 10; (8) no push watch: the catch-up every 15 minutes reads changes; (9) no file in `test/on-workers.ts` waited for this step and `check-workers-runtime`'s kept list named none of these files.

- **Step 9** — built — commit 94d2904e2; commit 5552c050d; commit 8a20ed13e; commit 541d6f0b4 — The rest deleted, the unused gatekeepers with it; the region check, docs and the ADR

  The rest deleted (branch `aws/73-rest`): `IntegrationHost`, the fake account, provider and gatekeeper objects, the runner's Workers suite and `allow_irrevocable_stub_storage`; the vendored interface, `gatekeeper-kit`, `mcp-shared` and the logger; the Slack, Slack posting, MCP, ZoomInfo, web search and accounting gatekeepers with their packages, tests and UPSTREAMS.md entries; the ZoomInfo enrichment operation (`enrichment.enrichNow`) and its button; `sends.ts`' Gmail, Outlook, invitation and MCP cases. The SDK's `GATEKEEPER_MODULES`, core's `CATALOGUE` and `integration.catalogue`'s description name only what ships (Google Calendar, Outlook calendar, email in and out, webhooks, payments, texts, the fake). The region check is `apps/runner/test/connections-region.test.ts` (every table, bucket prefix and outside import the process and its modules use, each in the client's schema or bucket). ADR 1314 records the stage as built and amends ADRs 0007, 0050, 0110, 0114, 0172, 0880 and 0920; the site and SITE.md no longer offer Slack. Deviations: (1) the booking-system gatekeeper is deleted but its contract, file source and conformance suite stay as `packages/booking-system` (`@composable-os/booking-system`): the gym reads its exported files through it (`outside.*`); (2) core's accounting sync (operations, outbox, tables) stays, dormant: no books can be chosen, and removing it needs a migration, the owner's call; its core tests add the fake books' catalogue entry while they run; (3) Slack notifications (a person's Slack choice, channel routes, their settings screens) stay, dormant, with nothing to post through: a follow-up for the owner (remove, or hide until a Slack port); (4) the runner's products and two-client suites stay on the Workers pool with no connections process, for stage 97 step 4 (`check-workers-runtime`'s kept list says so); (5) a provider's callback at `COS_CALLBACK_HOSTNAME` on a host of many still has no client routing on Node: `gatekeeperCallback` answers 404; (6) no package has a released Worker, so the release's manifest tests run on a fixture Worker package (`scripts/release/test/testdata/fixture-root`) and `build-release` reads wrangler's version from the runner, until stage 97 step 4 deletes that tooling; (7) the consent tests of Gmail, Outlook, invitations and MCP sends and the Slack notification tests went with their gatekeepers.
