# ADR 1313: The assistant's thread and the builder's chat on Node

Status: accepted, 2026-12-15 (stage [72](../stages/72-assistant-on-aws.md), step 3). Records what
step 3 built under [ADR 1310](1310-one-target-aws.md) and stage 72's spec, and what the build
decided that the spec left open. Amends, by dated notes, ADRs
[0340](0340-one-assistant-thread-per-user.md) (the thread's object) and
[1090](1090-the-builder.md) (the builder's object). Migration 1782.

## Context

Each person's thread lived in an `AssistantAgent` Durable Object on the Agents SDK, and each
business's builder chat in a `BuilderAgent`: one object kept one writer, held the sockets, ran the
turn, kept the messages in its SQLite and set its own idle alarm. Stage 72 step 2 made the message
store asynchronous with a Postgres store (`core_assistant_message`, migration 1780); step 4 moved
agents to job rows and the queue (migration 1781). Stage 74 gave the web process its sockets and
each process one listening connection. Step 3 moves the thread itself.

## Decision

1. **The thread is rows** in the client's schema: messages (`core_assistant_message`), turns
   (`core_assistant_turn`: status, error, model, prefix hash), small values by name
   (`core_assistant_meta`: the thread row's id, what was seen, memory's and compaction's state)
   and a running turn's events (`core_assistant_turn_event`). The builder's chat has its own
   (`core_build_message`, `core_build_turn`, `core_build_notice`). Migration 1782.
2. **One writer per thread by a Postgres advisory lock** named for the thread in the client's
   schema (`cos-thread:<schema>:<thread>`), taken on a connection of its own for the length of a
   turn or of a post outside one (`apps/app/src/server/assistant/lock.ts`). A message while
   another process holds it is refused with the same 409 as before. A process that dies drops
   its connection and with it the lock; its turn stays `running` and shows as interrupted.
   Whether a turn runs elsewhere is read from `pg_locks`, never by taking the lock, so asking
   never makes a starting turn find the thread busy.
3. **The turn runs in the web process that took the message.** Its events go to its own sockets
   at once and, every 50 ms (the spike's measure), to the events table with a
   `NOTIFY cos_assistant` in the same batch. The notice names the process, the scope, the person
   and the turn's last sequence number, never content; frames that carry no content (unread,
   appended, a job changed) go in the notice itself. Another web process's listening connection
   hears it and forwards the stored events to the sockets it holds for that person. A stop sent
   to another process is a notice too. Event rows go 10 seconds after the turn ends, and any
   earlier turn's when the next starts.
4. **A turn's rows are written before its last event.** The reply and the turn's status are
   stored, the idle wake-up set or the compaction taken, and the lock released before `turn-end`
   is sent, so a window that hears it reads the stored reply and can send the next message.
5. **The sockets are the web process's** (`AssistantHub`, bound as `ASSISTANT`), at the same path
   with the same frames, through stage 74's upgrade path. The binding is kept apart per client:
   every call names the client's own scope or its draft's (`keepScopedApart`).
6. **Compaction's idle alarm is a one-off wake-up** (`assistant-idle`, keyed by the person) on the
   client's queue, set and cancelled as the alarm was; the worker runs it. A routine's message is
   the `routine-delivery` job, now handled by the worker (`appJobKinds`).
7. **The builder's chat follows the thread** with less: one chat per business, the same lock, its
   running turn and waiting messages in the process that runs it. A message to another web
   process while a turn runs is refused; resuming a turn's stream works only on the process that
   runs it.
8. **Voice reports off** until step 6 (`VOICE_CALLS` in `voice.ts`): the operations get no voice
   runtime, so the app shows no call, and a call socket is refused.

## Consequences

- `AssistantAgent` and `BuilderAgent` are deleted, with agent-core's `SqliteMessageStore`; the
  Workers config records their deletion (`deleted_classes`, v8).
- A reply streams to every window of the person, on whichever web process each is held, about
  50 ms behind on another process.
- The builder's chat is per process for what runs; with one web process (the box today) nothing
  changes for its admins.

## Considered

- **The events through the notice alone:** a notice holds 8 KB and is lost to a process whose
  connection was cut; resume needs them stored anyway. Refused.
- **Holding the lock by a row and a lease:** a dead process's turn would hold the thread until
  the lease ran out. Refused: the advisory lock goes with the connection.
- **The builder's waiting queue in the database:** a second web process would take a message for
  the builder and run it later. Not needed while the box runs one web process; refused for now.

## Amendment 2026-12-15: voice back, erase and export (stage 72 steps 6 and 7)

- Decision 8 no longer holds: voice works on Node and `VOICE_CALLS` is removed. A call socket
  (`?call=talk` or `?call=dictation`) comes through the same upgrade path, which now carries binary
  frames, and the thread hands it to `VoiceCalls` (`packages/agent-voice/src/call.ts`), kept on the
  hub's entry for the person in that process. One device talks at a time within a process; a
  spoken message while a turn runs in another process gets the 409 like a typed one. See ADR 0349's
  amendment of the same date.
- Erase reaches every table this ADR added: the turn rows, the events and the compaction note
  through the thread's scrub, the builder's chat (`queueScrubBuildChat` in core) and the agents'
  job rows, a reviewing job's work included. A builder turn running in memory while the erase
  commits stores its reply afterwards; the next erase removes it.
- A client's export carries every one of these tables (the schema export takes every table but the
  migration ledger), tested in `apps/app/test/assistant-erase-export.test.ts`.
- `keepScopedApart` proxies an empty object rather than the hub: a client's environment is frozen,
  and a frozen proxy freezes its target, after which the proxy may not wrap the hub's methods.

