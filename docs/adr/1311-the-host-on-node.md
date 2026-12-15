# ADR 1311: The host on Node: its processes, its jobs and what wakes them

Status: accepted, 2026-12-15 (stage [68](../stages/68-host-on-node.md), step 13). Records what
stage 68 built under [ADR 1310](1310-one-target-aws.md) (decisions 14, 15, 16, 20 and 25) and
what its spec decided and left open to override. Amends, by dated notes,
ADRs [0004](0004-worker-topology.md), [0043](0043-extension-executor-and-stable-loader-ids.md),
[0091](0091-rate-limiting-binding.md), [0130](0130-automation-runtime.md),
[0171](0171-automation-events-outbox.md), [0615](0615-every-entry-decides-the-client.md) and
[1230](1230-the-runner-loads-at-its-first-event.md). Migrations 1750 and 1755 to 1758.

## Context

Until stage 68 the host was two Workers. `cos-app` served pages, the API and `/mcp`; `cos-runner`
ran extension code, automations and their Workflows, behind a service binding. Their background
work was Cloudflare's: two Queues with dead-letter queues, a Workflow class (and a smoke-test
one), three cron triggers, and on a host of many clients a fan-out queue and a parking queue per Worker with a
ledger object per client. Files were in R2, rate limits were the Rate Limiting binding, extension
source was a Durable Object holding git repositories, and a client's own web domain was answered
by a third Worker, `cos-front`.

ADR 1310 made AWS the only target and froze the Cloudflare fleet: each step swaps a Workers piece
for its Node version and deletes the old one, with no seam that keeps both. Stage 68 is the first
of those stages. Its spec chose how the Node host is shaped; this record keeps those choices where
the next stages and later readers look for them.

## Decision

### The processes

1. **One image, a role per process.** The entry takes `COS_ROLE`: `web` serves HTTP, `worker`
   runs the background work, `all` does both (local development and the tests). `connections` is
   named and refused until stage 73 builds it (ADR 1310 decision 17). Each fleet runs one `web`
   and one `worker` (ADR 1310 decision 11).
2. **The entry alone reads the process environment.** `apps/app/node/main.mjs` (the built
   server) and `node/dev.mjs` (`pnpm dev`) read it once and hand it to `readSettings`
   (`apps/app/src/node/settings.ts`), which builds the same `Env` the code read on Workers: every
   variable given, over the defaults the two `wrangler.jsonc` files declared. There is no
   module-level `env`, and `scripts/check-module-env.mjs` refuses `process.env` anywhere else.
3. **The runner is code, not a Worker.** `web` and `worker` both hold it: the host calls
   `startRunner(env)` once and binds the runner's entry as `RUNNER`, so `runner(env)` returns the
   object itself and every call is a function call. There is no service binding and no internal
   network door. `RunnerRpc` stays as the type. The lazy main module of ADR 1230 and
   `deployment-env.ts` are deleted.
4. **The web process** adapts Node's HTTP server to the app's existing `fetch`
   (`node/http.ts`, `node/serve.ts`) and serves the built client files. It also answers a
   client's own web hostname (`frontFetch` behind the entry that decides the client, ADR 0615), so
   `apps/front` is deleted. How that hostname reaches the box is stage 70's.
5. **The caller's address is decided once,** where the request enters: the header a trusted proxy
   sets (`COS_CALLER_ADDRESS_HEADER`, stage 70 names CloudFront's) or, with none, the socket's
   address. It is stamped on the request (`stampCallerAddress`) after whatever the caller sent
   under that header is dropped, and every reader takes it from `callerAddress` in
   `@composable-os/core/caller-address`, in place of six reads of their own. The header keeps the
   name `cf-connecting-ip`, which Better Auth's per-address limit reads.
6. **One Postgres pool per process** (`pooledDatabase`), in place of Hyperdrive. The binding keeps
   its name, `HYPERDRIVE`, so stage 67's code reaches the pool unchanged. The pool's size is a
   setting (`COS_POOL_SIZE`).
7. **Shutdown.** A process holds what it started (`@composable-os/core/held`): the requests in
   flight and what they passed to `waitUntil`. On `SIGTERM` it answers new requests 503 with
   `Retry-After`, stops its clock and listener, waits up to 30 seconds for what it holds, and
   closes the pool. A job it was cut off from is claimed again once its claim lapses.
8. **What has no Node version yet answers that it is not there.** The bindings stages 69 to 74
   bring (`ASSISTANT`, `AGENT_JOB`, `BUILDER`, `LIVE_ROOM`, `INTEGRATION_HOST`, the fakes, and
   `LOADER` outside development) are stand-ins whose every use throws, naming the stage
   (`node/pending.ts`). Their code stays in the tree, not run, and their test files stay on a
   Workers pool of their own, each listed with its stage in the app's and the runner's
   `test/on-workers.ts`.

### Jobs, in the client's own schema

9. **A job is a row in `core_jobs`** (migration 1755), in the schema of the client whose work it
   is: a kind, a payload, when it is due, its attempts, a claim with an expiry, and a state
   (waiting, done, dead). No table names a client (ADR 1101 decision 2). A kind declares how many
   are handed over at once, its retries and their delay, so the old Queues keep their rules:
   `automation-event` 100 at once, 5 retries, 10 seconds apart; `routine-delivery` 10, 3 and 30
   seconds; `workflow-slice` (below) 10, 5 and 10 seconds.
10. **Enqueueing is part of the change's own batch.** An operation's automation events are
    inserted as jobs in the transaction that writes the change, so a job exists exactly when the
    change committed. The outbox of ADR 0171 became the jobs table (migration 1758 moved any row
    left in it and dropped it); `deliverOutbox` and `retryOutbox` are deleted.
11. **`runDue`** claims what is due for each kind the process has a handler for, in one short
    statement that sets the claim and its expiry, hands each kind its share with `ack` and `retry`,
    and records the outcome. Claims and outcomes take the client's lock for one statement each;
    nothing holds it while a job runs. A kind with no handler is not claimed: routine deliveries
    wait as jobs until stage 72 brings the assistant.
12. **A dead job is a row.** A job that fails its last retry keeps its last error, is counted and
    listed for the operator (`jobCounts`, `deadJobs`), is claimed by nobody, and is dropped after
    30 days. There are no dead-letter queues.
13. **One-off wake-ups** are jobs with a key: set (a second set with the same kind and key replaces
    the waiting one), cancelled, and run at or after their time, at least once. They are what
    stages 72 and 73 use in place of Durable Object alarms.

### Schedules, and what wakes the work

14. **The schedules are one list in code** (`hostSchedules`, `apps/app/src/node/worker.ts`),
    replacing the three cron triggers at their old times: the runner's minute (`* * * * *`), the
    app's ten-minute steps and its daily maintenance. Each minute the `worker` fires what is due
    for each client it serves. A firing is a row keyed by schedule and minute
    (`core_schedule_firings`), inserted before the handler runs, so a repeated tick or a second
    `worker` does not run it twice. The kill switch is read first, as before.
15. **A commit that enqueued jobs sends `NOTIFY`** on the channel `cos_jobs` in the same
    transaction, with the job's scope (the client's id) as the payload. Postgres delivers it only
    if the transaction commits. The `worker` listens on one dedicated connection outside the pool
    and wakes that scope: `runDue`, one run at a time per scope. A notice is a hint, never the
    data.
16. **A timer, then the tick.** After a run, the `worker` sets a timer for the scope's earliest
    due job if it falls within the next minute. The minute tick then visits every client served.
    It is the floor: a notice lost while the `worker` was down, or a timer lost to a restart, costs
    at most a minute. When the listening connection is cut, it is opened again and every served
    scope is woken to catch up.
17. **No wake-up table, no fan-out, no parking.** A paused, moving or behind client is not served:
    the tick leaves it out and a notice for it runs nothing, so its work waits in its schema and
    runs at the first tick after it is served again. One client's failing jobs delay no other's.
    The fan-out and parking queues, `ParkingLedger` and `consumeDeadLetters` are deleted.
18. **Scopes.** A scope names the schema a job is in (`@composable-os/db/job-scopes`): a client's
    id, `single` for a single-client deployment, or `<scope>~draft` for a builder's draft over its
    preview copy. A draft's jobs are its own; the tick does not visit draft scopes, which their
    notices and timers wake.

### Workflows

19. **An engine of our own on Cloudflare's step model** (`@composable-os/core/workflows`,
    migration 1757), so `AutomationWorkflow`'s body kept its shape. The port is the subset the code
    used: `create` and `createBatch` with ids the caller chooses (an existing id is ignored),
    `get(id)` with its status, `sendEvent`, `terminate`, and a `step` with `do`, `sleep` and
    `waitForEvent`, and a `NonRetryableError` of its own. A library was not used: DBOS keeps its
    state in system tables of its own per database, and Temporal, Restate and Inngest each add a
    server. None fits a schema per client.
20. **Three tables and a job kind.** An instance row, a step row per instance and name (its
    outcome, attempts and wake time), and an event row per `sendEvent`, kept until a wait takes it.
    A slice is a `workflow-slice` job: it takes the instance's lease, replays `run` from the top
    with stored outcomes, and runs each step that has none, until `run` returns or a step must
    sleep, wait, retry later or hand over its time. The next slice is a wake-up keyed by the
    instance. A step's outcome is stored before the slice goes on, so a step that finished runs
    once; a step cut off by a dead process runs again once the lease lapses, as a Cloudflare step
    did after an isolate restart. `createBatchStatements` puts new instances in the caller's batch.
    `HelloWorkflow` is deleted.

### Extension source as rows

21. **Extension source is rows in the client's schema** (ADR 1310 decision 15, migration 1750,
    `@composable-os/core/extension-source`): versions (a set of files by content hash, with a
    message, an author and a parent), file contents shared between versions, one working copy per
    extension, and the build and summary caches. A version id is 40 hex characters of a SHA-256 of
    the parent, the files, the message, the author and the time; everything above treats it as
    opaque.
22. **One writer per extension.** A write's batch starts by moving the extension's `revision` from
    the value it read; if another write moved it first, the batch fails and the write reads and
    plans again. This holds across processes, where the Durable Object's promise chain held in one
    object only. A client's backup, export, move and erase cover the rows with no extra work, so
    the workspace transfer is deleted with `ExtensionWorkspace` and `@cloudflare/computer`.

### Rate limits in the process

23. **The limits are declared once** (`RATE_LIMITS`, `@composable-os/core/rate-limits`), in
    place of the two `wrangler.jsonc` lists, with ADR 0091's and Code Mode's numbers unchanged. Each
    is counted in a `Map` in the process that takes the calls it limits: the request limits in
    `web`, `AUTOMATION_RATE_LIMIT` in `worker`. The runner's two limits that share the app's names
    are counted in `web`, where the runner's code runs when a request calls it. No limit is counted
    in two processes. `limit({ key })` keeps its shape, so no caller changed.
24. **Why in the process.** One `web` serves a fleet, so its count is the fleet's: exact, with no
    write per request. A table would put a write on every limited request into the database every
    client's records are in. The limits stop floods and runaway agents and are not quotas, so a
    restart that forgets the counts costs nothing that matters. The map holds at most
    `COS_RATE_LIMIT_KEYS` keys and drops the oldest window past it. If stage 70 ever runs several
    `web` processes, a limit that must be shared moves to a table, and a flood limit at the edge is
    AWS WAF's.

### The rest of the switch

25. **Files are on S3** (`@composable-os/db/s3-bucket`): one bucket per fleet, a key prefix per
    client as before, credentials from the box's role, deletes 1,000 keys a call, no signed links.
    There is no resizer, so originals are served. Locally the bucket is an S3 gateway in Docker
    (`compose.yaml`, `scripts/s3.mjs`): Versity Gateway, as MinIO's images are no longer published.
26. **The sandbox is a port** (`@composable-os/db/sandbox`): the Worker Loader's three uses (code by
    a stable key, throwaway code, the type checker) in its shape. Its implementation here is the
    local sandbox, a child process per key (`@composable-os/db/local-sandbox`), which is not a
    boundary: the host refuses to start with it unless `NODE_ENV` is development or test. Stage 69
    brings the Lambda function.
27. **The Code Mode lease and the MCP OAuth store are rows** in the client's schema (migration
    1756): one statement takes or replaces an expired lease, and the same OAuth library runs over
    a table in place of `OAUTH_KV`.
28. **Tests run in Node** against a real Postgres and the local S3, through
    `defineNodeTestConfig` and `@composable-os/db/testing/env`, for `packages/core`,
    `packages/db`, the app and the runner (`vitest.node.config.ts`). `scripts/check-workers-runtime.mjs`
    fails `pnpm lint` on a new `cloudflare:*` import in them; the files still on the Workers pool
    are each app's `test/on-workers.ts`, each with the stage that moves it.

## Consequences

- **The host runs where Node and Postgres run.** `pnpm dev` is Node with Postgres and the local S3
  in Docker; nothing of the host needs the Workers runtime to start. Stage 70 puts the same image
  on the box.
- **A client's background work is in its schema.** Its jobs, firings, workflow runs, extension
  source, leases and OAuth rows move, export and erase with it. Nothing outside the registry names
  a client.
- **The gap ADR 1310 decision 27 accepted.** From the switch until stages 71 to 74 land, the Node
  host has no models or mail, no assistant or builder chat, no connections and no live screens:
  each answers "not configured" or "not on the Node host yet". Routine deliveries wait as jobs.
- **Delivery is at least once,** as it was with Queues: a job cut off is claimed again, and
  consumers already tolerate a repeat (an automation run's id from its idempotency key starts
  nothing twice).
- **Background work waits for the `worker`.** While it listens, a job starts within seconds of
  its commit, and a lost notice costs up to a minute. While it is down, no job runs; jobs wait in
  their schemas and run when it is back.
- **Rate limits are exact for one `web` and forgotten on restart.** A second `web` would count
  its own share.
- **What stays on Cloudflare until its stage:** the assistant's Durable Objects, `AgentJob` and
  the builder chat (stage 72); connections, `IntegrationHost`, the fakes and the gatekeepers
  (stage 73); the live room (stage 74); the builder's checks, and a sandbox for a deployment,
  which has none on Node until the Lambda function (stage 69); a client web app bound to
  `ClientApp` (stage 97). The Cloudflare fleet keeps running the frozen release; no Cloudflare
  migration is written for what this stage deleted.

## Amended 2026-12-15 (stage 69 steps 2 to 6): the local sandbox moved

The local sandbox is now `localSandbox` in `@composable-os/sandbox` (`apps/sandbox`), which runs
the sandbox function's own entry in child processes; `@composable-os/db/local-sandbox` is deleted.
The binding is `SANDBOX`, not `LOADER`. A deployment's sandbox is each client's own Lambda function
(`COS_SANDBOX_FUNCTION_PREFIX`, `COS_SANDBOX_VERSIONS`), its runs calling back on the process's door.
