# Stage 68: The host on Node

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/architecture.md`](../architecture.md),
[`CONTEXT.md`](../../CONTEXT.md), ADRs [1101](../adr/1101-postgres-the-only-database.md),
[1100](../adr/1100-two-targets-cloudflare-and-aws.md),
[1180](../adr/1180-products-in-repositories-of-their-own.md),
[0004](../adr/0004-worker-topology.md), [0006](../adr/0006-dynamic-runtime-cloudflare-computer.md),
[0021](../adr/0021-mcp-surface.md), [0043](../adr/0043-extension-executor-and-stable-loader-ids.md),
[0091](../adr/0091-rate-limiting-binding.md), [0130](../adr/0130-automation-runtime.md),
[0171](../adr/0171-automation-events-outbox.md),
[0343](../adr/0343-personal-routines-on-the-automation-engine.md) and
[0615](../adr/0615-every-entry-decides-the-client.md); stages
[66](66-one-host-many-clients.md) (the client's environment, the crons' fan-out, parking) and
[67](67-postgres.md) (agreed: Postgres the only database); `apps/app/src/server.ts`, `start.ts`,
`server/entry.ts`, `server/operations.ts`, `server/runner.ts`, `server/mcp/handler.ts`,
`apps/app/vite.config.ts`, both `wrangler.jsonc` files, `apps/runner/src/index.ts`, `rpc.ts`,
`automations/workflow.ts`, `automations/dispatch.ts`, `automations/routine.ts`, `live.ts`,
`hello-workflow.ts`, `executor/code-gate.ts`, `extensions/workspace.ts`,
`packages/core/src/automations/events.ts` and `outbox.ts`, `packages/core/src/rate-limit.ts`,
`packages/db/src/client-entries.ts`, `client-parking.ts`, `client-bindings.ts`,
`client-draft.ts`, `packages/release/src/deploy.ts`, `fleet.ts` and `cloudflare.ts`.

Status: **spec proposed (revised 2026-12-08 for one database; first proposed 2026-11-26)**. Not
agreed: it is built only after the owner answers the questions at its end and agrees the spec.

> Revised 2026-12-08 ([ADR 1101](../adr/1101-postgres-the-only-database.md)). The proposal of
> 2026-11-26 was written for two databases and left Cloudflare's queues, crons and Workflows as
> they were. Postgres is now the only database on both targets (stage 67), so this spec no longer
> has a second dialect, a second migration set or a database port with a SQLite side; and the
> queues, schedules and workflows it builds in Postgres are the platform's own on **both**
> targets. On Cloudflare a cron tick or a wake-up message starts the work, the work and its state
> are in Postgres, Cloudflare Workflows are not used, and Cloudflare Queues carry wake-ups only.
> What of today's Cloudflare Queues, Workflows and crons moves is listed under "What moves off
> Cloudflare's queues and Workflows". The rest (the seam, Node entries, files, limits, leases,
> key-value, notices, extension source, the local sandbox) is the 2026-11-26 design, kept.

## Goal

The host runs as a Node server as well as on Workers, and its background work (automation
events, routine deliveries, scheduled jobs, automation runs that sleep or wait for an approval)
is the platform's own, kept in Postgres, the same code on both targets. The app and the runner's
work start from Node entries, and everything they need from the platform under them (files,
wake-ups, rate limits, small locks, key-value data, extension source, secrets) comes through one
seam with an implementation per target. Above the seam the code is the same on both targets. At
the end Cloudflare runs no Workflow and no queue but two wake-up queues, a developer runs the
host on Node with Postgres on their own machine, and the tests and the end-to-end suite run
against it. Nothing is deployed to AWS in this stage.

## What exists today (from the code)

Counted 2026-11-26 and checked again 2026-12-08 for queues, Workflows and crons. Stage 67, agreed
and to be built first, replaces D1 with Postgres reached through Hyperdrive: the database's call
sites (`createCrmDb(env.DB)`), the raw statements, sign-in's adapter, the registry as a schema and
a local Postgres for development and CI are its work, not this stage's.

- **Two Workers.** `apps/app` is TanStack Start built through `@cloudflare/vite-plugin`
  (`vite.config.ts`), with its own `fetch`, `queue` and `scheduled` (`src/server.ts`,
  `hostQueue` and `hostScheduled` in `src/server/entry.ts`). `apps/runner` is a
  `WorkerEntrypoint` (`src/index.ts`) with about 30 RPC methods (`RunnerRpc`, `src/rpc.ts`), a
  `queue` consumer and a `scheduled` handler that calls `minuteTick`.
- **The app calls the runner over a service binding** (`runner(env)`, `server/runner.ts`), from
  `operations.ts`, `integrations.ts`, `health.ts`, `updater.ts` and `system.ts`. Every method
  takes and returns plain data, with one exception: `gatekeeperFetch(vendor, request)` takes a
  `Request` and returns a `Response`. The interfaces behind it (`ExtensionHost`, `AutomationHost`,
  `IntegrationRuntime` in `packages/core`) name no stream, stub or byte array.
- **`cloudflare:workers` is imported by 31 non-test files in the two Workers' `src`** (112 across
  `apps`, `packages` and `products`). 14 of the 31 import the ambient `env`: twelve in the app
  (seven routes under `routes/api` and `routes/gatekeeper`, `server.ts`, `start.ts`,
  `call-operation.ts`, `session.public.ts`, `system.ts`, `assistant/routine-agents.ts`) and the
  runner's `index.ts`. The rest are classes the runtime constructs: Durable Objects, the Workflows,
  entrypoints and RPC targets.
- **The adapters** that turn bindings into what operations are given are in
  `apps/app/src/server/operations.ts` (`extensionHostFor`, `automationWiring`,
  `assistantThreadsFor`, `agentJobsFor`), `integrations.ts` (`blobStoreFor`) and `media.ts`
  (`mediaStoreFor`, `mediaResizerFor`). The runner reads the bucket directly in three places
  (`extensions/shipped-list.ts`, `integrations/runtime.ts`, `integrations/host.ts`).
- **Callers' addresses** are read from `cf-connecting-ip` (`server/http/api.ts`).
- **Queues** (each a Cloudflare Queue, declared in the two `wrangler.jsonc` files):
  - `cos-automation-events`: the app and the runner produce (`AUTOMATION_EVENTS`, through
    `queueEventSink`, `packages/core/src/automations/events.ts`), the runner consumes, at most 100
    messages or 5 seconds a batch, 5 retries, then `cos-automation-events-dlq`. It is fed after
    commit from an outbox row written with the change (`core_automation_outbox`, ADR 0171,
    `packages/core/src/automations/outbox.ts`), and the minute tick re-sends what is left.
  - `cos-routine-delivery`: the runner produces (`automations/routine.ts`), the app consumes, 10 a
    batch, 3 retries, then `cos-routine-delivery-dlq`. It exists because the runner cannot bind
    back to the app; it also carries a commit's live topics from the runner to the app's live room
    (`apps/runner/src/live.ts`, stage 83).
  - On a host of many clients (stage 66, `packages/db/src/client-entries.ts`): the fan-out queues
    `cos-app-fanout` and `cos-runner-fanout` (`CLIENT_FANOUT`, one message per active client per
    cron tick, one message an invocation, 3 retries), the parking queues `cos-app-parking` and
    `cos-runner-parking` (`CLIENT_PARKING`: a message for a client that is paused, moving or
    behind, re-sent with a growing delay for up to 7 days), the `ParkingLedger` Durable Object per
    client that counts and caps what is parked (`client-parking.ts`), and `consumeDeadLetters`,
    which logs what reaches a dead-letter queue.
  - Wrappers stamp the client on every message (`client-bindings.ts`, `client-env-names.ts`,
    `client-environment-build.ts`) and keep a builder's draft apart (`client-draft.ts`).
- **Schedules.** The app: `17 3 * * *` (maintenance) and `*/10 * * * *` (embeddings, the
  adjudicator, file deletion, agent jobs). The runner: `* * * * *`, about twenty independent
  steps in `minuteTick`, which takes the tick's time and reads the kill switch first. On a host of
  many clients each tick fans out through the fan-out queue.
- **One real workflow,** `AutomationWorkflow` (`automations/workflow.ts`, 306 lines), an instance
  per run, its id from the run's idempotency key. It uses `step.do` with a name and a retry policy
  (limit, delay, backoff, timeout), `step.sleep`, `step.waitForEvent` with a timeout, and
  `NonRetryableError` from `cloudflare:workflows`. Outside it the code calls `createBatch` (an
  existing id is ignored, which is what makes a run start once; `dispatch.ts`), `get(id)` and
  `sendEvent` (`dispatch.ts`) and `terminate` (`automations/host.ts`). `HelloWorkflow`
  (`hello-workflow.ts`, reached from `index.ts`) is the stage 0 smoke test. The client is put in
  the instance id and beside the params by stage 66's wrapper.
- **The deploy engine provisions them:** it creates queues by name and wires each consumer with
  its dead-letter queue (`packages/release/src/deploy.ts`, `cloudflare.ts`), adds a fleet's
  fan-out and parking queues (`fleet.ts`), writes each Workflow's deployed name into its binding
  and creates it (`ownWorkflows`, `putWorkflow`), and removes queue consumers before an uninstall.
- **Durable Object alarms** start other timed work: the assistant's idle compaction
  (`this.schedule`, `assistant/agent.ts`), `AgentJob`'s slices and reminder (`assistant/job.ts`),
  the live room (`server/live/room.ts`), the integration host's sync (`integrations/host.ts`) and
  the gatekeepers' own objects.
- **Files.** One bucket, `cos-blobs`, behind `BlobStore` (text: get, put, delete, list by prefix)
  and `MediaStore` (bytes with a type: put, get as a stream with its size, delete). Nothing is
  served by a signed link. Resizing is Cloudflare Images, and the code already runs without it.
- **Rate limits.** `RateLimitBinding` is `limit({ key })` returning `{ success }`
  (`packages/core/src/rate-limit.ts`). The app declares 18 in its `wrangler.jsonc` and the runner
  three, two of them the same counts as the app's. Each has a fixed limit and a period of 10 or
  60 seconds. They are approximate and per Cloudflare location.
- **Small Durable Objects.** `CodeModeGate` (one per user) holds one lease with an expiry: 28
  lines. `ExtensionWorkspace` is described under the model.
- **Key-value.** `OAUTH_KV` is the store of `@cloudflare/workers-oauth-provider` (clients,
  grants, hashed tokens), which wraps the app's fetch handler (`server/mcp/handler.ts`); its
  built file imports one thing from the runtime, `WorkerEntrypoint`. (`ROUTES` belonged to the
  stage 10 control plane, deleted by stage 92.)
- **Tests.** 52 of the app's 78 test files and 86 of the runner's 93 import `cloudflare:test` or
  `cloudflare:workers`. The end-to-end suite starts `vite dev` (`e2e/dev-server.mjs`), which runs
  both Workers and four development gatekeepers in the local Workers runtime.
- **Not anywhere:** a Node entry for the app or the runner, a queue, schedule or workflow that is
  not Cloudflare's, an S3 client, a `docker compose` file.

## Decided by the owner

On 2026-11-26 (the interview on a second target):

1. Two targets: Cloudflare, and AWS as Node in containers on ECS with RDS Postgres and S3. Not
   the Workers runtime on AWS, and no third-party Workers-compatible runtime.
2. Workflows, queues and schedules are stored in Postgres, behind the platform's own interfaces.
3. Files are in S3.
4. A schema per client in one Postgres database; no table gains a client column.
5. On Postgres, a unit of work is one transaction holding one lock for its client.
6. The whole host is wanted on AWS, in stages. This is the stage the others stand on.

On 2026-12-08 ([ADR 1101](../adr/1101-postgres-the-only-database.md)):

7. Postgres is the only database, on Cloudflare and on AWS (stage 67). There is one dialect and
   one set of migrations.
8. Queues, schedules and workflows are the platform's own, kept in Postgres, **on both targets.**
   On Cloudflare a cron tick or a wake-up message starts the work; the work and its state are in
   Postgres. Cloudflare Workflows are not used, and Cloudflare Queues carry wake-ups at most.
9. AWS goes to the front of the platform's work: stage 67, then this stage.
10. What stays Cloudflare's on that target: the sandbox (Worker Loader); the Durable Objects
    behind connections, the assistant and the extension workspace, with their own storage; files
    (R2), rate limits, key-value data and Vectorize until the stage that moves each. A Worker
    reaches Postgres through Hyperdrive.

## The design in one page

```
      Cloudflare target                               AWS target (this stage: local only)
 app Worker ──binding──► runner Worker          web process ◄── same image ──► worker process
   fetch · cron tick · wake-up queue              HTTP              a tick and a poller, in process
          │                                          │   the runner's methods, called in process
          ▼                                          ▼
 ┌──────────── the same code: operations, routes, automations, the jobs and the engine ─────────┐
 └───────────────────────────────────── the target seam ──────────────────────────────────────┘
   Postgres via Hyperdrive · R2 · a wake-up      Postgres via a pool · S3 · a wake-up table
   queue per Worker · Rate Limiting · Durable    · tables for limits, leases and key-value
   Objects · KV · Worker Loader                  · extension source · the sandbox (stage 69)

        a client's schema (both targets): its jobs, its schedule firings, its runs and their steps
```

- **A target** is one object the entry builds: the ports below, plus settings and secrets. Stage
  66's client environment is built from it. Nothing above the entry knows which target it is on.
- **Jobs, schedules and workflow runs are rows in the client's schema,** written through the
  client's `CrmDb` like any other write, on both targets (question 1). A small queue and a small
  workflow engine of our own run over them (question 3).
- **What differs by target is only what wakes the work:** on Cloudflare a cron trigger and one
  wake-up queue per Worker; on Node a minute tick and a poller in the `worker` process
  (question 2).
- **One image, two services on Node.** `web` answers HTTP. `worker` runs the tick, the poller and
  the engine. Both hold the runner's code and call it as a function.

## The model

### The target seam

A new package, `packages/platform`, holds the ports as plain TypeScript interfaces and imports
nothing from either runtime:

| Port | What it gives | Cloudflare | Node |
| --- | --- | --- | --- |
| Database | `CrmDb` for a client (stage 67) | Postgres through Hyperdrive | Postgres through a pool |
| `BlobStore`, `MediaStore` | as today | R2 | S3 |
| Jobs, schedules, workflows | enqueue in a batch, run what is due; the schedule list; create, get, send an event, terminate, `step` | the platform's own, in the client's schema | the same code |
| Wake-ups | "this client has work on this Worker, now or at a time" | a Cloudflare Queue per Worker, delayed sends | a table in the host's schema, polled |
| Rate limits | `RateLimitBinding` by name | the bindings | a table |
| Leases | acquire with an expiry, release | `CodeModeGate` | a row |
| Key-value | get, put with expiry, delete, list by prefix | KV | a table |
| Notices | tell every task something happened; listen | not needed (one object per name) | `NOTIFY` |
| Extension source | the workspace's methods | `ExtensionWorkspace` | tables (below) |
| Sandbox | run built modules with a host object | Worker Loader | stage 69 |
| Runner | `RunnerRpc` | the service binding | the same object, in process |
| Settings and secrets | named strings | `env` | the process environment |

- **The adapters move under the seam.** What `operations.ts`, `integrations.ts` and `media.ts`
  build from bindings today is built by the Cloudflare target, in a folder of each Worker that is
  the only place allowed to import `cloudflare:workers`. A lint rule enforces that, as stage 66's
  rule does for the ambient `env`. The runner's three direct uses of the bucket go through
  `BlobStore`.
- **The 14 files** that import the ambient `env` read the current request's environment, as stage
  66 makes them. On Node the entry sets it the same way (`AsyncLocalStorage`).
- **Stage 66's wrappers wrap the ports,** not the bindings, so keeping clients apart is written
  once for both targets. The wrappers for queues and Workflows go with them (below).
- **Classes the runtime constructs stay Cloudflare's.** A Durable Object class is a thin shell
  over a function that takes the target. The Node entry calls the same function. No Workflow
  class is left.
- **Ports for later stages** (models, vectors, mail, the assistant's threads, connections, video)
  are declared by their own stages. Until then the Node target leaves them out, and the
  operations that need them answer "not configured", as they do today when a binding is missing.

### The database on Node, and the caller's address

Stage 67 gives the Postgres handle and moves every call site, raw statement and sign-in to it on
Cloudflare. This stage adds only what Node needs:

- **The Database port on Node** opens `pg` connections from a pool in each process, in place of
  Hyperdrive, and hands each entry the client's `CrmDb` as stage 67's client environment does.
  How large the pool is, and whether a pooler sits in front on AWS, is stage 70's.
- **Sign-in** is better-auth on stage 67's adapter on both targets. Sessions made on one target
  are not expected to work on the other.
- **The caller's address** comes from one function of the target: `cf-connecting-ip` on
  Cloudflare; on Node the address the load balancer forwards, trusted only from the balancer.
  Which header that is, and how many proxies to trust, is a setting stage 70 fills.

### One image, two services

- **Why not two servers with a network call between them.** The service binding exists because
  Workers have a size budget and the loader belongs to one Worker (ADR 0004). A Node process has
  neither constraint. Calling the runner as a function removes a hop, a second deploy and an
  internal door to secure. `gatekeeperFetch`'s `Request` and `Response` pass as they are.
- **Why not one process.** The minute tick, batch dispatch and workflow steps would share one
  thread with page requests, and every deploy would stop running jobs. `worker` is scaled and
  restarted apart from `web`.
- **Roles.** The entry takes `web`, `worker` or `all`. Local development and the tests use `all`.
- **The web process** serves the app's existing `fetch` handler through a standard adapter from
  Node's HTTP server to `Request` and `Response`. `waitUntil` becomes a set of promises the
  process waits for on `SIGTERM`. The assistant's socket path answers 404 until stage 72.
- **Building the app for Node.** The Vite config gains a second mode without the Cloudflare
  plugin, producing a Node server bundle; the runner's text modules (the SDK bundle, the checker,
  the shipped packs) are bundled as text, as `scripts/build.mjs` does today. How TanStack Start's
  Node output is produced and served has not been tried on this app: step 1 is that trial.
- **Shutdown.** On `SIGTERM` a process stops taking work, finishes what it holds for up to 30
  seconds and exits. Work cut off is taken again by the poller once its claim lapses.

### Jobs and schedules, on both targets

One small queue of our own, over tables in each client's schema (questions 1 and 3), the same
code on Cloudflare and on Node.

- **A job** is a row: id, kind (`automation-event`, `routine-delivery`, `live-topics`, a workflow
  slice), payload, the Worker that runs it (`app` or `runner`), when it is due, attempts, a claim
  with an expiry, and a state (waiting, done, dead). A kind declares its retry limit and delay,
  and how many are handed over at once, so the two queues keep their rules: 100 at once, 5
  retries and 10 seconds for automation events; 10 at once, 3 retries and 30 seconds for routine
  delivery.
- **Enqueueing is part of the change's own batch.** A handler's events are inserted as jobs in the
  same transaction as the records they describe, so a job exists if and only if the change
  committed. The outbox of ADR 0171 becomes the jobs table itself: there is nothing to re-send
  after commit, and `deliverOutbox` becomes "wake this client" (ADR 0171 is amended).
- **Running what is due** is one function, `runDue(client, worker, budget)`: in the client's
  scope it claims due jobs of that Worker's kinds (a short batch that sets the claim and its
  expiry), hands each kind its share with `ack` and `retry` on each and on the whole, so today's
  consumers keep their shape, and records the outcome. It stops when nothing is due or the budget
  is spent, and wakes itself again if work is left. A claim whose expiry passes (a process or an
  invocation that died) is claimed again; consumers already tolerate a repeat.
- **Under the client's lock.** Claims and outcomes are writes through the client's `CrmDb`, so
  they take the client's lock like any write (stage 67); each is one short statement. Nothing
  holds the lock while a job runs.
- **A job that fails its retries is dead:** kept as a row with its last error, counted, shown to
  the operator, and dropped after 30 days. Dead-letter queues go.
- **A paused, moving or behind client's work waits in its schema.** Its wake-ups are refused at
  the entry as today and dropped; its jobs run at the first tick after it is served again.
  Parking goes.
- **Schedules** are one list in code (name, cron expression in UTC, Worker, handler), replacing the
  three cron strings: maintenance, the ten-minute jobs and the minute tick's twenty steps keep
  their times. Each minute, for each client served, the tick fires what is due, once: a firing is
  a row keyed by schedule and minute, inserted before the handler runs, so a repeated tick or a
  second process does not run it twice. The kill switch is read first, as today.
- **Erase, export and a client's move** reach jobs and runs as they reach any table in the
  client's schema. The two places that read the outbox today (`outbox.ts`,
  `records/erase-stores.ts`) read the jobs table.

### What wakes the work

The jobs are the same on both targets; only the wake-up differs (question 2).

**On Cloudflare:**

- **One wake-up queue per Worker,** `cos-app-wake` and `cos-runner-wake`, which take the place of
  stage 66's fan-out queues and keep their consumer settings (one message an invocation, so one
  client's work never shares an invocation with another's). A message is
  `{ client, worker }`, stamped by stage 66's wrapper; it carries no work.
- **After a commit that enqueued jobs,** the Worker that committed sends one wake-up for the Worker
  that runs them, as `deliverOutbox` sends today. The runner can wake the app this way, which is
  how routine deliveries and live topics still reach the app without a binding back.
- **A job due later** (a retry delay, a workflow's sleep, a wait's timeout) sends a delayed
  wake-up when it is due within the next minute; later ones wait for the tick.
- **The cron triggers stay** as each Worker's tick: the runner's every minute and the app's two.
  On a host of many clients the tick sends one wake-up per client served, as the fan-out does
  today; on a single-client deployment it runs `runDue` itself. Each wake-up's consumer runs the
  schedules due for that client and then `runDue`. A lost wake-up costs at most a minute.
- **Through Hyperdrive,** which pools connections between transactions, nothing relies on a
  session: claims use the batch, and the engine's lock is a transaction's (`pg_advisory_xact_lock`).
- **Within a Worker invocation's limits.** A slice of work keeps to a time budget below the queue
  consumer's limit, then wakes itself again. Step 3 records the limits it was built against.

**On Node:**

- **The `worker` process runs a minute tick and a poller.** The tick does what the cron triggers
  do. The poller reads the host's wake-up table (client, Worker, due time; no payload) every
  second, claiming rows with `FOR UPDATE SKIP LOCKED`, and calls `runDue`. A commit's wake-up is
  a row in that table, written after commit. With several `worker` processes, each client's
  wake-up is taken by one.
- **The wake-up table is the one place outside the registry that names a client,** by id only, as
  a wake-up message on Cloudflare does.

**One-off wake-ups.** Besides repeating schedules, the jobs port offers "call this handler for
this client at this time, with this small payload": set, replace by key, cancel. On Node it is a
job with a due time and a key that makes a second set replace the first; it fires at least once,
at or after its time, within the poller's interval. It is what the assistant's idle alarm (stage
[72](72-assistant-on-aws.md)) and a connection host's alarms (stage
[73](73-connections-on-aws.md)) use on Node. On Cloudflare those stay their Durable Objects' own
alarms (ADR 1101), so the callers are the same code over two implementations.

### Workflows

A small engine of our own, over three tables in the client's schema, driven by jobs.

- **Why not a library.** `AutomationWorkflow`'s body is written against Cloudflare's model: `run`
  is replayed from the top, and each named step's result is stored and returned on replay.
  Keeping that model keeps the body. The engine must run inside a Worker invocation woken by a
  message as well as in a Node process, which rules out a library that expects a process of its
  own: DBOS Transact (its own registration and system tables, and a resident process for
  recovery), and Temporal, Restate and Inngest, which each add a server to run. The engine needed
  is small because only three primitives are used.
- **The port** is the subset the code uses: `create` and `createBatch` with caller-chosen ids (an
  existing id is ignored), `get(id)` with `status`, `sendEvent` and `terminate`, and a `step`
  with `do(name, config, fn)`, `sleep(name, duration)` and `waitForEvent(name, { type, timeout })`,
  and a `NonRetryableError` of its own. `AutomationWorkflow.run` is rewritten against the port's
  `step`, and `createBatch` is part of the change's batch, as jobs are.
- **The engine.** An instance row (id, class, params, status, result). A step row per instance
  and name (result, attempts, wake time). An event row per instance and type. A slice is a job:
  it takes a transaction-scoped lock for the instance, replays `run`, returning stored results,
  until a step has to run, sleep or wait. A sleep or wait stores its wake time, ends the slice
  and enqueues the next with that due time. `sendEvent` stores the event and enqueues a slice. An
  event that arrives before its wait is kept for it. A step that fails is retried by its policy;
  a non-retryable error ends the run.
- **One suite proves it on both targets.** The port's tests (a step runs once, a retry, a sleep
  that outlives a restart, an event before and after the wait, a timeout, a duplicate id,
  terminate) run in the local Workers runtime through Hyperdrive's local connection and in Node,
  against the same Postgres.

### What moves off Cloudflare's queues and Workflows

| Today | After this stage |
| --- | --- |
| `AUTOMATION_WORKFLOW` (`cos-automation`) and `AutomationWorkflow extends WorkflowEntrypoint` (`apps/runner/wrangler.jsonc`, `automations/workflow.ts`) | The engine; `AutomationWorkflow` a plain class on the port's `step` |
| `HELLO_WORKFLOW` (`cos-hello`, `hello-workflow.ts`, `index.ts`) | Deleted |
| `createBatch`, `get`, `sendEvent` (`automations/dispatch.ts`), `terminate` (`automations/host.ts`) | The engine's port, same calls |
| `cos-automation-events` and its dead-letter queue; `queueEventSink` (`packages/core/src/automations/events.ts`) and the producers in `server/operations.ts`, `server/purge.ts`, `automations/run.ts`, `executor/host.ts`, `integrations/payments.ts`, `index.ts` | Jobs of kind `automation-event`, inserted in the change's batch; the outbox table becomes the jobs table |
| `cos-routine-delivery` and its dead-letter queue (`automations/routine.ts`, `live.ts`, `hostQueue` in `server/entry.ts`) | Jobs of kinds `routine-delivery` and `live-topics` for the app, and a wake-up of the app |
| `cos-app-fanout`, `cos-runner-fanout` (`CLIENT_FANOUT`, `client-entries.ts`) | `cos-app-wake`, `cos-runner-wake`: the cron's per-client wake-up and the commit's |
| `cos-app-parking`, `cos-runner-parking`, `CLIENT_PARKING`, `ParkingLedger` (`client-parking.ts`), `consumeDeadLetters` | Deleted: a refused client's work waits in its schema; dead jobs are rows |
| The crons `* * * * *` (runner), `17 3 * * *` and `*/10 * * * *` (app) | Kept as ticks; what runs is the schedule list, fired once per client and minute |
| Queue and Workflow wrappers (`client-bindings.ts`, `client-draft.ts`, `client-env-names.ts`, `client-environment-build.ts`) | The wake-up wrapper only; a builder's draft has its own jobs in its own schema (stage 67's `d_<draft id>`) |
| The deploy engine's queues, consumers and Workflows (`packages/release/src/deploy.ts`, `fleet.ts`, `cloudflare.ts`, `testing/fixture-release.ts`) | Two wake-up queues per deployment; no Workflow; an install removes the queues and Workflows an older release made |
| `WorkflowEntrypoint` among the entry classes of `scripts/check-module-env.mjs` | Removed |

**What does not move:** the Durable Objects' own alarms (the assistant, `AgentJob`, the live room,
the integration host, the gatekeepers), which ADR 1101 leaves on Cloudflare until stages 72 and 73.

**Runs in flight at the switch** are not carried: no client is live, and the first gym's host is
installed again on the fleet after stage 67 (ADR 1101). A release with this stage removes the old
Queues and Workflows from a deployment it upgrades.

### Files

`BlobStore` and `MediaStore` on S3 with the AWS SDK: one bucket per deployment, keys as today,
credentials from the task's role, the region a setting. Deletes go 1,000 keys a call. No signed
links: media is served through the host as now. There is no resizer on Node in this stage, so
originals are served, as on a Cloudflare install without Images. Locally the bucket is MinIO.

### Rate limits

On Cloudflare the Rate Limiting bindings stay (ADR 1101; question 4). On Node:

One table in the host's schema: limit name, key, window start, count. `limit()` is one upsert
that adds one and returns the count. The minute tick deletes old windows.

- **The limits are declared once,** in a list in `packages/core` (name, limit, period). A test
  fails when either `wrangler.jsonc` disagrees with it.
- **These counts are exact and host-wide,** where Cloudflare's are approximate and per location.
  A limit can therefore bite sooner on AWS. The numbers are not changed in this stage.
- **Cost.** Every limited request writes one row. Step 7 measures the busiest (media, 1,200 a
  minute per address). If it matters, flood-only limits move to a count per process; the
  alternative, a Redis, is a new piece of infrastructure and is not proposed.

### Leases, and what small Durable Objects become

A Durable Object gives two things: state kept by name, and one caller at a time. On Postgres
those are a row and a lock.

- **`CodeModeGate`** becomes the Leases port; on Cloudflare it stays the object (question 4). On
  Node, `acquire` is one statement: insert the lease, or replace it if it has expired, and return
  the token or nothing. No lock is held between statements.
- **The others** follow the same rule in their own stages: `AgentJob` in stage
  [72](72-assistant-on-aws.md); `WebhookEndpoint`, `PaymentsEvents`, `TextEvents`,
  `IntegrationHost` and the gatekeepers' own objects in stage [73](73-connections-on-aws.md).
  Where one needs "one at a time", it takes a Postgres advisory lock for its name inside its
  transaction.

### Key-value

On Node, a table in the host's schema: key, value, expiry. A sweep deletes expired rows. On
Cloudflare, KV stays (question 4).

- **`OAUTH_KV`.** The same OAuth library runs on both targets, given an object with the methods
  of a key-value namespace it uses, over that table. Its one runtime import is satisfied by a
  small stand-in module in the Node build, for that dependency only. Running it on Node has not
  been tried; step 7 does, and if it fails the fallback is a second OAuth server for Node, which
  returns to the owner because it doubles a security surface.

### Notices between tasks

More than one Node task runs at once (two services, and each may have several tasks), so
something that happens in one task is sometimes wanted in another: a turn's events for a socket
another task holds (stage 72), a change on a screen people are watching (stage
[74](74-live-screens.md)). The Notices port is the one way to do that.

- **It is Postgres `LISTEN` and `NOTIFY`,** behind a helper in `packages/platform` (the port)
  with the Postgres implementation beside the Node target's other adapters: `notify(channel,
  payload)` and `listen(channel, handler)`. Channels are named per client by stage 66's wrapper.
- **A notice is a hint, never the data.** Postgres drops a notice nobody is listening for and
  limits its size (about 8,000 bytes), so the payload is an id or a sequence number, and the
  listener reads the truth from a table. Stages 72 and 74 each keep that table.
- **Each task holds one dedicated connection for listening,** outside the pool, re-opened and
  re-subscribed when it drops. After a reconnect a listener is told to catch up from its table.
  A pooler in transaction mode cannot carry `LISTEN`; stage 70 must give this connection a
  direct route to the database.
- **A notice sent inside a transaction is delivered when it commits,** which is the behaviour
  wanted: nobody is told of a change that was rolled back.
- **On Cloudflare the port is not needed** for those uses, since one object per name already
  holds every connection for it. Stage 74 says what it uses there.

### Extension source

`ExtensionWorkspace` today is one Durable Object holding an `@cloudflare/computer` workspace: a
filesystem and a git client on the object's storage, a repository per extension under
`/extensions/<id>/`. The same object's key-value storage holds what git does not: the source
hash of each commit, the last 200 builds by content hash, summaries of proposals, which packs
were ejected, a "changed since last commit" flag per extension, and the shipped packs' hashes.
Git mutations are run one at a time by a promise chain in the object.

What the host asks of it is narrower than git. It commits a whole set of files with a message
and an author. It lists versions newest first. It reads the files at a version. It keeps one
working copy per extension. There are no branches, merges or remotes; nothing clones it; diffs
are computed in `packages/core`. Everything above it treats a commit id as an opaque string
(`core_extensions`, run history, proposals, the sandbox's ids).

**The design: versions as rows, in the client's schema.**

| Table | Holds |
| --- | --- |
| Versions | extension, version id, parent, message, author, time, the files as path to content hash |
| File contents | content hash, text (shared between versions) |
| Working copy | extension, path, text; and per extension: changed, ejected |
| Builds, summaries | by content hash and by (version, base), capped as today |

- **A version id** is a hash of the parent, the file hashes, the message, the author and the
  time. Imported history keeps the ids it came with.
- **One writer per extension:** a commit runs in a transaction that locks the extension's row,
  which replaces the promise chain and holds across processes.
- **Why rows.** Extension source is the client's data. In the client's schema it is covered by
  the client's backup, export, move and erase with no extra work. It needs no volume to mount
  and no filesystem emulation, and "one writer" is a database lock.
- **What is given up.** It is not a git repository. On Cloudflare it is not one anyone can reach
  either: it lives inside a Durable Object. Eject and `extension.read` return files as they do
  now.
- **The alternative** is real git: the same library over a filesystem adapter backed by Postgres
  or S3, or bare repositories on a shared volume (EFS) with the `git` binary. It keeps git's own
  ids and format. It costs a filesystem to emulate or mount, locking across tasks, and a store
  that export and erase must each learn about.
- **Cloudflare keeps the Durable Object** (ADR 1101). With one migration set the tables exist on
  Cloudflare too, and stay empty there. Moving Cloudflare onto rows is not proposed.

### The sandbox, in this stage

Every pack runs through the loader, so the host cannot install a pack without something to run
its code. This stage puts the loader's three uses (a reused worker by stable id, a throwaway
worker, the type checker) behind the Sandbox port and adds a **local sandbox**: a child process
on the developer's machine. It is not a security boundary, and the Node entry refuses to start
with it unless the process says it is development or a test. The real one is stage
[69](69-lambda-sandbox.md).

### Local development and tests

- **`docker compose`** starts MinIO beside stage 67's local Postgres. `pnpm dev:node` applies the
  migrations and starts the host with the role `all` and the local sandbox. `pnpm dev` is
  unchanged, and runs the same jobs and engine on the same Postgres.
- **The ports' suites run on both targets:** in the local Workers runtime against the Cloudflare
  adapters, and in Node against real Postgres and MinIO. No port is tested against a mock. The
  jobs and the engine have one suite, run on both.
- **A test's environment comes from one helper** in place of `cloudflare:test`, which gives the
  target under test. The app's and the runner's suites move to it file by file. A file that
  tests a Cloudflare adapter or a class the runtime constructs stays on Workers only, with a line
  saying why. How many can move is not known until step 10 has moved the first twenty.
- **Seeding.** Tests that seed with raw statements are stage 67's concern; this stage uses what
  it provides.
- **End to end.** The Playwright suite gains a target setting. With it, the web server is the
  Node host on Postgres, with the fake payment, webhook, accounting and booking providers left
  out until stage 73, so specs that need them are skipped by tag on that target.

## Out of scope

- The real sandbox for pack and extension code: stage [69](69-lambda-sandbox.md).
- Deploying to AWS: the container image, the OpenTofu module, `cos deploy`, the registry on AWS,
  connection pooling, secrets from AWS's stores: stage [70](70-deploy-to-aws.md).
- Models, search by meaning and mail: stage [71](71-models-vectors-mail-on-aws.md).
- The assistant, its socket, `AgentJob`, voice: stage [72](72-assistant-on-aws.md).
- Connections and every gatekeeper, `IntegrationHost`, `gatekeeperFetch` beyond a 404: stage
  [73](73-connections-on-aws.md).
- Live screens on Node: stage [74](74-live-screens.md).
- Video (Cloudflare Stream) and picture resizing on AWS.
- Moving the Durable Objects ADR 1101 leaves on Cloudflare (connections, the assistant, the
  extension workspace) off Durable Objects on that target.
- Anything stage 67 does: the database, its call sites, sign-in's adapter, the registry as a
  schema, Hyperdrive.

## Acceptance criteria

1. On Cloudflare, a deployment of this stage has no Workflow and no queue but `cos-app-wake` and
   `cos-runner-wake`; every existing test passes, and automations (including one that sleeps and
   one that waits for an approval), routine deliveries, live topics from the runner and every
   schedule work on a real fleet and a real single install.
2. No file outside the two Workers' Cloudflare folders imports `cloudflare:workers` or
   `cloudflare:workflows`, and lint fails on a new one.
3. `pnpm dev:node` on a clean machine with Docker gives a host where a person signs in, creates
   and edits records, uploads and views a picture, installs the shipped packs and calls a pack's
   tool.
4. On both targets a record change and its automation event commit together or not at all, and
   the run starts and finishes; with the wake-up lost, the minute tick starts it.
5. An automation that sleeps, and one that waits for an approval, each survive the `worker`
   process being killed and restarted on Node, and a redeploy on Cloudflare, and run each step
   once.
6. A job that fails its retries is dead, shown to the operator, and runs nowhere.
7. With two `worker` processes, and with a tick's wake-up delivered twice on Cloudflare, each
   schedule fires once per client and minute. A one-off wake-up set for a client fires once at
   its time, a second set with the same key replaces the first, and a cancelled one does not
   fire. A notice sent by one Node process is received by the other, and a listener whose
   connection was cut catches up.
8. The engine's suite passes in the local Workers runtime and in Node.
9. On a host of many clients, a paused client's jobs wait and run once it is resumed; one client's
   failing jobs delay no other client's; erasing or exporting a client covers its jobs and runs,
   and no client's work is held anywhere but its schema and a wake-up.
10. The suites for files, rate limits, leases, key-value and one-off wake-ups pass on both
    targets.
11. An MCP client completes OAuth against the Node host and calls an operation.
12. An extension is written, proposed, approved, rolled back and ejected on the Node host, and
    its versions list reads the same as on Cloudflare for the same steps.
13. The Node entry refuses to start with the local sandbox outside development and tests.
14. The suites of the app and the runner that moved to the helper pass on both targets in CI,
    and the list of files left on Workers only is in the pull request with a reason each.
15. The end-to-end suite passes against the Node host in CI's full suite (nightly and before a
    release, ADR 1170).
16. `docs/architecture.md`, `CONTEXT.md` and `CONTRIBUTING.md` say what is now true; a new ADR
    records the seam, the jobs, the wake-ups, the engine and extension source as rows; ADRs 0130,
    0171 and 0615 get dated notes.

## Dependencies

Stage [67](67-postgres.md), built and switched: Postgres, Hyperdrive, the client's schema, the
unit of work and its lock, the error mapper, a local Postgres. Stage
[66](66-one-host-many-clients.md) as built, for the client's environment and its entries. New
packages: the AWS SDK's S3 client; a cron expression parser if none is in the tree.

## Migrations and numbers

The build step that needs them claims a block in [`docs/parallel-work.md`](../parallel-work.md)
for the ADR and its migrations (block CS, migrations 1750 to 1769 and ADRs 1100 to 1109, is the
AWS stages' block). In the client's schema: jobs, schedule firings, the engine's three
tables (step 3 and 4; the outbox table becomes the jobs table), extension source (step 8). In the
host's schema: the wake-up table, limits, leases and key-value (steps 6 and 7). One migration
set: no table is written for one target only.

## Suggested build order

1. **Prove the app on Node.** Build the app without the Cloudflare plugin and serve one signed-in
   page and one operation from Node on stage 67's Postgres, with whatever stand-ins it takes.
   Record what had to be stubbed and every Workers-only API found above the seam. If TanStack
   Start cannot be built both ways from one source, stop and return to the owner.
2. **The seam.** `packages/platform`, the Cloudflare adapters moved under it, the lint rule.
   Criterion 2.
3. **Jobs, schedules and wake-ups, on Cloudflare.** The jobs tables, `runDue`, the schedule list,
   the wake-up queues; automation events, routine deliveries and live topics as jobs; the
   outbox as the jobs table; fan-out, parking and the dead-letter queues removed, and the deploy
   engine with them. Criteria 4, 6, 7 and 9 on Cloudflare.
4. **The workflow engine, on Cloudflare.** The port and the engine; `AutomationWorkflow` on it;
   `HelloWorkflow` deleted; Workflows removed from the deploy engine. Criteria 1, 5 and 8 on
   Cloudflare.
5. **The Node entries:** the HTTP server, the runner in process, roles, settings, shutdown; the
   database pool and the caller's address.
6. **Wake-ups on Node:** the tick, the poller and the wake-up table; one-off wake-ups; notices.
   Criteria 4 to 9 on Node.
7. **Files, rate limits, leases, key-value and MCP's OAuth.** Criteria 10 and 11.
8. **Extension source as rows.** Criterion 12.
9. **The Sandbox port and the local sandbox.** Criteria 3 and 13.
10. **Local development and the test helper;** the app's and runner's suites moved. Criterion 14.
11. **End to end against the Node host,** in CI's full suite. Criterion 15.
12. Docs and the ADR. Criterion 16.

Steps 3 and 4 (Cloudflare) and step 5 (Node) run side by side after step 2 (question 5). Steps
7, 8 and 9 run side by side after step 5.

## Decided by this spec, open to override

- **One image, two services on Node, the runner called in process.** No internal network door.
- **Our own engine for workflows,** on Cloudflare's step model so `AutomationWorkflow`'s body
  keeps its shape.
- **An event is enqueued in the change's own batch; the outbox becomes the jobs table** (ADR 0171
  amended).
- **Dead jobs are rows, kept 30 days;** no dead-letter queue.
- **A refused client's work waits in its schema;** parking and its ledger go.
- **The cron triggers stay as ticks;** the schedule list decides what runs, once per client and
  minute.
- **Durable Objects' own alarms stay on Cloudflare;** one-off wake-ups on Node are jobs.
- **Rate limits in a Postgres table on Node, exact and host-wide,** with the numbers unchanged.
- **The same OAuth library on both targets.**
- **Ports are declared in `packages/platform`;** only a Worker's Cloudflare folder may import the
  runtime.
- **Local files are MinIO, not a folder,** so the S3 code is what the tests run.
- **The Node version** is the one the repository's `engines` names (24 or later), not 22 as the
  interview said: the repository already refuses anything older.
- **No dashboard widget cache on Node** in this stage; `dashboards/cache.ts` already runs
  without one.

## Questions for the owner

1. **Where does a client's queued work and its workflow runs live: in its own schema, or in
   shared tables of the host's?**
   - (a) In the client's schema, written through its `CrmDb` like any record. A wake-up names the
     client by id and carries nothing else.
   - (b) In the host's schema, one set of tables for every client with the client in each row, as
     a job library such as pg-boss keeps them.
   **Recommended: (a).** An automation event and a run's params hold the client's records; in its
   schema, erase, export, a move to a database server of its own and the builder's draft cover
   them with no extra work (erase already reads the outbox there), a paused client's work simply
   waits (parking and its ledger go), and ADR 1101's rule that no table gains a client column
   holds. The cost: claims take the client's lock, and nothing can read every client's queue in
   one query, so the tick visits each client, as the fan-out does today.
2. **What wakes the work on Cloudflare?**
   - (a) A wake-up queue per Worker, plus the cron ticks: after a commit the Worker sends "client
     X has work", and the tick catches anything lost.
   - (b) The cron ticks only: no Cloudflare Queue at all.
   - (c) The Worker that committed runs the jobs itself after answering (`waitUntil`), with the
     tick behind it.
   **Recommended: (a).** It keeps today's seconds between a change and its automation and stage
   66's rule of one client per invocation, and the queue carries an id, never the work, which is
   what ADR 1101 allows. (b) makes every automation, routine delivery and live topic from the
   runner wait up to a minute, and a tick on a host of many clients would run them all in one
   invocation. (c) puts the runner's work inside the app's request and its limits.
3. **Our own small queue, or pg-boss?**
   - (a) Our own: a jobs table, the claim, retries, dead jobs and once-per-minute firings, a few
     hundred lines we write and test, run by a Node poller and by a Worker woken by a message.
   - (b) pg-boss, the common Postgres job library for Node.
   **Recommended: (a).** pg-boss keeps one shared schema of its own (so it cannot sit in a
   client's schema, question 1), creates and migrates its tables itself outside `packages/db`,
   and expects a process that stays up for its maintenance and cron, not a Worker woken for one
   client; it would serve Node only, and Cloudflare would need a second queue, which is what ADR
   1101's decision 4 removes. Its solved problems (claiming, a dead process's job, retries, one
   firing per tick) are each a statement and a test here.
4. **Rate limits, the Code Mode lease and the MCP OAuth store on Cloudflare: Postgres too, or
   stay Cloudflare's?** ADR 1101 keeps rate limits and key-value data Cloudflare's "until the
   stage that moves each"; this stage builds the Postgres versions for Node.
   - (a) All three stay Cloudflare's (Rate Limiting bindings, `CodeModeGate`, `OAUTH_KV`); two
     implementations each, both tested.
   - (b) All three on Postgres on both targets: one implementation each, but every limited
     request on Cloudflare becomes a write across the network (the busiest, media, is 1,200 a
     minute per address).
   - (c) Rate limits stay Cloudflare's; the lease and the OAuth store move to Postgres on both.
   **Recommended: (c).** Fewer of the host's parts are Cloudflare's, as the owner wants, where it
   costs nothing that matters: the lease is taken once per Code Mode script and the OAuth store
   is read once per MCP request, which reads the database anyway. Rate limits are on every
   request, are free and local on Cloudflare, and differ on purpose (approximate per location
   there, exact on AWS).
5. **Is the move of Cloudflare's queues and Workflows built beside the Node host, or after it?**
   - (a) Beside it: steps 3 and 4 (Cloudflare) in parallel with steps 5 on (Node), as the build
     order says.
   - (b) After it: the Node host first, Cloudflare keeps Queues and Workflows until the end of the
     stage.
   **Recommended: (a).** The jobs and the engine are needed by Node anyway, a deployed Cloudflare
   host proves them under real use before AWS carries a client, and every stage after this one
   is written for one path. The cost is two lanes at once, and Cloudflare's background work
   changing soon after stage 67's switch. Say (b) if only one lane can be staffed and the first
   AWS host must come first.
6. **May extension source on AWS be rows in Postgres and not a git repository?** Git was the
   owner's choice in the stage 0 interview (ADR 0006); ADR 1101 keeps the Durable Object on
   Cloudflare.
   - (a) Rows on AWS, as this spec designs.
   - (b) Real git on AWS: the same library over a filesystem backed by Postgres or S3, or bare
     repositories on a shared volume.
   **Recommended: (a).** Nothing reads it as git today, and rows put a client's extension source
   inside its backup, export and erase with no second store. Say (b) if a client or an auditor is
   to be handed a repository.

How much of the end-to-end suite runs against the Node host is not asked: ADR 1170 runs the
Playwright suites in the full suite (nightly and before a release), not on pull requests, and
the Node host's run joins it there.

## Status

Spec proposed (revised 2026-12-08; first proposed 2026-11-26). Not agreed: no step is buildable
until the owner answers the questions above and agrees the spec. No build step is built yet.
Each build step changes its own line here (CONTRIBUTING.md, Working in parallel).

- **Step 1** — not built — needs: stage 67, the owner's agreement on the spec — Prove the app on Node

- **Step 2** — not built — needs: step 1 — The seam: `packages/platform`, the Cloudflare adapters under it, the lint rule

- **Step 3** — not built — needs: step 2 — Jobs, schedules and wake-ups on Cloudflare: the jobs tables, the wake-up queues, automation events, routine deliveries and live topics as jobs; fan-out, parking and dead-letter queues removed

- **Step 4** — not built — needs: step 3 — The workflow engine on Cloudflare: the port, `AutomationWorkflow` on it, Cloudflare Workflows removed

- **Step 5** — not built — needs: step 2 — The Node entries: HTTP server, the runner in process, roles, settings, shutdown; the database pool, the caller's address

- **Step 6** — not built — needs: step 3, step 5 — Wake-ups on Node: the tick, the poller, one-off wake-ups and notices

- **Step 7** — not built — needs: step 5 — Files, rate limits, leases, key-value and MCP's OAuth

- **Step 8** — not built — needs: step 5 — Extension source as rows

- **Step 9** — not built — needs: step 5 — The Sandbox port and the local sandbox

- **Step 10** — not built — needs: step 4, step 6, step 7, step 8, step 9 — Local development and the test helper; the app's and runner's suites moved

- **Step 11** — not built — needs: step 10 — End to end against the Node host, in the full suite

- **Step 12** — not built — needs: step 11 — Docs and the ADR
