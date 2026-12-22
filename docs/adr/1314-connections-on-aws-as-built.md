# ADR 1314: Connections on AWS, as built

Status: accepted, 2026-12-15 (stage [73](../stages/73-connections-on-aws.md), step 9). Records what
stage 73 built under [ADR 1310](1310-one-target-aws.md) (decisions 17 and 29) and what its build
decided that the spec left open. Amends, by dated notes, ADRs
[0007](0007-integrations-are-gatekeepers.md), [0050](0050-integration-host-and-connections.md),
[0110](0110-integration-host-per-connection.md), [0114](0114-own-gatekeepers-pickers-and-host-modules.md),
[0172](0172-notification-delivery.md), [0880](0880-the-accounting-contract.md) and
[0920](0920-the-booking-system-contract.md). Its migration is 1790 (step 2).

## Context

Until stage 73 every gatekeeper was a Worker on Cloudflare OS's gatekeeper interface and
`gatekeeper-kit`, and cos-runner ran one `IntegrationHost` Durable Object per connection, holding
the account, a facet per bound resource with its own storage, the hooks and the sync state. ADR
1310 made AWS the one target: there is no Durable Object, no service binding and no Worker to
deploy a gatekeeper as. Decision 17 put connections in a separate small process that alone holds
the key to their credentials; decision 29 deleted the gatekeepers no product uses instead of
porting them.

## Decision

1. **One connections process per fleet.** `COS_ROLE=connections` (`all` runs it in process in
   development) holds `CONNECTIONS_KEY`; web and worker do not. They bind `CONNECTIONS`, a local
   call over the Unix socket `COS_CONNECTIONS_SOCKET`, and `integrationRuntime` answers core's
   `IntegrationRuntime` port through it. A host with no connections process answers that it has
   none: nothing is offered, and every call fails with that reason.
2. **A connection is rows in the client's schema.** Its plain state by part and key
   (`core_connection_state`), its credentials sealed with AES-GCM and bound to the client,
   connection and name (`core_connection_secret`), its action journal (`core_connection_action`)
   and its verified inbound events (`core_connection_event`). Each call takes the connection's
   Postgres advisory lock, so two calls on one connection never interleave from web and worker at
   once. Wake-ups (a staged connect's expiry, a sync pass) are `connection-wake` jobs.
3. **Our own gatekeeper interface.** `apps/runner/src/connections/gatekeeper.ts` covers what core's
   port needs and no more: describe, connect or provision, list and bind resources, open a session
   and call a method, apply and reject an action, answer an inbound request, keep hooks. Arguments
   and results are plain data; where the vendored interface passed an RPC stub, ours passes an id.
   A gatekeeper module keeps nothing of its own and imports nothing from `cloudflare:workers`.
4. **The gatekeepers that ship** are modules of the process: the fake provider (development and
   tests), inbound webhooks, payments (Stripe and its fake), text messages, email sending through
   Amazon SES in Sydney, inbound mail through SES receiving in Sydney (a host of one business only),
   and read-only Google and Outlook calendars of our own. Each is offered only where its settings
   are present (`availableVendors`, read by the sandbox's host modules too).
5. **Inbound requests pass through.** `/gatekeeper/<vendor>/*` goes from web to the process
   unchanged; a verified event is stored with its id in one transaction with the
   `connection-event` job that delivers it, at least once and applied once.
6. **Deleted, not ported** (decision 29, step 9): `IntegrationHost`, its fake account and provider
   objects and the fake gatekeeper Worker; the vendored interface, `gatekeeper-kit`, `mcp-shared`
   and the logger; the Slack, Slack posting, MCP, ZoomInfo and web search gatekeepers; the
   accounting gatekeeper and its fake books; the booking-system gatekeeper and its fake; and,
   earlier (step 8), Google's and Microsoft's services past their calendars. With them went
   `allow_irrevocable_stub_storage`, the ZoomInfo enrichment operation (`enrichment.enrichNow`)
   and its button on a person's and an organisation's page, the Gmail, Outlook,
   calendar-invitation and MCP cases of the consent check's `peopleSendOf`, and every Worker the
   release built: no package has a released Worker. A later product that needs a deleted gatekeeper ports it onto this interface
   from git history.
7. **What stays, dormant.** Core's accounting sync (its settings, mapping, outbox and tables, ADRs
   0881 and 0882): no gatekeeper implements `accounting`, so no books can be chosen; removing it
   would need a migration and is the owner's call. Slack notifications (a person's Slack choice,
   channel routes, ADR 0172): no Slack connection can be made, so nothing is posted. The
   booking-system contract stays as a library, `packages/booking-system`, which core's `outside.*`
   operations read a gym's exported files through (ADR 0920's file source).
8. **Nothing a gatekeeper stores leaves Sydney.** Everything the process writes is a `core_*` table
   in the client's schema or the client's part of the deployment's bucket (`inbound-mail/` until a
   message is ingested, `email-bodies/`), both kept in Sydney. `apps/runner/test/connections-region.test.ts`
   lists every store the process and its modules write and fails on a new one until it is listed.
   What a provider keeps is named in the residency statement (stage 70).

## Consequences

- A gatekeeper is reviewed code in the repository and ships in the host image; there is nothing to
  deploy per gatekeeper, only settings and the provider's redirect or webhook address.
- The release's Worker tooling has nothing to build. Its tests run on a fixture Worker package
  (`scripts/release/test/testdata/fixture-root`) until stage 97 step 4 deletes the tooling.
- The runner's products and two-client suites still run on the Workers test pool, with no
  connections process; they move to Node in stage 97 step 4.
- On a host of many clients, a provider's callback at `COS_CALLBACK_HOSTNAME` needs routing to the
  client on Node, which is not built: the runner's `gatekeeperCallback` answers 404.
- The UPSTREAMS.md erasure proposal (V4) has no vendored store left to reach: disconnecting a
  connection deletes its state, secrets and journal (`forgetConnection`).

## Amended 2026-12-22 (issue #924, ADR 1600)

The consequence that a provider's callback at `COS_CALLBACK_HOSTNAME` has no routing to its client
is taken up by [ADR 1600](1600-a-callback-names-its-client-in-a-signed-state.md) (proposed): the
callback's signed state names the client, and `gatekeeperCallback` hands it to that client's
gatekeeper. On a host of many clients the calendar modules read the provider's app from the
connections process's own settings.
