# ADR 1600: A provider's callback names its client in a signed state

Status: proposed, 2026-12-22 (issue #924, branch `cloud/issue-924-provider-callbacks`). Built on
the branch; waits for its security review and the owner's yes, and for the owner's answer to the
one choice under "For the owner". Amends, by dated notes,
[ADR 0616](0616-secrets-and-addresses-per-client.md) ("Gatekeeper callbacks on one address") and
[ADR 1314](1314-connections-on-aws-as-built.md) (its consequence that the callback answers 404).

## Context

A host that serves many clients has one callback address, `COS_CALLBACK_HOSTNAME`, because a
provider's app (Google's, Microsoft's) is registered once with one redirect address (ADR 0616).
A request there has no client: the hostname is the host's own.

Before stage 73 that was enough. A gatekeeper was one Worker for the deployment, its state was in
objects named by unguessable ids, and it found the connection from the callback's state on its
own. Since stage 73 a gatekeeper is a module of the connections process and a connection is rows
in its client's schema (ADR 1314), so nothing can be looked up until a client is known. The
runner's `gatekeeperCallback` therefore answered 404 by design, and no client of a fleet could
connect a calendar.

Two more things stood in the way on a host of many clients, found while building this:

- The calendar module read the provider's app (`GOOGLE_CALENDAR_*`, `MICROSOFT_CALENDAR_*`) and the
  callback hostname from the client's environment, which holds neither: `COS_CALLBACK_HOSTNAME` is
  the host's own name, and the provider's app is in no client's environment. So calendars were
  never offered to a fleet's client, and a redirect address would have been the client's own
  hostname, which no provider's app has registered.
- Nothing in a client's environment could sign anything for a callback.

## Decision

1. **The state names the client.** On a host of many clients, the `state` a connect flow sends to
   a provider is

   `c1.<client id>.<mac>.<the gatekeeper's own state>`

   The gatekeeper's own state is what it sent before (for a calendar, the connection's id and the
   flow's single-use token). `<mac>` is HMAC-SHA-256, as 43 base64url characters, over
   `cos/callback-state/v1`, the vendor, the client id and the gatekeeper's own state, one per
   line. A client id has no dot and no line break and the vendor has neither, so the form reads
   one way only. On a host of one business the state is the gatekeeper's own, unchanged.

2. **The key is the client's own.** A new derived secret, `CALLBACK_STATE_SECRET` (purpose
   `callback-state`, version 1), joins `DERIVED_SECRETS` (ADR 0616): HKDF from the host's root key
   for that client, environment and secret generation, stored nowhere, in that client's
   environment only. One key, one purpose: it signs nothing else. So code that holds one client's
   environment can name that client and no other, and a removed client id that comes back gets a
   new key.

   A single key for the whole host was the alternative. It would let the door check a state
   before any client's environment is asked for, but one leak would name every client, and the
   connections process would sign for all of them with it. Asking for a named client's
   environment costs nothing new: any request to a client's hostname already does it.

3. **The host makes the name, not the gatekeeper.** `beginConnect` is handed `flow.state(inner)`
   (`ConnectionHost`), which names the client the environment was built for (`clientOf`, the
   builder's own record, never a value a caller passed). A gatekeeper cannot name another client
   and cannot forget to sign.

4. **One door, four checks** (`apps/runner/src/connections/callback-door.ts`, behind the runner's
   `gatekeeperCallback`, which still takes only the host's own app as its caller):
   1. a GET with exactly one `state`, which reads as the form above;
   2. the named client's environment, which only a served client has;
   3. the MAC, checked with that client's secret for this vendor and this inner state, in constant
      time (WebCrypto's `verify`);
   4. the request, with the gatekeeper's own state put back in place of the named one, goes to
      that client's gatekeeper in that client's scope (`gatekeeperFetch`, as a request at the
      client's own hostname would).

   The gatekeeper then checks its flow exactly as on a host of one business: the token's hash in
   the client's own schema, single use, 10 minutes, then PKCE at the provider.

5. **Every refusal is the same plain 404,** whichever check refused. A caller learns nothing about
   which clients exist, which are paused or moving, or how close a forged state came. A person
   whose client is paused in the minutes between consent and return sees the 404 and starts again.

6. **The name routes and authorises nothing.** The state passes through the provider and the
   person's browser, so it is not secret. A valid name gets a request to one client's gatekeeper
   door, which that client's own hostname already offers to anyone at `/gatekeeper/<vendor>/…`.
   Whether anything happens is still decided by the flow's single-use token, and the ticket it
   yields is still redeemed only by the person who started the flow, with the nonce only their
   window holds (ADR 0616). The name carries no expiry of its own for that reason: a replayed
   state reaches its own client's gatekeeper and is told the link has expired.

   What the MAC adds: nobody outside can make the host open a client's schema, take a
   connection's lock there or probe a client's connection ids by sending a guessed name, and a
   state made in one client can never be pointed at another.

7. **The provider's app is the operator's, held by the connections process alone.** On a host of
   many clients the calendar module reads the provider's app and the callback hostname from the
   process's own settings (`processVars`), never from a client's environment, and the redirect
   address is `https://<callback hostname>/gatekeeper/<vendor>/callback` for every client. This is
   ADR 0616's "What stays the operator's" (each gatekeeper's own OAuth app is the operator's,
   shared) carried over to the modules. Each account's tokens stay sealed under the connections
   key, bound to its client and connection. A host of one business reads its own settings, as
   before.

8. **Only OAuth returns use the callback address.** A provider's push to an address the client
   chose (inbound webhooks, payments, texts) keeps arriving at the client's own hostname
   (`<its address>/gatekeeper/<vendor>/…`), where the hostname decides the client and the module
   verifies the signature. No calendar push is built (stage 73 step 8: a catch-up reads changes).
   When one is, it either registers the client's own address, or carries a named value made by
   `flow.state`'s function in the channel's token; it does not get a second way to choose a
   client.

## Consequences

- A fleet's client can connect a Google or Outlook calendar once the deployment gives the
  connections process the provider's app and the provider's app lists the one redirect address
  per vendor. **Not built here:** the deploy side. `GOOGLE_CALENDAR_CLIENT_ID` and `_SECRET`,
  `MICROSOFT_CALENDAR_CLIENT_ID`, `_SECRET` and `_TENANT` belong with the secrets only the
  connections process is given (`CONNECTIONS_ONLY` in `packages/release/src/aws/box.ts`), set by
  the operator. Until they are set a calendar is simply not offered, as today.
- Changing the secret (a new root key, or a bump of the purpose's version) ends the connect flows
  open at that moment, at most 10 minutes' worth: the person starts the connection again. Nothing
  stored is signed with it.
- A client that leaves takes the secret with its other derived secrets (`exportClientSecrets`).
  On its own single install nothing reads it.
- Rotation and import need nothing new: an imported client has no stored override for this name,
  so it is derived.
- The door is tested on Node with two clients' environments as the directory builds them
  (`apps/runner/test/callbacks-named-state.test.ts`) and the form on its own
  (`packages/db/test/callback-state.test.ts`). The two-client suite that keeps schemas apart still
  runs on the Workers pool with no connections process (ADR 1314), so a run through the real
  directory and two schemas waits for stage 97 step 4.

## For the owner

- **One provider app for the whole fleet (decision 7).** Every client's staff see the operator's
  app name on Google's or Microsoft's consent page, and the app's verification and quotas are the
  operator's. This follows ADR 0616. The other shape is each client's own provider app as given
  secrets, with its own redirect address on its own hostname, which needs no callback address at
  all but asks every client to register an app. Stage 73 step 8's note that the settings "are not
  yet a client's own settings on a host of many" can be read either way, so it is named here.
