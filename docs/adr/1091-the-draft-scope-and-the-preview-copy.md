# ADR 1091: The draft scope and the preview copy, as built

Status: accepted, 2026-12-02 (stage 87 step 2, built on `feat/stage-87-preview-copy`). Builds
[ADR 1090](1090-the-builder.md)'s decisions 23, 24 and 32 and the spec's Part C
([stage 87](../stages/87-the-builder.md)); records what the build decided that they left open, and
the measurement the spec asks for. Builds on ADRs [0611](0611-one-host-a-database-per-client.md),
[0614](0614-clientdb-finished.md) (export, import, holds, bookmarks),
[0615](0615-every-entry-decides-the-client.md) (every entry decides the client; the wrappers),
[0616](0616-secrets-and-addresses-per-client.md) (addresses, cookies) and
[0619](0619-hostnames-and-cos-front.md) (hostnames).

## Context

ADR 1090 decided that a business's builder shows its real app on a copy of its own data: a second
database, filled from live with ADR 0614's export and import, reached on the business's own
preview hostname with a ticket, where every store is the draft's own and nothing sends. It left to
this step how each of those is done, and asked for one number: how long the copy holds live
writes, for the demo gym and a database of 50 MB.

## Decision

### The copy

- **On a host of many clients, a second `ClientDb` object named `draft:<client>`.** No client id
  holds `:`, so the name is never a client's. Only cos-client-db holds the namespace, so the copy's
  fill, discard and restore are new methods of its `ClientDbQueries` (`fillCopy`, `discardCopy`,
  `restoreCopy`), beside the query path. Every call on the copy carries the host's proof of the
  copy (`PROOF.clientDbCopy`), which the directory makes when it builds the client's environment; a
  live proof never opens the copy, nor the copy's proof live. The client's environment holds its
  copy as `COS_PREVIEW_COPY` (`previewCopyOf(env)`): the host's own, like `COS_CLIENT_ID`.
- **On a single-client deployment, `DRAFT_DB`**, a second D1 database in both Workers' config
  (`cos-draft`, never migrated: an import goes only into an empty database). A release provisions
  it as it does `DB`; a fleet has it too and never reads it.
- **Filling** (`fillCopy`, `packages/db/src/client-draft.ts`): the copy emptied, then live exported
  and each part imported as it comes, so no more than one part (about 4 MiB of SQL) is held in
  memory. The schema the import must arrive at is live's own (`schemaRows(live)`, read once the
  export is in): a migration between the two refuses the import. On a host of many clients, under
  live's hold (`clientDbHold`), for the whole fill: live takes no write from the first part to the
  last. On D1, which the host cannot hold, the export is taken `"unheld"` (a new hold value of
  `ExportOptions`, honest about what `"caller-paused"` is not) and a fill whose import fails its
  checks is taken again, three times at most.
- **Bookmarks.** After a fill the copy's bookmark is taken (`ClientDb.bookmark()`); Undo restores
  it. Local workerd answers a bookmark of zeros and refuses restore, and D1's point-in-time
  recovery is its REST API's, not the binding's: there `bookmark` is null and `restore` answers
  false, and the caller fills a new copy, as the spec says.
- **The viewers.** `makePreviewViewers` makes the copy's sample staff member (a member account) and
  sample customer (a Person with a verified customer account), named as samples at addresses under
  `.invalid`, and records them in the copy's `core_meta` (`preview_viewers`). They are written as a
  first sign-in writes its rows, not through a person's operation: an invitation would send mail,
  and nothing sends from a draft. They exist only in the copy.

### The draft scope

A draft scope is the client's environment with the copy as `DB` and every other store the draft's
own part (`buildDraftEnvironment`), made once per client environment (`PreviewCopy.environment()`)
and frozen. `isDraftScope(env)` answers for it; `clientOf` answers the client; its stamp is the
client's with `/draft` after it, so a cache keyed by the stamp is never live's.

| Store | In a draft scope |
| --- | --- |
| Files (`BLOBS`) | written under `draft/` of the client's part; read from there, then from live's; a delete deletes only the draft's own; a listing merges the two, the draft's winning, live's `draft/` never shown |
| Key-value (`OAUTH_KV`) | the same, a listing the draft's own keys and then live's, each by its own cursor |
| Search (`VECTORIZE`) | its own namespace, `<client>~draft` (`draft` on a single client); a query answered from it and from live's, the draft's match winning for an id |
| Queues (`AUTOMATION_EVENTS`) | each message `{ cosDraft: 1, body }`, inside the client's own stamp; the consumer (`consumeLiveAndDraft`) runs it in the draft scope |
| Workflows | instance ids `draft-<id>` and params `{ cosDraft: 1, params }`; the run (`workflowRun`) runs in the draft scope |
| Live rooms, the code gate | objects named under `draft/` |
| Worker Loader | ids under `draft:`, so no warm isolate is live's |
| The runner | `callAsDraft(client, …)` on a host of many clients, `callDraft(…)` on one: the runner runs the method in the client's draft scope |
| The Assistant, agent jobs, the builder, the video host, routine delivery | left out |
| Every gatekeeper and the integration host | refusing: every call is recorded and throws `WouldHaveSentError` |
| Any other kept-apart binding | left out until it is given a draft's part here |

**Nothing sends from a draft.** Every `GATEKEEPER_*` binding and the integration host namespace
(which holds each connection's account, so no stored stub is ever reached) are replaced by stubs
that refuse every call. A refusal is recorded in the copy (`core_build_would_send`, migration 1735,
which on live stays empty) with plain words ("would have sent: send to sam@example.com
("Welcome")"), and comes back as the operation error `would_have_sent`. A step of an automation
that fails on one fails with that code: it is not tried again (`PERMANENT_AUTOMATION_ERRORS`) and
never counts towards the extension's quarantine (`CALLER_ERRORS`), since it is the draft's and not
the extension's. Scheduled work never visits a copy: it is not a client in the registry.

### The preview hostname and its ticket

- **A fourth surface, `preview`** (registry migration 1736, which makes `registry_hostnames` again
  with the wider check). `cos client add` gives every client `<id>-preview.<domain>` and attaches
  it as the staff hostname is; `cos client preview <id>` (and the fleet workflow's
  `client-preview`) gives one to a client added before. `-preview` joins the reserved endings of a
  client id. The client's environment has its address as `COS_PREVIEW_ORIGIN`; a single-client
  deployment sets it (locally `http://preview.localhost`, matched by hostname as the desk's is).
- **cos-app serves it** (`APP_SURFACES`): the entry chooses the draft scope by the address alone
  (`decideRequest`), never by a cookie on the live hostname. `apps/front` is unchanged: a preview
  hostname is on the fleet's domain, where cos-front serves nothing.
- **The ticket** (`packages/core/src/build/preview.ts`): `<payload>.<signature>` like a live ticket
  (ADR 1030): the client, the viewer (`owner`, `staff`, `customer`), whom it signs in as and an
  expiry 15 minutes away, HMAC under a key derived from the client's staff auth secret by HKDF with
  its own purpose (`cos-preview-ticket:v1`). `GET /__preview/enter?ticket=…&to=/path` turns it into
  the hostname's own cookie (`__Host-cos-preview` on a host of many clients; `HttpOnly; Secure;
  SameSite=None; Partitioned`, since the frame is in Build's page). Every other request needs it.
- **The viewer is the only identity a draft scope has.** `authorize` and the HTTP surface's staff
  session answer `previewPrincipal` there and nothing else: no live session, support grant or
  sign-in page. Owner and Staff are staff accounts in the copy; Customer sees "Nothing your
  customers see yet" until the host serves customer pages (stage 84).
- **Framed by Build only:** every answer on the preview hostname says `frame-ancestors` the client's
  staff address, and a change is accepted only from the preview's own origin.

### How long the copy holds live writes

Measured on 2026-12-02 in local workerd (Apple silicon, the test suites' runtime), ClientDb to
ClientDb under the live database's hold, the fill as cos-client-db runs it:

| Database | Size | Parts | Live held | Whole fill |
| --- | --- | --- | --- | --- |
| A small business (the dev seed: 2,000 people, 600 organisations) | 4.1 MB | 1 | 117 ms | 349 ms |
| The demo gym (packages/demo-data's, eight weeks of history, loaded through the host's operations) | 37.9 MB | 9 | 5.2 s | 5.6 s |
| The dev seed to 50 MB | 51.9 MB | 12 | 9.7 s | 10.3 s |

(`packages/db/test/client-draft-measure.test.ts`, `MEASURE_COPY=1` for 50 MB;
`apps/runner/test/demo-gym.test.ts` with `COS_TEST_DB=client-db`: on D1, unheld, the same gym
copies in 8.1 s.) The hold grows with the size, about 0.14 to 0.19 s a megabyte, and it is the
export's: the export alone of a 41 MB database takes 4.6 s, so importing after the hold ends would
not shorten it much.

**The demo gym is over the spec's line.** The spec decided that if the hold is more than two
seconds for a typical business, the copy is taken inside the object instead (one read of every
table in a single synchronous pass, then written to the copy in parts). The demo gym, with eight
weeks of a gym's history, holds live writes for 5.2 s; a small business without that history, for
0.1 s. As built here the copy is ADR 0614's export and import; whether the in-object copy is built
before the builder ships (step 2's second part) is put to the owner with this measurement. Not
measured: Cloudflare's own numbers, where each part crosses from cos-client-db to two objects; the
proof Worker can add them as it did for ADR 0614.

## Considered and rejected

- **Exporting every part before importing any, to shorten the hold.** The hold would cover only the
  reading, but a 50 MB database's export is about 60 MB of SQL, held in one isolate of 128 MB.
- **The copy's fill in the app.** Only cos-client-db holds the namespace (ADR 0614's "the host
  binds the query path only"), and the hold is an operator's method.
- **A preview cookie on the staff hostname.** The address alone chooses the draft scope, so no
  cookie, stale tab or link on the live hostname can reach the copy, nor the copy live.
- **Refusing sends where they are made** (in each pack's tools). Everything leaves through the
  gatekeepers and the integration host; refusing there covers what is not written yet.
- **The sample viewers through `user.invite` and `person.create`.** An invitation sends mail, and
  in a draft scope it would only be refused.

## Consequences

- Every draft costs a second database for as long as it lives. Each fill holds live still for
  about 0.14 to 0.19 s a megabyte (locally): five seconds for the demo gym, ten for 50 MB, each
  time Build fills or refreshes its copy, until the in-object copy is built.
- A store added to the host later reaches a draft scope only once it is given a draft's part in
  `buildDraftEnvironment`: until then it is left out, and code reaching it there fails.
- A file deleted in a draft that only live has is not hidden: live's shows through. Drafts make
  files rarely; a deleted-files list waits until one needs it.
- On a single-client deployment there is no client scope (ADR 0617), so module-level values are one
  for live and the draft in an isolate; those that key on a stamp read again when they differ (the
  extension schema), and the rest are kept per database only on a host of many clients.
- Step 2's part with the draft (applying each change to the copy as it is made, Undo restoring the
  bookmark and replaying the rest, Refresh, Publish replaying on a fresh copy first, the Build
  page's preview frame with its viewers and widths, and the phone's two tabs) is built on step 1's
  draft once it is merged.
