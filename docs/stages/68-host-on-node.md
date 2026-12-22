# Stage 68: The host on Node

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/architecture.md`](../architecture.md),
[`CONTEXT.md`](../../CONTEXT.md), ADRs [1310](../adr/1310-one-target-aws.md),
[1101](../adr/1101-postgres-the-only-database.md),
[1180](../adr/1180-products-in-repositories-of-their-own.md),
[0004](../adr/0004-worker-topology.md), [0006](../adr/0006-dynamic-runtime-cloudflare-computer.md),
[0021](../adr/0021-mcp-surface.md), [0043](../adr/0043-extension-executor-and-stable-loader-ids.md),
[0091](../adr/0091-rate-limiting-binding.md), [0130](../adr/0130-automation-runtime.md),
[0171](../adr/0171-automation-events-outbox.md),
[0343](../adr/0343-personal-routines-on-the-automation-engine.md),
[0615](../adr/0615-every-entry-decides-the-client.md) and
[1230](../adr/1230-the-runner-loads-at-its-first-event.md); stages
[66](66-one-host-many-clients.md) (the client's environment, the crons' fan-out, parking) and
[67](67-postgres.md) (built: Postgres the only database); `apps/app/src/server.ts`,
`server/entry.ts`, `server/request-env.ts`, `server/operations.ts`, `server/runner.ts`,
`server/mcp/handler.ts`, `server/http/bound.ts`, `apps/app/vite.config.ts`, both `wrangler.jsonc`
files, `apps/runner/src/index.ts`, `runner.ts`, `rpc.ts`, `deployment-env.ts`,
`automations/workflow.ts`, `automations/dispatch.ts`, `automations/routine.ts`, `live.ts`,
`hello-workflow.ts`, `executor/code-gate.ts`, `extensions/workspace.ts`, `apps/front`,
`packages/core/src/automations/events.ts`, `outbox.ts` and `cron.ts`,
`packages/core/src/rate-limit.ts`, `packages/db/src/client-entries.ts`, `client-parking.ts`,
`client-bindings.ts`, `client-draft.ts`, `packages/config/vitest.ts` and `scripts/postgres.mjs`.

Status: **spec agreed (2026-12-14)**. The owner agreed it in that day's interview (ADR 1310 decision 40).

> Revised 2026-12-14 ([ADR 1310](../adr/1310-one-target-aws.md)). The 2026-12-08 revision kept two
> targets: every part had a Cloudflare implementation and a Node one behind a seam, Cloudflare kept
> its rate limits, key-value store and Durable Objects, and a Cloudflare Queue woke the work on
> that target. The owner has since decided to move entirely to AWS and to freeze the Cloudflare
> fleet at its current release. So this spec has one target. There is no seam with two
> implementations and no Cloudflare lane: each step replaces a Workers piece with its Node version
> and deletes the Workers code in the same pull request. The host runs on one EC2 box as a `web`,
> a `worker` and (from stage 73) a `connections` process per fleet. The owner's answers to the old
> questions are recorded under "Decided by the owner": queued work in the client's own schema, our
> own queue, extension source as rows, and the Code Mode lock and the MCP OAuth store on Postgres.
> The old questions on what wakes work on Cloudflare and on building beside or after are gone with
> the second target. Kept from 2026-12-08: the jobs, the schedule list, the workflow engine,
> extension source as rows and the local sandbox. Later the same day the owner answered this
> revision's one question: the gap after the switch is accepted, and stage 74 (live screens) is
> built straight after this stage (ADR 1310 decision 27; decision 12 below).

## Goal

The host runs as Node processes on Postgres, and nothing of it runs in the Workers runtime but the
parts stages 72 to 74 replace. Its background work (automation events, routine deliveries,
scheduled jobs, automation runs that sleep or wait for an approval) is the platform's own, kept in
the client's schema. Files are in S3, rate limits are counted in the process, the Code Mode lock
and the MCP OAuth store are rows, and extension source is rows. A developer runs the host with
Node and Postgres and MinIO in Docker, and the unit tests and the end-to-end suite run against it.
Every Workers piece this stage replaces is deleted. Nothing is deployed to AWS in this stage:
stage [70](70-deploy-to-aws.md) puts it on the box.

## What exists today (from the code)

Counted again 2026-12-14. Stage 67 is built: Postgres is the only database, reached from the
Workers through Hyperdrive (`packages/db/src/postgres.ts`), and a local Postgres runs in Docker
(`node scripts/postgres.mjs`, `postgres:17` on port 54329).

- **Two Workers for the host.** `apps/app` is TanStack Start built through `@cloudflare/vite-plugin`
  (`vite.config.ts`), with its own `fetch`, `queue` and `scheduled` (`src/server.ts`; `hostFetch`,
  `hostQueue` and `hostScheduled` in `src/server/entry.ts`). `apps/runner`'s main module
  (`src/index.ts`, ADR 1230) is a set of thin classes that load `src/runner.ts` at the first event;
  `runner.ts` holds the `WorkerEntrypoint` with the RPC methods (`RunnerRpc`, `src/rpc.ts`), a
  `queue` consumer and a `scheduled` handler that calls `minuteTick`.
- **The fleet's other Workers:** `cos-front` (`apps/front`, a client's own web hostname, served
  through Cloudflare for SaaS), `cos-operator` (`apps/operator`, how `cos` reaches a client's
  schema), `cos-checks` (`apps/checks`, the builder's checks in a Cloudflare Container) and the
  gatekeepers (`packages/gatekeeper-*`).
- **The app calls the runner over a service binding** (`runner(env)`, `server/runner.ts`). Every
  method takes and returns plain data except `gatekeeperFetch(vendor, request)`, which takes a
  `Request` and returns a `Response`. The interfaces behind it (`ExtensionHost`, `AutomationHost`,
  `IntegrationRuntime` in `packages/core`) name no stream, stub or byte array.
- **`cloudflare:workers` or `cloudflare:workflows` is imported by 26 non-test files in the two
  Workers' `src`** (99 across `apps`, `packages`, `products` and `hosts`). Only two import the
  module-level `env`: `apps/app/src/server/request-env.ts` and `apps/runner/src/deployment-env.ts`
  (`scripts/check-module-env.mjs` refuses any other). The rest are classes the runtime constructs
  (Durable Objects, the Workflows, entrypoints, `RpcTarget`s) and `operations.ts`, `ai.ts`,
  `http/bound.ts` and `live/index.ts` in the app.
- **Durable Objects.** The app: `AssistantAgent`, `AgentJob`, `LiveRoom` and `BuilderAgent`. The
  runner: `ExtensionWorkspace`, `CodeModeGate`, `IntegrationHost`, and the fakes `FakeAccount` and
  `FakeProvider` (with the `FakeGatekeeperVendor` entrypoint).
- **The adapters** that turn bindings into what operations are given are in
  `apps/app/src/server/operations.ts` (`extensionHostFor`, `automationWiring`,
  `assistantThreadsFor`, `agentJobsFor`), `integrations.ts` (`blobStoreFor`) and `media.ts`
  (`mediaStoreFor`, `mediaResizerFor`). The runner reads the bucket directly in
  `extensions/shipped-list.ts`, `integrations/runtime.ts` and `integrations/host.ts`.
- **Callers' addresses** are read from `cf-connecting-ip` in `server/http/api.ts`, `bound.ts`,
  `desk.ts`, `calendar-feed.ts`, `form-page.ts` and in `packages/auth/src/better-auth.ts`.
- **Queues** (Cloudflare Queues, declared in the two `wrangler.jsonc` files):
  - `cos-automation-events`: the app and the runner produce (`AUTOMATION_EVENTS`, through
    `queueEventSink`, `packages/core/src/automations/events.ts`), the runner consumes, 100 messages
    or 5 seconds a batch, 5 retries, then `cos-automation-events-dlq`. It is fed after commit from
    an outbox row written with the change (`core_automation_outbox`, ADR 0171,
    `packages/core/src/automations/outbox.ts`); the minute tick re-sends what is left.
  - `cos-routine-delivery`: the runner produces (`automations/routine.ts`), the app consumes, 10 a
    batch, 3 retries, then `cos-routine-delivery-dlq`. It exists because the runner cannot bind
    back to the app. It also carries a commit's live topics from the runner to the app's live
    room (`apps/runner/src/live.ts`, stage 83).
  - On a host of many clients (stage 66, `packages/db/src/client-entries.ts`): the fan-out queues
    `cos-app-fanout` and `cos-runner-fanout` (`CLIENT_FANOUT`, one message per active client per
    cron tick), the parking queues `cos-app-parking` and `cos-runner-parking` (`CLIENT_PARKING`),
    the `ParkingLedger` Durable Object per client (`client-parking.ts`), and `consumeDeadLetters`.
  - Wrappers stamp the client on every message (`client-bindings.ts`, `client-env-names.ts`,
    `client-environment-build.ts`) and keep a builder's draft apart (`client-draft.ts`).
- **Schedules.** The app: `17 3 * * *` (maintenance) and `*/10 * * * *` (embeddings, the
  adjudicator, file deletion, agent jobs). The runner: `* * * * *`, about twenty independent steps
  in `minuteTick`, which reads the kill switch first. On a host of many clients each tick fans out
  through the fan-out queue. Schedule automations are matched by `cronMatches`
  (`packages/core/src/automations/cron.ts`) inside the runner's tick.
- **One real workflow,** `AutomationWorkflow` (`automations/workflow.ts`, 306 lines), an instance
  per run, its id from the run's idempotency key. It uses `step.do` with a name and a retry policy,
  `step.sleep`, `step.waitForEvent` with a timeout, and `NonRetryableError` from
  `cloudflare:workflows`. Outside it the code calls `createBatch` (an existing id is ignored; this
  is what makes a run start once), `get(id)` and `sendEvent` (`dispatch.ts`) and `terminate`
  (`automations/host.ts`). `HelloWorkflow` (`hello-workflow.ts`) is the stage 0 smoke test.
- **The deploy engine provisions them** (`packages/release/src/deploy.ts`, `cloudflare.ts`,
  `fleet.ts`): queues and their consumers and dead-letter queues, Workflows, a fleet's fan-out and
  parking queues.
- **Durable Object alarms** start other timed work: the assistant's idle compaction, `AgentJob`'s
  slices and reminder, the live room, the integration host's sync and the gatekeepers' objects.
- **Files.** One bucket, `cos-blobs` (R2), behind `BlobStore` (text: get, put, delete, list by
  prefix) and `MediaStore` (bytes with a type: put, get as a stream with its size, delete). On a
  host of many clients every key is under the client's prefix (`client-bindings.ts`). Nothing is
  served by a signed link. Resizing is Cloudflare Images (`IMAGES`), and the code already runs
  without it.
- **Rate limits.** `RateLimitBinding` is `limit({ key })` returning `{ success }`
  (`packages/core/src/rate-limit.ts`). The app declares 18 in its `wrangler.jsonc` and the runner
  three, two of them under the same names as the app's. Each has a fixed limit and a period of 10
  or 60 seconds. They are approximate and per Cloudflare location (ADR 0091).
- **`CodeModeGate`** (one Durable Object per user, `executor/code-gate.ts`, 33 lines) holds one
  lease with an expiry: one Code Mode script per user at a time.
- **Key-value.** `OAUTH_KV` is the store of `@cloudflare/workers-oauth-provider` (clients, grants,
  hashed tokens), which wraps the app's fetch handler (`server/mcp/handler.ts`); on a host of many
  clients each client's keys are under its own prefix. The library's built file imports one thing
  from the runtime, `WorkerEntrypoint`.
- **Extension source** is `ExtensionWorkspace`, one Durable Object holding an
  `@cloudflare/computer` workspace (`extensions/workspace.ts`, 597 lines), described under the
  model.
- **The sandbox** is the Worker Loader (`LOADER`): a reused worker by stable id, a throwaway
  worker, and the type checker (`checker/entry.ts`).
- **Tests.** The Workers test pool runs through one shared config (`packages/config/vitest.ts`),
  used by the app, the runner, `packages/core`, `packages/db` and the gatekeepers; Postgres is
  reached through a Hyperdrive binding's local connection string. 51 of the app's 108 test files
  and 77 of the runner's 134 import `cloudflare:test` or `cloudflare:workers`. The end-to-end suite
  starts `vite dev` (`e2e/dev-server.mjs`), which runs both Workers and four development
  gatekeepers in the local Workers runtime.
- **Not anywhere:** a Node entry for the app or the runner, a queue, schedule or workflow that is
  not Cloudflare's, an S3 client, a `docker compose` file.

## Decided by the owner

On 2026-12-14 ([ADR 1310](../adr/1310-one-target-aws.md); the numbers are the ADR's decisions):

1. **One target, AWS** (1). The platform is a Node host on a box with Postgres.
2. **The Cloudflare fleet is frozen** (2). Each pull request swaps a Workers piece for its Node
   version and deletes the old one. No seam keeps two implementations; no Cloudflare half is built.
   Nothing is deployed to the Cloudflare fleet from `main` again.
3. **This stage comes first** (4): then live screens (74, decision 27), the sandbox (69), the box
   and the deploy (70), mail and models (71), the assistant and connections (72 and 73), and the
   cut-over (97).
4. **One box per account, each fleet its own prefix,** with its own database and bucket (9, 11).
   Each fleet runs a `web` process, a `worker` process and a `connections` process (11, 17).
5. **Queued work, schedules and workflow runs live in the client's own schema, on a queue of our
   own** (14): a jobs table, claims, retries, dead jobs and one firing per minute. Not pg-boss or
   Graphile Worker. (This answers questions 1 and 3 of the 2026-12-08 revision.)
6. **Extension source is rows in the client's schema,** not a git repository (15). (Question 6.)
7. **Live screens are a Postgres NOTIFY in the write's transaction,** and each process holds one
   LISTEN connection (16). The screens are stage 74's; the connection is built here.
8. **Connections run in a separate process,** the only one that holds provider credentials (17).
   Built in stage 73.
9. **Code Mode is kept;** its one-script-per-user lock becomes a Postgres lease, its limits
   unchanged (20). (With the MCP OAuth store and rate limits, question 4.)
10. **Tests run in Node against a real Postgres;** workerd and the Workers test pool are removed.
    Local development is Node and Postgres in Docker, with the sandbox in a child process (25).
11. **The gym is installed again on AWS,** not copied (8). Nothing is carried from the Workers'
    Durable Objects, queues or Workflows.
12. **The gap after the switch is accepted, and stage 74 is built straight after this stage**
    (27). From the switch until stages 71 to 73 land, `pnpm dev` has no models or mail, no
    assistant or builder chat and no connections: the Node host answers "not configured" for them
    and their end-to-end specs are skipped. Live screens come back first, with stage 74, because
    the gym's TV and the coach's live session use them. This was this spec's question 1 (option b).

Standing from earlier decisions: a schema per client in one database, and no table gains a client
column (ADR 1101 decision 2); a unit of work is one transaction holding its client's lock (ADR
1100, built in stage 67); files are in S3 (2026-11-26).

## The design in one page

```
                      one fleet on the box (stage 70 puts it there)
  ┌───────────────────────────────── one image ─────────────────────────────────┐
  │  web                         worker                        connections        │
  │  HTTP: pages, API, MCP       the minute tick, the jobs,    stage 73           │
  │  the runner's code,          the workflow engine,                             │
  │  called in process           the runner's code                                │
  │  one LISTEN connection       one LISTEN connection                            │
  └────────────┬──────────────────────────┬──────────────────────────────────────┘
               │ pool                     │ pool                ┌───────────────┐
               ▼                          ▼                     │ sandbox       │
        Postgres: the registry, and a schema per client          │ local: child  │
        (its records, its jobs, firings, runs, extension         │ process; AWS: │
         source, Code Mode leases, MCP OAuth store)              │ stage 69      │
                                                                └───────────────┘
        S3: one bucket per fleet, a key prefix per client (MinIO locally)
```

- **One image, a role per process.** The entry takes `web`, `worker` or `all`; `connections` is
  named and reserved for stage 73. Local development and the tests use `all`.
- **The runner is code, not a Worker.** `web` and `worker` both hold it and call it as a function.
  There is no internal network door between them.
- **Background work is rows in the client's schema,** written through the client's `CrmDb` like
  any record. A commit that adds jobs sends a NOTIFY; the `worker` process wakes on it, and its
  minute tick catches anything a notice missed.
- **What runs in the Workers runtime after this stage** is only what stages 72 to 74 replace (the
  assistant, the builder chat, connections and the gatekeepers, the live room), kept in the tree
  and not run by the Node host (decision 12 above; the live room goes first, in stage 74).

## The model

### One image, three roles

- **Why not two servers with a network call between them.** The service binding exists because
  Workers have a size budget and the loader belongs to one Worker (ADR 0004). A Node process has
  neither constraint. Calling the runner as a function removes a hop, a second deploy and an
  internal door to secure. `runner(env)` returns the object itself; `RunnerRpc` stays as the
  type.
- **Why not one process.** The minute tick, job batches and workflow slices would share one thread
  with page requests, and a deploy of `web` would stop running jobs. `worker` restarts apart from
  `web`.
- **Room for `connections`.** Stage 73 moves connections into a process of their own, the only one
  that decrypts provider credentials (ADR 1310 decision 17). This stage leaves that boundary
  clean: the runner's calls to a connection go through the one function they use today
  (`IntegrationRuntime`, `gatekeeperFetch`), which answers "not configured" on the Node host until
  stage 73 points it at the `connections` process. No code in `web` or `worker` reads a provider
  credential.
- **The web process** serves the app's existing `fetch` handler through a standard adapter from
  Node's HTTP server to `Request` and `Response`. `waitUntil` becomes a set of promises the process
  waits for on `SIGTERM`. The assistant's socket path answers 404 until stage 72.
- **A client's own web hostname** is answered by the web process, as `cos-front` answers it today:
  the entry decides the client from the host (ADR 0615) and serves its web target. `apps/front` is
  deleted. How the hostname reaches the box (CloudFront and its certificate) is stage 70's.
- **Building the app for Node.** The Vite config drops the Cloudflare plugin and produces a Node
  server bundle; the runner's text modules (the SDK bundle, the checker, the shipped packs) are
  bundled as text, as `scripts/build.mjs` does today. How TanStack Start's Node output is produced
  and served has not been tried on this app: step 1 is that trial. The runner's lazy main module
  (ADR 1230) exists for Cloudflare's upload budget and goes; ADR 1230 gets a dated note.
- **Settings and secrets** are the process environment, read once at start into the same `Env`
  shape the code reads today. Stage 66's client environment is built from it per request, held in
  `AsyncLocalStorage` as `request-env.ts` already does. `deployment-env.ts` and the module-level
  `env` go; `scripts/check-module-env.mjs` is replaced by a rule that no module reads
  `process.env` but the entry.
- **Shutdown.** On `SIGTERM` a process stops taking work, finishes what it holds for up to 30
  seconds and exits. A job cut off is claimed again once its claim lapses.

### The database on Node, and the caller's address

- **Each process opens a pool** with `createPostgresPool` (stage 67) in place of Hyperdrive, and
  hands each entry the client's `CrmDb` as stage 67's client environment does. The pool's size is
  a setting; stage 70 sets it for the box. There is no pooler between the processes and Postgres
  on one box, so a session-level feature (LISTEN) works on a direct connection.
- **Sign-in** is better-auth on stage 67's adapter, unchanged. Local development signs in with a
  password, since mail is a connection until stages 71 and 73.
- **The caller's address** comes from one function of the entry, in place of the six reads of
  `cf-connecting-ip`. On the box it is the address CloudFront forwards, trusted only because the
  box can be reached only from CloudFront (ADR 1310 decision 11); which header that is, is a
  setting stage 70 fills. Locally it is the socket's address.

### Jobs and schedules

One small queue of our own, over tables in each client's schema.

- **A job** is a row: id, kind (`automation-event`, `routine-delivery`, a workflow slice, a one-off
  wake-up), payload, when it is due, attempts, a claim with an expiry, and a state (waiting, done,
  dead). A kind declares its retry limit and delay and how many are handed over at once, so
  today's two queues keep their rules: 100 at once, 5 retries and 10 seconds for automation
  events; 10 at once, 3 retries and 30 seconds for routine delivery.
- **Enqueueing is part of the change's own batch.** A handler's events are inserted as jobs in the
  same transaction as the records they describe, so a job exists if and only if the change
  committed. The outbox of ADR 0171 becomes the jobs table itself: nothing is re-sent after
  commit, and `deliverOutbox` and `retryOutbox` go (ADR 0171 gets a dated note).
- **Running what is due** is one function, `runDue(client, budget)`: in the client's scope it
  claims due jobs (one short statement that sets the claim and its expiry), hands each kind its
  share with `ack` and `retry` on each and on the whole, so today's consumers keep their shape,
  and records the outcome. It stops when nothing is due or the budget is spent, and runs again if
  work is left. A claim whose expiry passes (a process that died) is claimed again; consumers
  already tolerate a repeat.
- **Under the client's lock.** Claims and outcomes are writes through the client's `CrmDb`, so
  they take the client's lock like any write (stage 67); each is one short statement. Nothing
  holds the lock while a job runs.
- **A job that fails its retries is dead:** kept as a row with its last error, counted, shown to
  the operator, and dropped after 30 days. Dead-letter queues go.
- **A kind with no handler in the process is not claimed.** `routine-delivery` delivers into an
  assistant thread, which is stage 72's; until then routine messages wait as jobs.
- **Schedules** are one list in code (name, cron expression in UTC, handler), replacing the three
  cron triggers: maintenance, the ten-minute jobs and the minute tick's twenty steps keep their
  times. Each minute, for each client served, the `worker` process fires what is due, once: a
  firing is a row keyed by schedule and minute, inserted before the handler runs, so a repeated
  tick or a second `worker` does not run it twice. The kill switch is read first, as today. The
  expression is matched by the matcher already in `automations/cron.ts`.
- **A paused, moving or behind client's work waits in its schema.** The tick skips it, as the
  entry refuses it today; its jobs run at the first tick after it is served again. Fan-out,
  parking and `ParkingLedger` go.
- **Erase, export and a client's move** reach jobs and runs as they reach any table in the
  client's schema. The two places that read the outbox today (`outbox.ts`,
  `records/erase-stores.ts`) read the jobs table.
- **A builder's draft** has its own jobs in its own schema (stage 67's draft schema), so the
  queue and Workflow wrappers of `client-draft.ts` go.

### What wakes the work

- **A commit that inserted jobs sends `NOTIFY` in the same transaction,** on one channel per fleet
  database, with the client's id as the payload. Postgres delivers it only if the transaction
  commits. The `worker` process listens on its one LISTEN connection and calls `runDue` for that
  client. A notice is a hint: it carries no work.
- **Work due later** (a retry delay, a workflow's sleep, a wait's timeout, a one-off wake-up):
  after `runDue` the `worker` sets a timer for the client's earliest due job in the next minute.
  Later ones wait for the tick.
- **The minute tick** fires the schedules, then calls `runDue` for every client served. It is the
  floor: a notice missed while the `worker` was down, or a timer lost to a restart, costs at most a
  minute.
- **With more than one `worker`** (stage 70 may run two during a deploy), each gets every notice;
  claims decide who runs a job, so a job runs once.
- **No wake-up table.** The 2026-12-08 design kept one in the host's schema because a Cloudflare
  queue had to carry the wake-up. NOTIFY and the tick do it without a row that names a client
  outside the registry.

**One-off wake-ups.** Besides repeating schedules, the queue offers "call this handler for this
client at this time, with this small payload": set, replace by key, cancel. It is a job with a due
time and a key that makes a second set replace the first; it fires at least once, at or after its
time. It is what the assistant's idle alarm (stage [72](72-assistant-on-aws.md)) and a connection's
alarms (stage [73](73-connections-on-aws.md)) use in place of Durable Object alarms.

### Workflows

A small engine of our own, over three tables in the client's schema, driven by jobs.

- **Why not a library.** `AutomationWorkflow`'s body is written against Cloudflare's model: `run`
  is replayed from the top, and each named step's result is stored and returned on replay.
  Keeping that model keeps the body. DBOS Transact keeps its state in system tables of its own,
  one set per database, and Temporal, Restate and Inngest each add a server to run. None fits a
  client's schema. The engine needed is small because only three primitives are used.
- **The port** is the subset the code uses: `create` and `createBatch` with caller-chosen ids (an
  existing id is ignored), `get(id)` with `status`, `sendEvent` and `terminate`, and a `step` with
  `do(name, config, fn)`, `sleep(name, duration)` and `waitForEvent(name, { type, timeout })`, and
  a `NonRetryableError` of its own. `AutomationWorkflow.run` is rewritten against the port's
  `step`, and `createBatch` is part of the change's batch, as jobs are.
- **The engine.** An instance row (id, class, params, status, result). A step row per instance and
  name (result, attempts, wake time). An event row per instance and type. A slice is a job: it
  takes a transaction-scoped lock for the instance, replays `run`, returning stored results, until
  a step has to run, sleep or wait. A sleep or wait stores its wake time, ends the slice and
  enqueues the next with that due time. `sendEvent` stores the event and enqueues a slice. An event
  that arrives before its wait is kept for it. A step that fails is retried by its policy; a
  non-retryable error ends the run.
- **Its suite** (a step runs once, a retry, a sleep that outlives a restart, an event before and
  after the wait, a timeout, a duplicate id, terminate) runs in Node against Postgres.

### What is replaced and deleted

| Today | After this stage |
| --- | --- |
| `AUTOMATION_WORKFLOW` (`cos-automation`), `AutomationWorkflow extends WorkflowEntrypoint` | The engine; `AutomationWorkflow` a plain class on the port's `step` |
| `HELLO_WORKFLOW` (`cos-hello`, `hello-workflow.ts`) | Deleted |
| `createBatch`, `get`, `sendEvent` (`automations/dispatch.ts`), `terminate` (`automations/host.ts`) | The engine's port, same calls |
| `cos-automation-events` and its dead-letter queue; `queueEventSink` and its producers | Jobs of kind `automation-event`, inserted in the change's batch; the outbox table becomes the jobs table |
| `cos-routine-delivery` and its dead-letter queue (`automations/routine.ts`, `hostQueue`) | Jobs of kind `routine-delivery`, handled from stage 72 |
| Live topics over `cos-routine-delivery` (`apps/runner/src/live.ts`) | Deleted; stage 74 sends a NOTIFY from the write |
| `cos-app-fanout`, `cos-runner-fanout`, `cos-app-parking`, `cos-runner-parking`, `ParkingLedger`, `consumeDeadLetters` | Deleted: the tick visits each client served; a refused client's work waits in its schema |
| The crons `* * * * *` (runner), `17 3 * * *` and `*/10 * * * *` (app) | The schedule list, fired by the `worker` once per client and minute |
| The queue, Workflow, bucket and key-value wrappers (`client-bindings.ts`, `client-draft.ts`, `client-env-names.ts`, `client-environment-build.ts`) | The parts for files kept as an S3 key prefix; the rest deleted |
| `ExtensionWorkspace` and `@cloudflare/computer` | Extension source as rows |
| `CodeModeGate` | A lease row |
| `OAUTH_KV` | A table in the client's schema |
| The Rate Limiting bindings | Counters in the process |
| `BLOBS` (R2) and `IMAGES` | S3; no resizer |
| `LOADER` (the Worker Loader) | The Sandbox port: the local sandbox here, Lambda in stage 69 |
| The service binding `RUNNER`, the runner's lazy main module, `deployment-env.ts` | The runner called in process |
| `@cloudflare/vite-plugin`, the app's and the runner's `wrangler.jsonc`, `apps/front` | A Node build and entry; a test-only Workers config for the parts stages 72 to 74 replace |
| The release's Workers build of the app and the runner, and what the deploy engine provisions only for them | Deleted; stage 70 builds the image and deploys it |
| `WorkflowEntrypoint` in `scripts/check-module-env.mjs` | The rule replaced (above) |

**What stays in the tree, not run by the Node host,** until the stage that replaces it: the
assistant, `AgentJob` and the builder chat (`AssistantAgent`, `AgentJob`, `BuilderAgent`, stage
72), connections, `IntegrationHost`, the fakes and the gatekeepers (stage 73), and `LiveRoom`
(stage 74). Their tests keep a Workers config of their own until then. `cos-operator` is stage
70's to replace, and `cos-checks` stage 69's (a Fargate task per run, ADR 1310 decision 21).

**No Cloudflare migration is written** for a Durable Object, queue or Workflow this stage deletes:
the fleet is frozen and is not deployed from `main` again (ADR 1310 decision 2). No release is cut
from `main` between the switch (below) and stage 70's first image.

### Files

`BlobStore` and `MediaStore` on S3 with the AWS SDK: one bucket per fleet (ADR 1310 decision 9), a
key prefix per client as `client-bindings.ts` gives today, credentials from the box's role, the
region a setting. Deletes go 1,000 keys a call. No signed links: media is served through the host
as now. There is no resizer, so originals are served, as on a Cloudflare install without Images.
Locally the bucket is MinIO.

### Rate limits

Counted in the process (ADR 1310 decision 20 keeps Code Mode's per-user limit; the rest are ADR
0091's).

- **One counter per limit, key and window** in a `Map`, swept each period. `limit()` keeps its
  signature (`RateLimitBinding`), so no caller changes.
- **The limits are declared once,** in a list in `packages/core` (name, limit, period), in place
  of the two `wrangler.jsonc` lists. The numbers are not changed.
- **Each limit is counted in the process that takes the calls it limits:** the request limits in
  `web`, `AUTOMATION_RATE_LIMIT` in `worker`. The runner's two limits that share the app's names
  are counted in `web`, since the runner's code runs there when a request calls it. A limit
  counted in more than one process is counted apart in each; step 9 lists any it finds.
- **Bounded memory.** The map holds at most a set number of keys (a setting); past it, the oldest
  window is dropped first. Under a flood of new addresses a limit may forget, which is the same
  failure as Cloudflare's per-location counts.
- **Why in the process.** One `web` process serves a fleet (ADR 1310 decision 11), so a count in
  it is the fleet's count, exact and free: no write per request. The limits are for floods and
  runaway agents, not quotas (ADR 0091), so losing the counts on a restart costs nothing that
  matters. A Postgres table would put a write on every limited request (media alone allows 1,200 a
  minute per address) into the same database every client's records are in, on a small box. If
  stage 70's switches ever run several `web` processes, each counts its own share; a limit that
  then needs to be shared moves to a table, and a flood limit at the edge is AWS WAF on CloudFront,
  stage 70's to choose.

### Leases, and what small Durable Objects become

A Durable Object gives two things: state kept by name, and one caller at a time. On Postgres those
are a row and a lock.

- **`CodeModeGate`** becomes a lease row in the client's schema (user, token, expiry). `acquire` is
  one statement: insert the lease, or replace it if it has expired, and return the token or
  nothing. No lock is held between statements. The lease's length and Code Mode's limits are
  today's (ADR 1310 decision 20).
- **The others** follow the same rule in their own stages: `AgentJob` and the builder chat in stage
  [72](72-assistant-on-aws.md); `IntegrationHost` and the gatekeepers' objects in stage
  [73](73-connections-on-aws.md). Where one needs "one at a time", it takes a Postgres advisory
  lock for its name inside its transaction.

### The MCP OAuth store

`OAUTH_KV` becomes a table in the client's schema: key, value, expiry, swept by a schedule. The
same library (`@cloudflare/workers-oauth-provider`) keeps running, given an object with the methods
of a key-value namespace it uses, over that table. Its one runtime import is satisfied by a small
stand-in module in the Node build, for that dependency only. It is read once per MCP request,
which reads the database anyway. Running the library on Node has not been tried; step 4 moves its
store while the app still runs on Workers, and step 7 runs it on Node. If it cannot run on Node,
the step stops and returns to the owner: a second OAuth server is a new security surface.

### Notices between processes

Something that happens in one process is sometimes wanted in another: a job enqueued by `web` for
`worker` (above), a turn's events for a socket another process holds (stage 72), a change on a
screen people are watching (stage [74](74-live-screens.md)).

- **It is Postgres `LISTEN` and `NOTIFY`,** behind a helper: `notify(channel, payload)` and
  `listen(channel, handler)`. Channels are per fleet database; a payload names the client by id.
- **A notice is a hint, never the data.** Postgres drops a notice nobody is listening for and
  limits its size (about 8,000 bytes), so the payload is an id, and the listener reads the truth
  from a table.
- **Each process holds one dedicated connection for listening** (ADR 1310 decision 16), outside
  the pool, re-opened and re-subscribed when it drops. After a reconnect each listener is told to
  catch up from its table.
- **A notice sent inside a transaction is delivered when it commits,** so nobody is told of a
  change that was rolled back.

### Extension source

`ExtensionWorkspace` today is one Durable Object holding an `@cloudflare/computer` workspace: a
filesystem and a git client on the object's storage, a repository per extension under
`/extensions/<id>/`. The same object's key-value storage holds what git does not: the source hash
of each commit, the last 200 builds by content hash, summaries of proposals, which packs were
ejected, a "changed since last commit" flag per extension, and the shipped packs' hashes. Git
mutations run one at a time by a promise chain in the object.

What the host asks of it is narrower than git. It commits a whole set of files with a message and
an author. It lists versions newest first. It reads the files at a version. It keeps one working
copy per extension. There are no branches, merges or remotes; nothing clones it; diffs are
computed in `packages/core`. Everything above it treats a commit id as an opaque string
(`core_extensions`, run history, proposals, the sandbox's ids).

**Versions as rows, in the client's schema** (ADR 1310 decision 15):

| Table | Holds |
| --- | --- |
| Versions | extension, version id, parent, message, author, time, the files as path to content hash |
| File contents | content hash, text (shared between versions) |
| Working copy | extension, path, text; and per extension: changed, ejected |
| Builds, summaries | by content hash and by (version, base), capped as today |

- **A version id** is a hash of the parent, the file hashes, the message, the author and the time.
- **One writer per extension:** a commit runs in a transaction that locks the extension's row,
  which replaces the promise chain and holds across processes.
- **Covered with no extra work:** the client's backup, export, move and erase. The workspace
  transfer of a client's move (`packages/db/src/workspace-transfer.ts`, the runner's
  `extensions/transfer.ts`) goes, since the rows move with the schema.
- **Nothing is carried** from the Durable Object: the frozen fleet keeps it, and the gym is
  installed again (ADR 1310 decision 8).
- **Eject and `extension.read`** return files as they do now.

### The sandbox, in this stage

Every pack runs through the sandbox, so the host cannot install a pack without something to run
its code. This stage puts the loader's three uses (a reused worker by stable id, a throwaway
worker, the type checker) behind a Sandbox port and adds the **local sandbox**: a child process on
the developer's machine (ADR 1310 decision 25). It is not a security boundary, and the entry
refuses to start with it unless the process says it is development or a test. The Lambda function
is stage [69](69-lambda-sandbox.md), the port's other implementation. Code Mode's script is passed
to the same port as data.

### Local development and tests

- **`docker compose`** starts stage 67's Postgres and MinIO. `pnpm dev` applies the migrations and
  starts the host with the role `all`, the local sandbox and Vite's dev server for the app, all on
  Node. `node scripts/postgres.mjs` keeps working for the tests and CI.
- **The tests run in Node** against real Postgres and MinIO (ADR 1310 decision 25). A test's
  environment comes from one helper in place of `cloudflare:test`, which gives the client's
  environment under test: a fresh schema per test file as today. No port is tested against a mock.
- **The Workers test pool** is removed from `packages/core`, `packages/db`, the app and the
  runner. What keeps it until its stage is listed in the pull request with the stage that removes
  it: the files of the parts stages 72 to 74 replace, and the gatekeepers (stage 73). The last of
  those stages deletes `packages/config/vitest.ts`'s Workers half.
- **End to end.** The Playwright suite's web server is the Node host on Postgres. Specs that need
  what this stage leaves out (models and mail, the assistant, connections and the fake providers,
  live screens) carry a tag naming the stage that brings it, and are skipped until then.

### Main between runtimes

The app either runs on Workers or on Node; `main` must never be between. So the build lands in two
parts.

- **Before the switch** (steps 1 to 6), each step lands on `main` alone, and the Workers keep
  serving `pnpm dev` and the suites. Steps 3 and 4 replace a Durable Object or a binding with rows
  in Postgres, which the Workers reach through Hyperdrive until the switch; that is the Node
  version running early, not a Cloudflare half. Steps 5 and 6 are modules with their own Node
  tests, wired in at the switch.
- **The switch** (steps 7 to 11) is built on one branch and reaches `main` as one pull request:
  the Node entries, the background work wired, files and limits, the local sandbox and the suites
  moved. Each step records its work on its line here as it is merged into the branch.

## Out of scope

- The Lambda sandbox for pack, extension and Code Mode code: stage [69](69-lambda-sandbox.md).
- The box, the image, CloudFront, the tofu module, `cos deploy`, `cos-operator`'s replacement,
  pool sizes and backups: stage [70](70-deploy-to-aws.md).
- Models, search by meaning and mail: stage [71](71-models-vectors-mail-on-aws.md).
- The assistant, its socket, `AgentJob`, the builder chat, voice, routine delivery's handler:
  stage [72](72-assistant-on-aws.md).
- Connections, the `connections` process, every gatekeeper, `IntegrationHost`, the fakes,
  `gatekeeperFetch` beyond "not configured": stage [73](73-connections-on-aws.md).
- Live screens: stage [74](74-live-screens.md).
- The builder's checks (`apps/checks`), a Fargate task per run (ADR 1310 decision 21): stage
  [69](69-lambda-sandbox.md).
- Video (Cloudflare Stream) and picture resizing.
- The cut-over, the gym installed again, and the removal of what is left of Cloudflare: stage
  [97](97-live-on-aws.md).
- Anything stage 67 did: the database, its call sites, sign-in's adapter, the registry.

## Acceptance criteria

1. No file in `apps/app`, `apps/runner`, `packages/core` or `packages/db` imports
   `cloudflare:workers`, `cloudflare:workflows` or `cloudflare:test`, except the files of the parts
   stages 72 to 74 replace, each listed with its stage; lint fails on a new one.
2. The host's code declares no Queue, Workflow, cron trigger, R2 bucket, KV namespace, Rate
   Limiting binding, Worker Loader, service binding or Hyperdrive; `apps/front`,
   `@cloudflare/vite-plugin`, `ExtensionWorkspace`, `CodeModeGate`, `ParkingLedger` and
   `HelloWorkflow` are gone.
3. `pnpm dev` on a clean machine with Docker gives a host where a person signs in, creates and
   edits records, uploads and views a picture, installs the shipped packs, calls a pack's tool and
   runs a Code Mode script.
4. A record change and its automation event commit together or not at all, and the run starts
   within seconds; with the `worker` stopped at the commit, the run starts when it comes back; with
   the notice lost, the minute tick starts it.
5. An automation that sleeps, and one that waits for an approval, each survive the `worker`
   process being killed and restarted, and run each step once.
6. A job that fails its retries is dead, shown to the operator, and runs nowhere.
7. With two `worker` processes, each schedule fires once per client and minute. A one-off wake-up
   fires once at its time, a second set with the same key replaces the first, and a cancelled one
   does not fire. A notice sent by one process is received by the other, and a listener whose
   connection was cut catches up.
8. On a host of many clients, a paused client's jobs wait and run once it is resumed; one client's
   failing jobs delay no other client's; erasing or exporting a client covers its jobs, runs,
   extension source, leases and OAuth rows; and no client's work is held anywhere but its schema.
9. The suites for files (on MinIO), rate limits, the lease and the OAuth store pass in Node.
10. An MCP client completes OAuth against the Node host and calls an operation; a second Code Mode
    script for the same user is refused while the first runs.
11. An extension is written, proposed, approved, rolled back and ejected on the Node host, and two
    commits to one extension from two processes run one after the other.
12. The entry refuses to start with the local sandbox outside development and tests.
13. On `SIGTERM` a process finishes what it holds within 30 seconds, and a job it was cut off from
    runs again once.
14. The suites of `packages/core`, `packages/db`, the app and the runner run in Node in CI; the
    files left on the Workers pool are listed in the pull request with their stage.
15. The end-to-end suite passes against the Node host in CI's full suite (nightly and before a
    release, ADR 1170), with the skipped specs tagged by the stage that brings them back.
16. `docs/architecture.md`, `CONTEXT.md` and `CONTRIBUTING.md` say what is now true; a new ADR
    records the processes, the jobs and how they are woken, the engine, extension source as rows
    and rate limits in the process; ADRs 0004, 0043, 0091, 0130, 0171, 0615 and 1230 get dated
    notes.

## Dependencies

Stage [67](67-postgres.md), built: Postgres, the client's schema, the unit of work and its lock, the
error mapper, the local Postgres. Stage [66](66-one-host-many-clients.md) as built, for the
client's environment and its entries. The owner's agreement on this spec. New packages: the AWS
SDK's S3 client, and a Node adapter for TanStack Start if step 1 needs one. Stages 69 to 74 need
this stage; stage 74 is the next one built (decision 12).

## Migrations and numbers

The build step that needs them claims a block in [`docs/parallel-work.md`](../parallel-work.md) for
the ADR and its migrations (block CS, migrations 1750 to 1769 and ADRs 1100 to 1109, is the AWS
stages' block). All in the client's schema: extension source (step 3), the Code Mode lease and the
OAuth store (step 4), jobs and schedule firings (step 5; the outbox table becomes the jobs table),
the engine's three tables (step 6). No table in the host's schema, and no table gains a client
column.

## Suggested build order

1. **Prove the app on Node.** Build the app without the Cloudflare plugin and serve one signed-in
   page and one operation from Node on the local Postgres, with whatever stand-ins it takes, on a
   branch that is not merged. Record what had to be stubbed and every Workers-only API found. If
   TanStack Start cannot be served from Node, stop and return to the owner.
2. **Tests on Node.** The Node test setup against real Postgres and the helper that gives a test
   its client's environment; `packages/core`'s and `packages/db`'s suites moved off the Workers
   pool. Part of criterion 14.
3. **Extension source as rows.** The tables, the workspace's methods over them, one writer per
   extension; `ExtensionWorkspace`, `@cloudflare/computer` and the workspace transfer deleted.
   Criterion 11.
4. **The Code Mode lease and the MCP OAuth store as rows.** `CodeModeGate` and `OAUTH_KV` deleted.
   Part of criteria 9 and 10.
5. **The queue.** Jobs, claims, retries, dead jobs, the schedule list and its firings, one-off
   wake-ups, and the notices helper, as a module with its Node suite. Not yet wired.
6. **The workflow engine.** The port and the engine, with its Node suite. Not yet wired.
7. **The switch: the Node entries.** The Node build and server, the roles, the runner in process,
   settings, shutdown, the pool, the caller's address, a client's own hostname; `pnpm dev` and
   `docker compose`. Deletes the plugin, the service binding, the runner's lazy main module,
   `apps/front` and the module-level `env`. Criteria 3 (sign-in and records), 12 (with step 10)
   and 13.
8. **The switch: background work wired.** Automation events as jobs in the change's batch,
   `AutomationWorkflow` on the engine, the schedules in `worker`, NOTIFY and the tick; Queues,
   Workflows, crons, fan-out, parking and the release's Workers build deleted. Criteria 4 to 8.
9. **The switch: files on S3 and rate limits in the process.** R2, `IMAGES` and the Rate Limiting
   bindings deleted. Criterion 9.
10. **The switch: the Sandbox port and the local sandbox.** The Worker Loader deleted. Criteria 3
    and 12.
11. **The switch: the app's and the runner's suites on Node,** the Workers config kept only for
    the parts stages 72 to 74 replace, and `wrangler.jsonc` deleted. Criteria 1, 2, 10 and 14.
    Steps 7 to 11 reach `main` together.
12. **End to end against the Node host,** in CI's full suite. Criterion 15.
13. **Docs and the ADR.** Criterion 16.

Steps 2 to 6 run side by side after step 1 (step 6 after step 5). Steps 9 and 10 run side by side
after step 7 on the switch branch.

## Decided by this spec, open to override

- **One image, a role per process, the runner called in process.** No internal network door.
  `connections` is named now and filled by stage 73.
- **The switch is one merge,** after the Postgres-only replacements have landed on their own.
- **A commit's NOTIFY wakes the `worker`, and the minute tick is the floor.** No wake-up table.
- **Our own engine for workflows,** on Cloudflare's step model, so `AutomationWorkflow`'s body
  keeps its shape.
- **An event is enqueued in the change's own batch; the outbox becomes the jobs table** (ADR 0171
  noted).
- **Dead jobs are rows, kept 30 days;** no dead-letter queue.
- **A refused client's work waits in its schema;** fan-out, parking and its ledger go.
- **Rate limits are counted in the process,** exact for one `web` process, with the numbers
  unchanged and declared once in `packages/core`. Why is under "Rate limits".
- **The Code Mode lease and the OAuth store are in the client's schema,** not the host's, so no
  table names a client.
- **The same OAuth library, on a Postgres store.**
- **Local files are MinIO, not a folder,** so the S3 code is what the tests run.
- **`apps/front`'s routing moves into the web process** in this stage.
- **The parts stages 72 to 74 replace stay in the tree, not run,** with their tests on a Workers
  config of their own until their stage.
- **No release is cut from `main`** between the switch and stage 70's first image.
- **The Node version** is the one the repository's `engines` names (24 or later).
- **No dashboard widget cache** in this stage; `dashboards/cache.ts` already runs without one.

## Questions for the owner

None open. The question of 2026-12-14 (the gap after the switch) is answered: decision 12
above.

## Status

Spec agreed (2026-12-14). Each build step changes its own line here (CONTRIBUTING.md, Working in parallel).

- **Step 1** — built — PR #918 — Prove the app on Node: TanStack Start serves the app from Node with no adapter; the stand-ins and every Workers-only API in `docs/research/host-on-node-spike.md` (the spike's code stays on the unmerged branch `aws/COS-86-spike`)

- **Step 2** — built — commit eb5cfb88b — Tests on Node: `defineNodeTestConfig` and `@composable-os/db/testing/env`; `packages/core` and `packages/db` run in Node (only `packages/db/test/client-bindings.test.ts` stays on the Workers pool until steps 8 and 9); `scripts/check-workers-runtime.mjs` keeps them off it

- **Step 3** — built — commit c4efd7c8a — Extension source as rows; `ExtensionWorkspace` deleted: `@composable-os/core/extension-source`, migration 1750 (`core_extension_*`), one writer per extension by a revision guard; `@cloudflare/computer` and the workspace transfer deleted; test and dev schemas get the migrations after the baseline

- **Step 4** — built — commit e91580cd3 — The Code Mode lease and the MCP OAuth store as rows; `CodeModeGate` and `OAUTH_KV` deleted: `@composable-os/core` `code-mode-lease` and `mcp-oauth-store`, migration 1756 (`core_code_mode_lease`, `core_oauth_kv`); a second Code Mode script for a user is refused as rate_limited

- **Step 5** — built — commit cb1af12f0 — The queue: jobs, schedules and firings, one-off wake-ups, the notices helper: `@composable-os/core/queue` and `@composable-os/db/notices`, migration 1755 (`core_jobs`, `core_schedule_firings`); not wired (step 8)

- **Step 6** — built — commit 38d79e64b — The workflow engine: `@composable-os/core/workflows` (the port, instances, steps, events and slices on the queue, a lease per instance), migration 1757 (`core_workflow_instances`, `core_workflow_steps`, `core_workflow_events`), with its Node suite; not wired (step 8)

- **Step 7** — built — commit ff4247999 — The switch: the Node entries, roles, the runner in process, `pnpm dev` on Node

- **Step 8** — built — commit 8cf3a8fd3 — The switch: background work wired; Queues, Workflows, crons, fan-out and parking deleted. Deviations: the release's Workers build and the fleet's queue and parking provisioning went in step 11 (commit f27992f8e); the minute tick skips draft scopes; the bookings e2e lost its replay of the outbox

- **Step 9** — built — commit 2c817d697 — The switch: files on S3 and rate limits in the process. Deviation: the local S3 is Versity Gateway (`node scripts/s3.mjs`), not MinIO

- **Step 10** — built — commit d978e6bdb — The switch: the Sandbox port and the local sandbox. Deviations: the local sandbox lives in `@composable-os/db/local-sandbox` (step 11 moved it there for the runner's suite); Worker Loader's deletion is stage 69 step 6

- **Step 11** — built — commit c07f3b08e — The switch: the app's and the runner's suites on Node; `wrangler.jsonc` deleted. The files left on the Workers pool are each app's `test/on-workers.ts`, with their stage, and the two-client suites; `scripts/check-workers-runtime.mjs` guards the app and the runner. Deviations: each app keeps a `wrangler.test.jsonc` for those files, from which `wrangler types` still makes `Env` until stage 97 step 4; BLOBS in those Workers suites is Miniflare's R2 (the S3 client needs DOMParser); a receipt's daily limit is counted again in one write after its row (the worker's jobs run at once)

- **Step 12** — built — commit 7503024da — End to end against the Node host, in the full suite: the
  suite's web server is the Node host as `pnpm dev` runs it (`node/dev.mjs` through
  `e2e/dev-server.mjs`, the default; the workerd crash watch deleted), given local development's
  stand-ins the Workers had (the fake integration and payment providers, the Turnstile test secret,
  a test environment). The full run locally: 282 passed, 9 skipped, 1 failed (i744's missing-field
  dialog, a list that did not open to a click under load: fixed, then passed alone three times);
  the 9 skipped are phone-only, desktop-only and walkthrough-mode tests, none waiting on a stage.
  Stage-tagged skips: none (stages 71 to 74 as merged bring back what the spec expected to skip);
  the convention for one is in CONTRIBUTING.md. MCP OAuth against the Node host:
  `connected-apps.spec.ts` (registration, consent, the PKCE exchange, an MCP call, revocation).
  Host fixes: a client that goes away mid-request is not logged (TanStack Start gets a 499 abort,
  the Node server's requests carry the client's signal); the builder's preview copy is rebuilt one
  at a time per client in a process, and a refresh replays the changes read once the copy is
  filled. Deviations: run locally, not in CI's nightly (nothing is pushed from here); four spec
  faults the full run found are fixed in the specs (places with Jobs installed, cooling-off's
  refunds left waiting, inbox's caret, i744's list)

- **Step 13** — built — commit 9a8e459b2 — Docs and the ADR: ADR 1311 (the processes, the jobs and what wakes them, the workflow engine, extension source as rows, rate limits in the process); dated notes on ADRs 0004, 0043, 0091, 0130, 0171, 0615 and 1230; `docs/architecture.md`, `CONTEXT.md` and `CONTRIBUTING.md` brought up to the Node host
