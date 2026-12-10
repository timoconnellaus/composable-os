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
  it as it does `DB`; a fleet does not have it (amended 2026-12-02, below).
- **Filling: the spec's in-object copy** (its rule: over two seconds for a typical business, the
  copy is taken inside the object; the demo gym measured 2.8 to 5.2 s with the export, below).
  `ClientDb.snapshot()` runs ADR 0614's export inside live's own object, in one pass under
  `blockConcurrencyWhile`, reading in-process with no call crossing to the object per page. Live's
  other calls **wait** for it (they are not refused), and only for the read: the parts are kept in
  the object (at most `SNAPSHOT_MAX_BYTES`, 48 MiB of SQL, forgotten a minute untouched) and taken
  one by one (`snapshotPart`) by cos-client-db, which imports them into the emptied copy
  (`fillCopyFromSnapshot`) after live is free again. The schema the import must arrive at is
  live's, read in the same pass. A database whose export is larger than a snapshot holds is
  copied the first way instead: ADR 0614's export under live's hold, each part imported as it
  comes (`fillCopy`), live refusing writes from the first part to the last. On D1, which the host
  cannot hold or snapshot, that export is taken `"unheld"` (a new hold value of `ExportOptions`)
  and a fill whose import fails its checks is taken again, three times at most. `CopyFilled.method`
  says which way a copy was filled.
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
ClientDb. "Before" is ADR 0614's export under live's hold (writes refused); "after" is the
in-object snapshot (writes wait):

| Database | Size | Before: live held | After: live waits | Whole fill, after |
| --- | --- | --- | --- | --- |
| A small business (the dev seed: 2,000 people, 600 organisations) | 4.1 MB | 71 to 117 ms | 27 ms | 0.2 s |
| The demo gym (packages/demo-data's, eight weeks of history, loaded through the host's operations) | 37.8 MB | 2.8 s (5.2 s with the other suites running) | 1.1 s | 2.9 s |
| The dev seed to 50 MB | 51.8 MB | 5.8 s (9.7 s loaded) | 1.4 s | 6.1 s |

(`packages/db/test/client-draft-measure.test.ts`, `MEASURE_COPY=1` for 50 MB;
`apps/runner/test/demo-gym.test.ts` with `COS_TEST_DB=client-db`. On D1, unheld, the same gym
copies in 8.1 s.) Before, the hold was the export's (the export alone of a 41 MB database took
4.6 s through the object's calls), so importing after it would not have helped; read in-process
the same export takes about a quarter of the time. After, the demo gym and a 50 MB database are
under the spec's two seconds, and a write meanwhile waits rather than failing. Not measured:
Cloudflare's own numbers; the proof Worker can add them as it did for ADR 0614.

## Considered and rejected

- **Exporting every part through the object's calls before importing any.** It shortens the hold
  by the import's share only; the reading through calls is most of it (4.6 s of 5.8 s at 50 MB).
- **A snapshot of any size.** A snapshot is held in the object's memory; past 48 MiB of SQL the
  export under a hold is the safer way, and the object never risks its own memory.
- **The copy's fill in the app.** Only cos-client-db holds the namespace (ADR 0614's "the host
  binds the query path only"), and the hold is an operator's method.
- **A preview cookie on the staff hostname.** The address alone chooses the draft scope, so no
  cookie, stale tab or link on the live hostname can reach the copy, nor the copy live.
- **Refusing sends where they are made** (in each pack's tools). Everything leaves through the
  gatekeepers and the integration host; refusing there covers what is not written yet.
- **The sample viewers through `user.invite` and `person.create`.** An invitation sends mail, and
  in a draft scope it would only be refused.

## Consequences

- Every draft costs a second database for as long as it lives. Each fill makes live's calls wait
  for about 0.03 s a megabyte (locally): a second for the demo gym. A database whose export is over
  48 MiB of SQL is copied under the hold, refusing writes for about 0.1 s a megabyte.
- A store added to the host later reaches a draft scope only once it is given a draft's part in
  `buildDraftEnvironment`: until then it is left out, and code reaching it there fails.
- A file deleted in a draft that only live has is not hidden: live's shows through. Drafts make
  files rarely; a deleted-files list waits until one needs it.
- On a single-client deployment there is no client scope (ADR 0617), so module-level values are one
  for live and the draft in an isolate; those that key on a stamp read again when they differ (the
  extension schema), and the rest are kept per database only on a host of many clients.
- **The draft on the copy** (built with step 1's draft): `ctx.buildPreview` is the copy as the app
  hands it to the operations (fill, discard, restore, run an operation in the draft scope, sign a
  ticket). `build.change` applies each change to the copy, keeping the copy's id of each recorded
  id (`core_build_draft.copy_ids`, migration 1737); Undo restores the bookmark (or fills a new copy)
  and replays the rest; `build.refresh` fills a new copy and replays the draft and its sample rows
  (`core_build_draft.samples`); Publish fills a fresh copy and replays the draft on it before it
  touches live, and stops if a change no longer applies; Publish and Discard throw the copy away.
  `build.preview` fills the copy if it has none and answers a ticket's address for a viewer;
  `build.sample` makes made-up rows on the copy only, with a core object's own create operation or
  `record.create`; `build.wouldHaveSent` lists what the draft's preview was refused. After a new
  copy, records changes made have new ids there: the draft's id map follows them, and Publish maps
  the recorded ids to live's as before.
- **The Build page** shows the preview in a frame beside the chat (on a phone, Chat and Preview as
  two tabs), as Owner, Staff or Customer, at desktop or phone width, with Refresh, the would-have-
  sent list, and what the draft made outlined in the frame (ids sent by `postMessage` from Build to
  `PreviewBridge`, which takes messages only from the window that framed it, at its origin).

## Amended 2026-12-02: no `DRAFT_DB` on a fleet

A fleet is no longer given `DRAFT_DB`: its uploads leave the binding out and `cos-draft` is never
made on one (`SINGLE_CLIENT_BINDINGS` in `packages/release/src/fleet.ts`), since nothing there
reads it (a client's copy is a second `ClientDb`, `COS_PREVIEW_COPY`). The first upgrade of the
staging fleet to the release that added it (v0.1.0-beta.25) failed because the fleet's upgrade
made no resource a later release declared; an upgrade, single-client or fleet, now makes each
such resource as an install does (`provisionDeployment`, `packages/release/src/provision.ts`).

## Amended 2026-12-10 (stage 67, ADR 1101): Postgres, not D1

The preview copy is a second schema (`d_<client id>`, or the single client's own draft schema),
copied from the client's inside Postgres in one unit that holds the client's lock
(`@composable-os/db/postgres-draft`), and dropped to throw it away; there is no `DRAFT_DB`, no
`fillCopy` and no bookmark.
