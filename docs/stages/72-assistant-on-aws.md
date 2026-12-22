# Stage 72: The assistant on AWS

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/architecture.md`](../architecture.md)
(MCP, AI), [`CONTEXT.md`](../../CONTEXT.md) (Assistant, Thread, Agent), ADRs
[1310](../adr/1310-one-target-aws.md), [1101](../adr/1101-postgres-the-only-database.md),
[0021](../adr/0021-mcp-surface.md), [0032](../adr/0032-mcp-sessions-and-approval-mechanics.md),
[0200](../adr/0200-in-app-assistant-build.md), [0320](../adr/0320-erase-reaches-every-store.md),
[0340](../adr/0340-one-assistant-thread-per-user.md),
[0341](../adr/0341-compaction-cost-model-and-cache-lifetime-learner.md),
[0344](../adr/0344-agents-as-child-durable-objects.md) and
[0349](../adr/0349-voice-on-agents-voice.md); stages [67](67-postgres.md),
[68](68-host-on-node.md), [71](71-models-vectors-mail-on-aws.md) and
[74](74-live-screens.md); code: `apps/app/src/server/assistant/` (`agent.ts`, `job.ts`,
`job-cron.ts`, `http.ts`, `compaction.ts`, `voice.ts`, `mcp-client.ts`),
`apps/app/src/server/mcp/handler.ts`, `apps/app/src/components/assistant/thread-provider.tsx`,
`packages/agent-core/src/store.ts`, `packages/agent-voice/src/mixin.ts`.

Status: **spec agreed (2026-12-14)**. The owner agreed it in that day's interview (ADR 1310 decision 40).

> Revised 2026-12-14 ([ADR 1310](../adr/1310-one-target-aws.md)): AWS is the only target. The
> thread host seam is gone: the Durable Objects `AssistantAgent` and `AgentJob` are replaced and
> deleted, not kept behind an interface. The thread is rows in the client's schema, turns run in the
> fleet's web process, agents in its worker process, on the one box of ADR 1310 decision 11.
> Residency (decision 10) answers the old questions: voice is allowed and its speech provider may be
> outside Australia; outside apps may connect over MCP.

## Goal

A member of staff has the same assistant on the Node host as on Cloudflare today: one thread, turns
that stream to every open window, agents that work beside the chat, compaction, voice, and the MCP
server for connected apps. The thread is kept in the client's Postgres schema, in Sydney. The
Durable Objects and the Agents SDK are gone from the host.

## What exists today (from the code)

- **The thread is a Durable Object.** `AssistantAgent` (`apps/app/src/server/assistant/agent.ts`,
  about 1,450 lines) extends the Agents SDK's `Agent` through `withAssistantVoice`. One object per
  user, named `user:<userId>` (ADR 0340). It runs one turn at a time and keeps the running turn
  in memory.
- **Its storage is the object's SQLite.** `thread_meta`, `thread_turns` and agent-core's
  `thread_messages` with the FTS5 table `thread_search` are created with `ctx.storage.sql`.
  Several writes are grouped with `ctx.storage.transactionSync`. Postgres gets only what
  operations write (`thread.open`, `thread.finishTurn`, the tool calls).
- **Readers are WebSockets.** The browser opens `/api/assistant/socket`
  (`thread-provider.tsx` uses a plain `WebSocket`, no SDK client); `http.ts` forwards the upgrade
  to the object, which accepts hibernatable sockets (`onConnect`, `onMessage`) and sends frames
  with `this.broadcast`. `/api/assistant/turn` and `/thread/stream` return the same events as
  server-sent events for evals.
- **One scheduled wake-up.** Compaction's idle alarm is `this.schedule(at, "onIdleAlarm")`,
  cancelled with `cancelSchedule` (`agent.ts`, the `ThreadCompaction` host).
- **An agent is a second Durable Object.** `AgentJob` (`job.ts`, about 650 lines) extends
  `DurableObject`, named `job:<jobId>` (ADR 0344). It keeps `job_messages` in its own SQLite and
  works in slices of 8 model steps, each started by `ctx.storage.setAlarm`. A reminder alarm
  stays while changes wait for review; then it deletes its storage. The 10-minute cron
  (`job-cron.ts`) starts queued jobs and nudges quiet ones.
- **Already free of Cloudflare:** `packages/agent-core`, `packages/agent-plugins` and
  `packages/agent-a2ui` import nothing from `cloudflare:workers` or `agents`. Turn assembly,
  compaction's planner, the thread types and the card format are theirs.
- **Not free:**
  - agent-core's `MessageStore` is **synchronous** by design ("the store sits next to the
    thread's single writer"). `SqliteMessageStore` takes `SqlLike`, the shape of a Durable
    Object's `sql.exec`, and searches with FTS5 `MATCH`.
  - `packages/agent-voice` is built on `agents/voice` (`withVoice` in `mixin.ts`) and needs an
    `Agent` class under it. Its sockets go to AssemblyAI (ADR 0349).
  - The MCP server (`apps/app/src/server/mcp/handler.ts`) uses `createMcpHandler` from
    `agents/mcp/server` over an MCP SDK server built per request, behind
    `@cloudflare/workers-oauth-provider`, which keeps clients, grants and tokens in `OAUTH_KV`.
- **The assistant's tools are portable.** They are an in-process MCP client of our own server
  (`mcp-client.ts`), acting as `assistant` for the thread's owner. No network hop is involved.
- **Models** are asked for by role (`assistant.core`, `assistant.subagent`) through
  `aiContextFor`. Nothing in the thread names a model.

## Decided by the owner

From [ADR 1310](../adr/1310-one-target-aws.md) (2026-12-14), the numbers being its decisions:

1. **One target** (1, 2). Each pull request swaps a Cloudflare piece for its Node one and deletes
   the old. No seam keeps two implementations.
2. **The box** (11). Each fleet has a web, a worker and a connections process on one EC2 box, with
   Postgres on the box, a schema per client (ADR 1101 decision 2). A deploy restarts a container
   (12).
3. **Queued work and schedules are in the client's schema** on our own queue (14), stage 68's.
4. **Residency** (10). What we store stays in Sydney; model calls and outside providers may run
   elsewhere. Voice is allowed; outside apps may connect over MCP.
5. **Live screens** use Postgres `NOTIFY`, one `LISTEN` connection per process (16). The
   assistant's turn events share that connection.
6. **Models through Bedrock** (23, stage 71).

## The design in one page

```
 browser ── WebSocket /api/assistant/socket ──► the web process
                                                  │ LISTEN (the process's one connection)
 browser ── POST a message ──► the web process ───┤
                                 │ takes the thread's lock, runs the turn
                                 ▼
          the client's schema: thread messages, turns, meta, turn events
                                 ▲
 the worker process ── an agent's slice (stage 68's queue) ── the idle wake-up (stage 68's schedules)
```

- **The thread is rows** in the client's schema. One writer per thread is kept by a lock, not by
  an object.
- **A turn runs in the web process** that took the message. Its events are written and announced,
  so a socket held by another web process (when the module runs more than one) sees them.
- **An agent runs in the worker process,** a slice at a time from the queue.
- **`AssistantAgent`, `AgentJob`, agent-core's SQLite store, `agents` and `agents/voice` are
  deleted.** There is no thread host interface.
- **No thread is carried over.** The gym is installed again (ADR 1310 decision 8); its threads on
  Cloudflare stay there.

## The model

### The thread's tables

In each client's schema, in the Postgres migration set: the thread's messages, turns and meta,
keyed by user, with a search column on the messages; an agent's job messages beside the job rows
core already has. Postgres's own types (`timestamptz`, `jsonb`; ADR 1101 decision 8).

Erase (ADR 0320) and a client's export reach these rows as they reach any core table.

### The message store

agent-core's `MessageStore` becomes asynchronous: every method returns a promise.
`PostgresMessageStore` implements it over stage 67's query layer, and `SqliteMessageStore` and
`SqlLike` are deleted with the Durable Object. Compaction's `transaction` hook takes an async
body and runs in one Postgres transaction.

Thread search uses Postgres full-text search with the `simple` configuration and prefix terms,
to match what `ftsQuery` does today (every term, as a prefix, no operators). The excerpt is
already made in TypeScript (`excerpt`).

### One writer per thread

The web process that runs a turn first takes a Postgres advisory lock named for the thread, on a
connection it holds for the length of the turn. A second message for the same thread is refused
with the same 409 answer as today ("A reply is still being written"). If the process dies (a crash
or a deploy's restart), the connection closes and the lock is released; the turn is left
`running` in the table and shows as interrupted, which is what an evicted object leaves today.

This lock is separate from stage 67's per-client write lock. A turn's tool calls are operations
and take that lock one at a time, for the length of each write only.

### Sockets and the running turn

The web process accepts the WebSocket at the same path, with the same frames, so the browser
code does not change. The session is checked on upgrade, as `handleSocket` does.

A running turn's events are appended to a turn-events table in small batches and announced with
`NOTIFY` on stage 68's notices. Each process's one listening connection hears them and forwards a
thread's events to the sockets it holds for that thread's owner. Resuming
(`/thread/stream?after=N`) reads the table. The rows are deleted when the turn finishes. A
notification carries only the client, the thread and a sequence number, never content.

How large a batch can be before the stream looks slow, and what it costs the database on the box,
is not known. Step 1 measures it.

### Wake-ups and agents

- **The idle alarm** becomes a one-off wake-up in stage 68's schedules, keyed by the thread, set
  and cancelled as `schedule` and `cancelSchedule` are today.
- **An agent** is a job row and its messages in the client's schema. A slice is a job on stage
  68's queue, run by the worker process: it takes the job's lock, runs up to 8 model steps, and
  queues the next slice or the reminder. A failed slice is retried and carries on from the stored
  messages, as the next alarm does today. The sweep on the 10-minute schedule is unchanged
  (`sweepAgentJobs` is core's).
- The limits of ADR 0344 (4 per user, 16 per workspace) are already counted in the database.

### The MCP server

- `/mcp` is served by the MCP SDK's own Streamable HTTP transport in place of
  `createMcpHandler`. The server (`createCrmMcpServer`) and its tools do not change.
- OAuth's clients, grants and tokens are stage 68's (it moves the OAuth library's store into the
  client's schema). If the library does not run on Node, stage 68's fallback applies; this stage
  only changes the MCP transport.
- **Outside apps may connect** (ADR 1310 decision 10). No per-client off switch is built: a
  connected app is a person's own grant, revoked with `connectedApp.revoke`, as today. A client
  that later promises its data reaches no outside app gets a registry setting then.

### Voice

The Agents SDK's voice mixin is replaced by our own: the web process holds the browser's audio
socket and relays it to AssemblyAI, which is outside Australia and allowed (decision 10). Audio and
transcripts are not stored by the host beyond what the thread already keeps (the turn's text). The
browser's voice protocol stays the same, so `voice.ts`'s client side does not change. Between step
3 (the Durable Object deleted) and step 6, voice reports off, which the app already handles.

## Out of scope

- Which Bedrock models fill the roles: stage 71.
- The connections the assistant's tools call: stage 73.
- Moving any thread from Cloudflare.
- A speech provider other than AssemblyAI.

## Acceptance criteria

1. agent-core's suite passes with the asynchronous store on Postgres.
2. A person sends a message and the reply streams to two windows at once, with two web processes
   running and each window on a different one.
3. A second message sent while a turn runs is refused; killing the web process mid-turn frees the
   thread within seconds and the turn shows as interrupted.
4. Reloading mid-turn resumes the stream from where it stopped.
5. Thread search returns the same messages as the SQLite store did for the search tests' queries.
6. Compaction's idle wake-up fires once at its time and is cancelled by a new turn.
7. An agent runs to the end across more than one slice, survives the worker killed mid-slice, and
   leaves its changes for review. Its limits hold.
8. Erase removes a person's content from thread and job rows; a client's export includes them.
9. A connected app completes OAuth against the Node host and calls a tool over `/mcp`; revoking
   the app ends its tokens.
10. One client's thread, events and grants cannot be read from another client's schema.
11. A person talks to the assistant by voice and hears its answer.
12. The app's assistant e2e spec passes against the Node host.
13. No source file outside tests imports `agents`, `agents/voice` or `agents/mcp/server`, and the
    app has no Durable Object classes for the assistant.

## Dependencies

Stage 67 (Postgres), stage 68 (the Node host, the queue, one-off wake-ups, notices, the OAuth
store), stage 71 (models). Stage 70 for checking it on staging.

## Migrations and numbers

No numbers are picked here. The first build step claims a block for its ADR and its Postgres
migrations in [`docs/parallel-work.md`](../parallel-work.md).

## Suggested build order

1. **Spike.** One thread on Node with two web processes: the lock, events through a table and
   `NOTIFY`, measured for delay and database load at a few batch sizes. Record the results; return
   to the owner if streaming is not acceptable.
2. **The asynchronous message store** and `PostgresMessageStore` with search. Criteria 1, 5.
3. **The thread on Node:** turns in the web process, the lock, sockets, resume, the idle wake-up;
   `AssistantAgent` and the SQLite store deleted. Criteria 2 to 4, 6.
4. **Agents on Node:** job rows, slices on the queue in the worker, the reminder; `AgentJob`
   deleted. Criterion 7.
5. **The MCP server on Node:** the SDK's transport; `createMcpHandler` deleted. Criterion 9.
6. **Voice on Node:** the relay to AssemblyAI; agent-voice's mixin and `agents` deleted. Criteria
   11, 13.
7. **Erase, export, the two-client test, e2e and docs.** Criteria 8, 10, 12.

Steps 4 and 5 can run beside step 3 once step 2 is in.

## Decided by this spec, open to override

- **The thread is in the client's schema,** not in a store of its own.
- **Turns run in the web process; agents in the worker.**
- **One writer per thread by a Postgres advisory lock** held for the turn.
- **Turn events go through a table and `NOTIFY`,** on the process's one listening connection, so
  any web process can serve any window.
- **The same socket path and frames,** so the browser code does not change.
- **The Agents SDK is removed,** voice included.
- **No per-client switch for outside MCP connections** until a client needs one.

## Questions for the owner

1. **Must voice work before the gym moves (stage 97)?** Recommended: no. Voice is off unless the
   operator sets a speech key, and nothing in the gym's work needs it; step 6 is then not a need of
   stage 97, and the cut-over waits on less.

## Status

Spec agreed (2026-12-14). Each build step changes its own line here (CONTRIBUTING.md, Working in
parallel). Steps 1, 2, 4 and 5 were built on the branch `aws/72-assistant`, from stage 68's branch
`aws/COS-92` (the Node host, the queue and the worker are there, not yet on `main`).

- **Step 1** — built — commit 860456792 — Spike: one thread on Node with two web processes, timed: `apps/pg-proof/scripts/turn-stream.mjs`, results in `docs/research/assistant-on-node-spike.md` (the other process has a batch 5 ms after its commit; flush every 50 ms, a median of about 45 ms and about 20 commits a second per streaming turn; a killed writer's lock free again in 135 ms). Streaming is acceptable: nothing goes back to the owner

- **Step 2** — built — commit cd8a329ec; commit cc58883ba — The asynchronous message store and `PostgresMessageStore` with search: agent-core's `MessageStore` returns promises, `PostgresMessageStore` in `@composable-os/core` over `core_assistant_message` (migration 1780; search with search.sql's `core_search_words` and `core_search_query`, every word a prefix), the cases every store passes in `@composable-os/agent-core/testing` run on the memory store and on Postgres; agent-core's tests on Node. Deviation: `SqliteMessageStore` stays, synchronous and outside the interface, for the two Durable Objects that still use it (`AssistantAgent`, and `BuilderAgent`, which no step of this spec names); step 3 deletes it with them, so they were not made asynchronous only to be deleted

- **Step 3** — built — commit f4fe9c689 — On branch `aws/72-thread`, from `aws/COS-92`. The thread on Node; `AssistantAgent` deleted. The thread is rows (`core_assistant_turn`, `core_assistant_meta`, `core_assistant_turn_event`, migration 1782, beside steps 2 and 4's 1780 and 1781) in `apps/app/src/server/assistant/thread.ts`; one writer by an advisory lock on its own connection (`assistant/lock.ts`, `cos-thread:<schema>:assistant:<user>`; whether another process holds it is read from `pg_locks`), a message while it is held gets the 409 as before, and a dead process's turn shows as interrupted; a turn runs in the web process that took the message, its events to that process's sockets (`AssistantHub`, bound as `ASSISTANT`, kept apart by `keepScopedApart`) and every 50 ms to `core_assistant_turn_event` with `NOTIFY cos_assistant` (process, scope, person, last seq; no content), which another web process forwards to its sockets; resume reads the table; compaction's idle alarm is the `assistant-idle` wake-up and the worker runs it and `routine-delivery` (`appJobKinds`); an agent job tells the thread directly. The reply, the turn's status and the next wake-up are stored and the lock released before `turn-end`. The app's assistant tests moved to the Node suite, with cases for two web processes, a refused second message and an interrupted turn, and resume. ADR 1313. Deviations: `BuilderAgent` is deleted too (no step names it; the Durable Objects went together): the builder's chat is rows (`core_build_message`, `core_build_turn`, `core_build_notice`) under the same lock, its running turn and waiting messages in the process that runs it, so a message to another web process while a turn runs is refused and resume works only there; event rows are deleted 10 s after the turn ends (and earlier turns' when the next starts), not at once, so a reader catching up still has them; compaction's `transaction` hook is gone, its commit writes the note, seq and state in one batch (one transaction); a turn's messages and its status are two writes (a process dying between them leaves an interrupted turn under its reply); a message waits up to 10 s for a card being posted outside a turn rather than being refused; voice reports off (`VOICE_CALLS` in `voice.ts`: the operations get no voice runtime and a call socket is refused), and voice.test.ts keeps the settings cases and a refusal case until step 6 brings the call cases back; "the chat is on screen" (a reply arriving already seen) counts this process's windows only

- **Step 4** — built — commit 7f0cce89e — Agents on Node: job rows, slices on the queue, the reminder; `AgentJob` deleted: `core_agent_job_work` and `core_agent_job_message` (migration 1781); `AgentJobHost` over the queue (`assistant/job-host.ts`, kind `agent-slice` keyed by the job); the worker's `appJobKinds` start each slice and let go of the queue at once, so an agent never holds up the client's other jobs; one slice at a time by a lease on the work row, with a watchdog wake-up past the lease that runs a slice cut off again; `agent.stop` read by the running slice each second; the reminder a wake-up of its own. Until step 3 the slice tells the thread through the `AssistantAgent` binding where there is one (none on the Node host: the person sees the job's card when they look). The app's agents tests (Workers pool, a queue pump in the test) pass, a crashed slice's case added

- **Step 5** — built — commit 829e8bfb3 — The MCP server on Node: `/mcp` on the MCP SDK's own stateless handler (`createMcpHandler` from `@modelcontextprotocol/server`, `mcp/transport.ts`), with what the Agents SDK's wrapper added kept (the route, the Host and Origin checks, CORS); `agents/mcp/server` no longer imported; `test-node/mcp-transport.test.ts` drives it over Node's HTTP server with the SDK's client. OAuth through the Node host end to end (criterion 9) waits for the app's suite on Node (stage 68 step 11)

- **Step 6** — built — commit ec3d1c485 — On branch `aws/72-voice-erase`, from `aws/COS-92`. Voice on Node; the Agents SDK deleted. A call socket (`?call=talk` or `?call=dictation`) comes through stage 74's upgrade path, which now carries binary frames (`LiveServerSocket.sendBinary` and `onBinary`), and the thread hands it to `VoiceCalls` (`packages/agent-voice/src/call.ts`, replacing `mixin.ts`): the same wire protocol, early audio buffered, barge-in, sentences synthesised as the reply streams, playout and usage stored, the call limits. `VOICE_CALLS` is removed (voice is on wherever a speech provider is configured). voice.test.ts has its call and dictation cases back on Node, plus one for the browser's audio relayed and counted; agent-voice's tests run in Node. `agents` is gone from every package and the lockfile; `check-agent-imports` refuses it. ADR 0349 and ADR 1313 amended. Deviations: the SDK's browser `VoiceClient` (with its `types` and `errors`) is vendored in `agent-voice/src/vendor/` (UPSTREAMS.md) rather than rewritten, so the browser code does not change; a call is held per person per process (the newest device in that process takes over; a spoken message while a turn runs in another process gets the 409); AssemblyAI is opened with Node's `WebSocket`, so agent-voice's provider no longer runs in workerd. Criterion 11 is met by the call tests and by `e2e/voice.spec.ts` against the Node host (6 passed, desktop and phone) with the stand-in speech providers; no call was made to AssemblyAI

- **Step 7** — built — commit 8655f43e8 — Erase, export, the two-client test, e2e and docs. Erase now also scrubs the builder's chat (`queueScrubBuildChat`: `core_build_message` parts, `core_build_turn` error and pointed-at items) and a reviewing agent's work (`core_agent_job_work.spec`); `apps/app/test/assistant-erase-export.test.ts` plants a person in all nine thread and job tables, erases them and checks none still names them, and reads every table back from a client's export (criterion 8). `apps/app/test/assistant-two-clients.test.ts` builds a second client's schema and environment (`buildClientEnvironment`) beside the first: a window on one hears nothing of the other's turn, its tables stay empty, the locks are separate, another client's scope and the process-only calls are refused, and grants do not cross (criterion 10). It found that `keepScopedApart` broke under the frozen client environment (a frozen proxy freezes its target); it now proxies an empty object. The assistant e2e specs (`assistant`, `assistant-agents`, `assistant-dock`, `assistant-memory`) pass against the Node host on desktop, 20 passed and 1 skipped for phones (criterion 12). Docs: architecture.md, ADR 1313's and 0349's amendments. Deviations: the two-client test runs in the Node suite, not `test-two-clients` (Workers); a builder turn running in memory while an erase commits stores its reply afterwards (the next erase removes it)
