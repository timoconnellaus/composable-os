# ADR 1312: Live updates on Postgres, as built

Status: accepted, 2026-12-15 (stage [74](../stages/74-live-screens.md), step 4). Records what
stage 74 built under [ADR 1310](1310-one-target-aws.md) (decisions 16, 37 and 38) and what its
build decided that the spec left open. Amends, by dated notes, ADRs
[1030](1030-live-updates-screens-and-the-live-session.md) (decision 1, the room) and
[1031](1031-live-updates-as-built.md) (decisions 1 and 3, how a commit reaches the room and where
a socket's topics are kept). No migration.

## Context

ADR 1030 decided what live updates are: the host says "changed" and nothing else, a read grants
a subscription by a ticket, topics are declared fields with an id for their value, and an app
that loses its socket reads again and polls. ADR 1031 recorded how stage 83 built them on
Cloudflare: one `LiveRoom` Durable Object per client holding the sockets, topics in the room's
SQLite, a tool run's topics returned with its answer and relayed, and any other commit in
cos-runner sent to the room on the routine queue.

ADR 1310 made AWS the only target. There is no Durable Object, and the host is Node processes
(ADR 1311): a web process, a worker and a connections process, each holding one listening
connection to Postgres. Stage 74 moved live updates onto that. The browser's side (tickets, topic
numbers, the two socket paths, the frames) did not change.

## Decision

1. **A write announces itself in its own transaction.** The pipeline works out the write's topics
   from its record changes (before and after values both) and any it relays, and puts one
   `NOTIFY cos_live, '<scope> <topic>'` per distinct topic into the write's own batch
   (`packages/core/src/live/notice.ts`). The statement comes from the client's event sink
   (`EventSink.announce`, given by `jobsEventSink`), so the web, the worker and the host side of a
   sandboxed tool's calls each announce their own writes. Postgres sends a notice only if the
   batch commits and drops a repeat within one transaction, so a refused write, a read, a
   simulation, a test-mode call and a rolled-back batch send nothing.
2. **The scope names the client, the topic names the change, and nothing else is sent.** The scope
   is the client's job scope (`jobScopeOf`: its id, `single`, or `<client>~draft` for a draft).
   A topic's value is an id. A notice never carries a field's content.
3. **The relays are gone.** A tool run no longer returns its topics (`RunToolLive.changed` is
   deleted) and nothing goes on a queue for a live change: every process commits through the same
   pipeline. `ctx.live.relay` stays for a topic that is not a record change (a screen's showing)
   and is announced the same way.
4. **The web process holds the sockets** (`apps/app/src/server/live/sockets.ts`, bound as
   `LIVE_SOCKETS`) at the same paths, `/api/v1/live` and the desk origin's `/live`. An upgrade goes
   through the host's ordinary entries with its socket on offer (`src/node/upgrade.ts`), so the
   client, the path and the origin are decided as for any request. A socket's topics are numbered
   in the process's memory per socket, in the order its tickets name them. The binding is kept
   apart per client (`keepLiveSocketsApart`: the client's own scope or its draft's only).
5. **A notice reaches only the sockets of its scope that hold its topic,** coalesced over 250 ms
   per scope. A caller's standing is read once per caller per flush, as the room did; a lapsed
   ticket closes the socket with 4401, a revoked device or deactivated account with 4403, and a
   restart with 1012.
6. **One listening connection per process.** Notices are heard on the process's one connection
   (`@composable-os/db/notices`), shared with the worker's jobs and the assistant's turn events.
   When it is cut, every socket is closed and its app reads again; a restart (a deploy) does the
   same.
7. **A staff screen is live through its read.** The reads behind Front desk, the Class list, the
   appointments day view and the roster declare `live: true` and watch what they showed; the
   staff query layer (`apps/app/src/lib/live.ts`) hands a read's ticket to the tab's hub, reads
   again at most once a second per query (up to 250 ms of random delay), once when a hidden tab is
   shown again, and every 30 seconds while the socket is down, with no error shown for the live
   channel alone. No `ScreenSpec.live` field and no change to the blocks.

## How a read is made live

For a pack (the write-extension skill says the same): declare the live field on the object the
screen lists (`live: ["<field>"]`, a relation to one record or a user field), mark the read tool
`live: true`, and have it call `ctx.live.watch(object, field, value)` for each value its answer
covers. Nothing else: the host answers with a ticket, the screen's query layer watches it, and
every write announces its own topics.

## Consequences

- A live change is heard within the notice's delivery and the 250 ms coalescing, wherever the
  write ran. The worker's and a sandboxed tool's writes no longer wait for a queue's batch.
- The cost of a write's `NOTIFY` was measured locally at about 0.65 ms on a booking write's median
  (`packages/core/test/live-notices.test.ts`, stage 74's Status).
- A record added under a value the read did not watch shows at the next read, not live (the
  roster watches only the duties present in its week).
- `wrangler.jsonc` keeps `LiveRoom` in its migration history with a `deleted_classes` tag (v6),
  since Cloudflare needs a class's deletion recorded.

## Considered

- **A channel per client or per topic:** `LISTEN` on many channels per process, and a client
  added or removed would change what each process listens to. Refused: one channel, the scope in
  the payload.
- **Announcing after commit from `onCommitted`, as on Cloudflare:** a crash between commit and
  announce loses the notice, and the worker and the sandbox would each need their own hook.
  Refused: the `NOTIFY` is a statement in the write's own transaction.
- **Sending what changed:** a screen could patch itself without reading again, but a notice would
  carry record content to sockets that may not read it. Refused (ADR 1030 decision 1).
