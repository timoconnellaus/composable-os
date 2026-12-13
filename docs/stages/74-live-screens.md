# Stage 74: Live screens

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/architecture.md`](../architecture.md) (Packs
and blocks), [`CONTEXT.md`](../../CONTEXT.md) (Screen, Block, Pack role), ADRs
[1310](../adr/1310-one-target-aws.md),
[1030](../adr/1030-live-updates-screens-and-the-live-session.md),
[1031](../adr/1031-live-updates-as-built.md), [0171](../adr/0171-automation-events-outbox.md)
and [0660](../adr/0660-pack-screens-in-the-admin.md); stages [47](47-pack-screens.md),
[68](68-host-on-node.md), [72](72-assistant-on-aws.md) and
[83](83-live-session-tv-and-app.md); code: `packages/core/src/live/` (`topics.ts`, `read.ts`,
`ticket.ts`, `standing.ts`), `packages/core/src/pipeline.ts` (the commit's topics),
`apps/app/src/server/live/` (`index.ts`, `room.ts`), `apps/runner/src/live.ts`,
`packages/client/src/live.ts`, `apps/app/src/lib/query.ts`, `apps/app/src/routes/screen.tsx`,
`packs/bookings/index.ts` (`screens`).

Status: **spec proposed (revised 2026-12-14 for one target, ADR 1310; first proposed 2026-11-26)**.
Not built until the owner agrees it.

> Revised 2026-12-14 ([ADR 1310](../adr/1310-one-target-aws.md)): AWS is the only target. Since
> this spec was first written, stage 83 step 1 built live updates on Cloudflare (ADR 1031): topics
> declared on objects, tickets from reads, a `LiveRoom` Durable Object per client, the client hub.
> This stage now moves that onto Postgres as decision 16 says: a `NOTIFY` in the write's own
> transaction naming only the kind of record, one `LISTEN` connection per process, sockets in the
> web process. `LiveRoom` and the queue path from the runner are deleted, with no Cloudflare path
> kept. It then makes the staff's Front desk and Class list live through the reads stage 83 built,
> in place of the `ScreenSpec.live` this spec first proposed. The owner then put this stage
> straight after stage 68, before stage 69 (ADR 1310 decision 27), so live screens are the first
> part to come back after the switch to Node.

## Goal

A screen several people watch shows a change within a couple of seconds of someone else making it,
with no refresh: the front desk sees a booking the moment a member makes it on their phone; the
gym's TV follows what staff put on it, as it does today. It runs on the Node host and Postgres
alone, adds no sync product, and carries no record data on the live channel.

## What exists today (from the code)

- **Live updates are built on Cloudflare** (stage 83 step 1, ADRs 1030 and 1031):
  - **A topic** is a record kind's declared live field and a value,
    `programs.session.person=per_1` (`packages/core/src/live/topics.ts`), or a screen's showing,
    `screen.device=<id>`. An object declares its live fields (`live: [field]`).
  - **A read grants topics.** A read that declares `live: true` names what it read with
    `ctx.live.watch`; the HTTP surface answers with a signed ticket (10 minutes, a key derived per
    client from its staff auth secret) naming those topics.
  - **The pipeline computes a commit's topics** from its record changes, before and after
    (`commitTopics` in `pipeline.ts`), plus topics an operation relays (`ctx.live.relay`, which
    the screen operations use). None in test mode.
  - **`LiveRoom`** (`apps/app/src/server/live/room.ts`), one Durable Object per client in cos-app,
    holds hibernatable sockets at `GET /api/v1/live` and the desk origin's `GET /live`. A socket's
    first message is a ticket; its topics are kept in the room's SQLite, numbered per socket. The
    room reads a caller's standing (device not revoked, account active, session not signed out)
    before every message it sends. A message names topic numbers, never record data.
  - **Announcing:** cos-app's commits call the room after the answer (`liveCommitHook`). A commit in
    cos-runner reaches it two ways: a tool run returns its topics with its answer and the caller
    relays them; any other commit (an automation step, a Code Mode script) sends a `live` message
    on `cos-routine-delivery` (`apps/runner/src/live.ts`), heard up to 5 seconds later.
  - **The client hub** (`createLive` and `createUseLiveQuery` in `packages/client/src/live.ts`):
    one socket per host, open only while something is watched, a ping every 30 seconds, reconnect
    with backoff, every watched query read again on reconnect.
  - **What uses it:** the TV's page (`apps/app/src/routes/screen.tsx`, the desk's `/live`), on its
    screen's showing. No pack object declares a live field yet; stage 83's next steps (a client's
    session, the semi-private class) are the first, for the phone apps through the hub.
- **The staff app is not live.** It reads through TanStack Query: `useOp` in
  `apps/app/src/lib/query.ts`, a stale time of 15 seconds and no refetch on window focus. A write
  refreshes only the browser that made it (`invalidateOps`). A few places poll: the desk signing
  session every 2 seconds, an agent's status, approvals every 60 seconds.
- **Pack screens** are declared in a pack's manifest (`ScreenSpec`, stage 47, ADR 0660). Bookings
  declares Front desk and Class list (`packs/bookings/index.ts`, `screens`).

## Decided by the owner

1. **Live updates say "changed", never what;** a subscription is granted by a read; a dropped
   socket reconnects and reads again (ADR 1030, 2026-12-01).
2. **One target** (ADR 1310 decisions 1, 2): `LiveRoom` is replaced and deleted; no Cloudflare
   path is kept.
3. **Live screens on Postgres** (ADR 1310 decision 16): a write sends a Postgres `NOTIFY` in its
   own transaction; the notice names only the kind of record that changed (`bookings.booking`);
   each screen showing that kind reads again through the ordinary operations. Each process holds
   one `LISTEN` connection.
4. **The box** (ADR 1310 decision 11): each fleet has a web, a worker and a connections process
   on one box, Postgres on it.
5. **This stage is built straight after stage 68** (ADR 1310 decision 27, 2026-12-14), before the
   sandbox (69) and the deploy (70). The gap from the switch to Node until stages 72 and 73 land
   (no assistant, builder chat or connections on Node) is accepted; live screens are not part of
   it, because the gym's TV and the coach's live session use them.

## The design in one page

```
 someone books ─► an operation (web or worker) ─► in its transaction:
                                                  NOTIFY cos_live, '<client> bookings.booking'
                                                  COMMIT  (Postgres delivers only now)
                                                        │
             each web process: its one LISTEN connection (stage 68's notices)
                                                        │
 front desk, TV, phone ◄── "changed" (topic numbers) ───┘   to sockets of that client holding
      └─► reads again through the ordinary operations         a topic of that kind
```

## The model

### Announcing

- **In the transaction.** When a write's record changes are known and before it commits, the
  pipeline issues one `NOTIFY` per distinct kind among its topics, on one channel per fleet
  database, with the client and the kind as its payload. Postgres sends it only if the transaction
  commits, and drops a repeat of the same payload in one transaction. A refused write, a read, a
  simulation and test mode send nothing.
- **The kind** is a topic's object: `bookings.booking` for `bookings.booking.occurrence=…`,
  `screen` for a screen's showing. No id and no value goes into the notice.
- **Wherever the write runs.** Web, worker and the host side of a sandboxed tool's calls all commit
  through the pipeline, so each sends its own notice. The tool run's topic relay and the
  `live` message on the routine queue are deleted (ADR 1031 decision 1 is superseded).
  `ctx.live.relay` stays for topics that are not a record change (a screen's showing) and becomes a
  `NOTIFY` in the same transaction.
- **It never fails the write** beyond the transaction failing for its own reasons; a `NOTIFY` is a
  statement in the write's transaction, so its cost is measured in step 1.

### Listening and sockets

- **Each process holds one `LISTEN` connection** (stage 68's notices), shared with the assistant's
  turn events (stage 72). It is a direct connection to the box's Postgres, not through a pooler.
- **The web process holds the sockets** at the same paths, `/api/v1/live` and the desk origin's
  `/live`, with the same frames, so the hub, the TV page and the phone apps do not change. A
  socket's tickets and topics are kept in the process's memory, numbered per socket as the room
  numbers them.
- **On a notice** for a client and a kind, the process sends "changed" to each socket of that
  client holding a topic of that kind, naming those topic numbers, after reading the caller's
  standing as the room does (once per caller per notice).
- **A web process restart** (a deploy) closes every socket; the hub reconnects and reads again, as
  it does after a release of `LiveRoom` today.
- **The worker and connections processes** listen only for what they need (stage 68); they hold no
  sockets.

### Staff screens

- **Front desk and Class list become live** through stage 83's reads: Bookings declares a live
  field on its booking (the class occurrence it is for), and the reads behind the two screens
  declare `live: true` and watch the occurrences they show; the staff app's query layer uses the hub
  (`createUseLiveQuery`) for a read that answers with a ticket. No `ScreenSpec.live` field and no
  change to the blocks.
- **In the browser,** the hub's rules hold, plus: at most one refetch a second per query, with a
  short random delay; hidden tabs refetch once when shown again; while the socket cannot connect,
  a live screen polls every 30 seconds and shows no error for the live channel alone.

## Out of scope

- Topics carrying a record's id or value in the notice (question 1).
- Live updates for the public (a timetable's spots left).
- Replacing the assistant's socket or the polls listed above.
- Offline use on a phone (ADR 1310, set aside).

## Acceptance criteria

1. A notice carries only the client and the kind: a test reads every notice and every socket frame
   sent during a write and finds no id or field value.
2. A refused write, a read, a simulated call and a test-mode call send nothing; a rolled-back
   transaction sends nothing.
3. A write in the worker (an automation step) and one made by a sandboxed tool reach a socket in
   the web process within 2 seconds.
4. With two clients on one fleet, a write for one sends nothing to the other's sockets.
5. A socket's first message must be a valid ticket; a revoked device or a deactivated account gets
   nothing more, as with `LiveRoom`.
6. The TV's page follows a change to what it shows as it does on Cloudflare, with no change to
   its code.
7. With two staff browsers on Front desk, a booking made in one, or by a member on their phone,
   appears in the other within 2 seconds, with no reload.
8. With the socket blocked, Front desk still loads and refreshes by polling; after a dropped
   connection it reconnects and reads once.
9. Fifty notices in a second cause at most one refetch per query in that second.
10. The added cost of a write's `NOTIFY` is measured and recorded.
11. No source file outside tests names `LiveRoom`, `LIVE_ROOM` or the routine queue's `live`
    message.
12. `docs/architecture.md` and the pack-writing skill say how a read is made live.

## Dependencies

Stage 83 step 1 (built). Stage 68 (the Node host, its pipeline on Postgres, the notices
connection), and this stage is the next one built after it (decision 5). Not stage 69: a
sandboxed tool's writes (criterion 3) are tested on stage 68's local sandbox (its step 10), since
the host side of a tool's calls commits through the same pipeline whichever sandbox runs the code.
Stage 70 puts this stage's web process on the box with the rest.

## Migrations and numbers

No database migration. The first build step claims an ADR number in
[`docs/parallel-work.md`](../parallel-work.md); ADRs 1030 and 1031 get dated notes.

## Suggested build order

1. **Announcing in the transaction:** the pipeline's `NOTIFY`, the kind, the relay as a `NOTIFY`;
   the runner's queue path and the tool run's relay deleted; the cost measured. Criteria 1, 2, 10.
2. **The sockets in the web process:** `/api/v1/live` and `/live`, tickets, standing, delivery
   from the `LISTEN` connection; `LiveRoom` deleted. Criteria 3 to 6, 11.
3. **Staff screens:** Front desk and Class list live through `live: true` reads, the staff app's
   query layer on the hub, one e2e test with two browsers. Criteria 7 to 9.
4. **Docs, the skill and the ADR.** Criterion 12.

## Decided by this spec, open to override

- **The browser contract does not change:** tickets, topic numbers and the two socket paths are
  stage 83's, so no app changes.
- **A notice goes to every socket holding a topic of its kind,** since it names no value.
- **Topics in tickets keep their field and value,** so a narrower notice later is a server change
  only.
- **Staff screens use stage 83's reads,** not a field on `ScreenSpec`.
- **WebSockets, one per tab,** as the hub has them.
- **The numbers:** one refetch a second per query, 30-second polling when disconnected.

## Questions for the owner

1. **The kind alone makes notices coarser than what stage 83 built.** Its topics carry a value, so
   a member's phone would hear only about its own session (`programs.session.person=<id>`, stage
   83's next steps); with the kind alone, every open phone watching a session reads again when any
   session changes. Recommended: build it as
   decided; a gym's open phones and screens are few, and hidden tabs and closed apps do not read.
   If the box's load shows it, the notice can carry the topic (an id, never content) as a server
   change, since tickets still name it.
2. **Which staff screens after Front desk and Class list?** Recommended: the appointments day view
   and the roster next, and the till and the door's check-in list when their stages are built.
   Every live screen costs reads on every desk that has it open, so the list should stay short
   and be the owner's.

## Status

Spec proposed (revised 2026-12-14). No build step is built yet. Each build step changes its own
line here (CONTRIBUTING.md, Working in parallel).

- **Step 1** — not built — needs: stage 68 step 5, stage 68 step 8 — Announcing in the transaction: the `NOTIFY`, the kind; the runner's queue path deleted

- **Step 2** — not built — needs: step 1, stage 68 step 10 — The sockets in the web process; `LiveRoom` deleted

- **Step 3** — not built — needs: step 2 — Staff screens: Front desk and Class list live

- **Step 4** — not built — needs: step 3 — Docs, the skill and the ADR
