# ADR 1240: Split the runner Worker into an executor, a background Worker and the workspace

Status: proposed, for the owner, 2026-12-11. Nothing here is built until the owner agrees it; a
stage spec follows. Multica COS-77. Builds on [ADR 0004](0004-worker-topology.md) (the Workers),
[ADR 0043](0043-extension-executor-and-stable-loader-ids.md) (the executor and its stable ids),
[ADR 0615](0615-every-entry-decides-the-client.md) (every entry decides the client),
[ADR 0617](0617-module-state-per-client-and-the-creator-checked-video-host.md) (module state per
client) and [ADR 1230](1230-the-runner-loads-at-its-first-event.md) (the runner loads at its first
event).

## Context

cos-runner is one Worker doing four unrelated jobs, with one bundle, one startup budget, one set of
limits per isolate and one deploy:

- **the executor**: Worker Loader's Dynamic Workers for tools, manifests, producers, Code Mode and
  the type checker (ADR 0043), with sucrase, the SDK bundle and the compiler as Text modules;
- **background work**: the `cos-automation-events` consumer, the fan-out and parking queues
  (ADR 0615), the automation and hello Workflows, the minute cron, notification delivery, the
  integration hosts and the host's built-in mail (ADR 0991);
- **the extension workspace**: the `ExtensionWorkspace` Durable Object, one per client, with
  `@cloudflare/computer`'s filesystem and git, and the `WorkspaceTransfer` entry the operator's
  Worker binds;
- **the app's door**: `callAs(<client>, <method>, args)` for the 27 `RUNNER_METHODS`.

v0.1.0-beta.32 was refused at upload for the runner's startup CPU (10021). ADR 1230 fixed that:
the main module is shells, and the runner's code loads at an isolate's first event, in that event's
CPU. What it did not change:

- Every isolate still loads all of the runner, about 0.3 to 0.5 s of CPU, whatever its event: a
  cron tick loads the executor's code, a tool run loads the Workflows' and the integrations'.
- One isolate's 128 MB and one invocation's limits are shared by unrelated work: a Workflow step,
  a queue batch and a tool run with its Dynamic Workers (at most four in flight per request) can
  land in the same isolate.
- The Worker that holds `LOADER`, where untrusted code runs, also holds every binding of the host:
  the database, the queues, the gatekeepers, the props key.
- The main module is about 8,110 KiB shipped against an 8,192 KiB budget that has been raised
  eight times; every operation added to core grows the one Worker everything depends on.

The owner agreed on 2026-12-11 (COS-77) to split it, with startup CPU and bundle size checked per
Worker in CI.

## Decision (proposed)

### Three Workers

| Worker | Holds | Binds |
| --- | --- | --- |
| **cos-executor** (new) | The executor only: `LOADER`, the fixed entry modules, sucrase, the SDK bundle, the checker's `checker.txt`; builds (sucrase and the type check) | `LOADER` and the props key. Nothing else: no database, no queue, no gatekeeper, no Durable Object |
| **cos-runner** (kept, now the background Worker) | The app's door (`callAs`, `RUNNER_METHODS` unchanged), the queues and their consumers, the fan-out and parking (`ParkingLedger`), the Workflows, the minute cron, notifications, the `IntegrationHost` and its minted entrypoints, the built-in mail, `CodeModeGate`, the fake gatekeeper (development only); every run's host | What it binds today, less `LOADER`; plus `EXECUTOR` (service) and `EXTENSION_WORKSPACE` with `script_name` |
| **cos-workspace** (new) | `ExtensionWorkspace` and the `WorkspaceTransfer` entry | The registry through `HYPERDRIVE` (a client object's admission reads it), `COS_BINDING_KEY`, the props key; no queue, no gatekeeper, no `LOADER` |

1. **The background Worker keeps the name `cos-runner`.** Everything that is hard to move stays
   put: the Workflows (`cos-automation`, `cos-hello`) and their instances in flight, the queue
   consumers, the fan-out and parking queues and their ledger, the cron, the `IntegrationHost`
   objects and the stubs gatekeepers have stored to its `ConnectCallback` and
   `HostHookInitiator` (`allow_irrevocable_stub_storage`), and the app's `RUNNER` binding with
   its props. The app changes nothing.
2. **The executor runs no core.** A run's host (`RunHost`, ADR 0043) is an `RpcTarget` made by the
   caller, which already holds the client's environment and scope, and handed to the executor as an
   argument: `EXECUTOR.runTool(request, host, source)`. The executor hands it on to the Dynamic
   Worker as today. A host module's call goes back over RPC to the isolate that made the host,
   which runs the operation in its client's scope (ADR 0617), as `RunHost.call` does now. The
   build's source and its cache are reached the same way: a `BuildSource` target the caller makes
   over its client's workspace, read inside Worker Loader's `get` callback only when no isolate is
   warm. So the executor needs no database, no registry and no client environment, and its main
   module carries no packages/core.
3. **The workspace is the class's home, not a new door.** Callers keep reaching
   `ExtensionWorkspace` through the client's `EXTENSION_WORKSPACE` wrapper (ADR 0615), now a
   namespace binding with `script_name: cos-workspace`; names, proofs and `refreshOnEachCall` are
   unchanged. The workspace's git and caches are moved with the class (below), not copied.
4. **No binding cycle.** app → runner; runner → executor, workspace; operator → workspace (its
   `RUNNER_WORKSPACE` binding now names cos-workspace's `WorkspaceTransfer`), runner. The deploy
   engine refuses a cycle (`bindingOrder`), and the executor binding nothing is what keeps it so:
   an executor that ran operations would need the integration hosts, and a Workflow step needs the
   executor.
5. **One package, three entries.** `apps/runner` keeps the code; `src/index.ts` (the runner's
   shells, ADR 1230), `src/executor-entry.ts` and `src/workspace-entry.ts` are the three main
   modules, each with its own `wrangler.*.jsonc`. The release manifest gains the roles `executor`
   and `workspace`; a host's names follow the roles as today (`<product>-executor`,
   `<product>-workspace`, `composable-staging-executor`), written once by the host file.

### callAs and the client's stamp

- **app → runner**: unchanged. `callAs(<client>, <method>, args)` with the app's props, the same
  `RUNNER_METHODS`; the runner decides the client and enters its scope as ADR 0615 and 0617 say.
- **runner → executor**: the same shape. The executor's entry has one method,
  `callAs(<client>, <method>, args)`, and accepts it only with the props the deploy engine fixes on
  the runner's `EXECUTOR` binding (`executorCallerProps`: `caller` and the host's proof, bound to
  the environment, as `runnerCallerProps`). Its methods are `EXECUTOR_METHODS` (`evaluate`,
  `runTool`, `runStep`, `runCode`, `runProducer`, `typeCheck`), checked against the class as
  `RUNNER_METHODS` is. The client is used for one thing: every Worker Loader id is
  `client:<client>:<id>` (`keepLoaderApart`, ADR 0615), so no isolate or module state is shared
  between clients. The executor logs with the client's stamp (`<environment>:<client>`), never
  the client's name or anything from the run.
- **Single-client deployments**: no props and no prefix, as today.
- The host module's call back to the runner carries no client: the `RunHost` target was made in its
  client's scope and enters it again on each call (ADR 0617, "not carried across two boundaries").

### Migration and deploy order for a fleet on Postgres (`cos fleet upgrade`)

The release needs no database migration: no table, no registry change. The order, inside the
upgrade as ADR 0618 runs it (backup taken, every client paused, each client's schema migrated, what
the release declares created, one upload, smoke, resume):

1. **cos-workspace first**, with a Durable Object migration that moves the class:
   `transferred_classes: [{ from: "ExtensionWorkspace", from_script: "<fleet>-runner", to:
   "ExtensionWorkspace" }]`, tagged `<release tag>+fleet` as the engine tags a fleet's migrations.
   The objects' storage (repositories, working copies, the flags, the build caches) moves with it.
   A deployment that has no runner yet (a first install, the staging check's throwaway fleet) gets
   `new_sqlite_classes` instead; the engine decides from the deployment's state.
2. **cos-executor**, which binds nothing of this deploy.
3. **cos-runner**, its new code: no `LOADER`, `EXECUTOR` bound, `EXTENSION_WORKSPACE` by
   `script_name`, and the class no longer exported (it keeps the shells' entry test honest).
4. **cos-operator**, whose `RUNNER_WORKSPACE` now names cos-workspace. Today the engine uploads the
   operator first on a fleet (`selectedWorkers`); that rank gives way to `bindingOrder` for any
   Worker the operator binds.
5. **cos-app**, unchanged.

Between 1 and 3 the runner still running is the old one, whose workspace binding no longer has its
class. Every client is paused then, so no request reaches it; queue messages park; a Workflow step
that touches the workspace fails and is retried by the engine's own backoff. Whether a Workflow
instance in flight survives that window without failing for good is the first thing the spike
below measures; if it does not, the upgrade waits for running automation instances to finish
before step 1 (they are counted per client already).

A single-client deployment (`cos deploy`, the installer, the updater) runs the same engine with the
same order and no pausing: its window is the seconds between the first and third uploads.

### Rollback

- **Before step 1**: nothing has changed; the ordinary rollback.
- **After step 1**: the previous release's runner declares `ExtensionWorkspace` as its own, so
  redeploying it is refused or, worse, makes an empty class. The rollback for this one release
  sends the reverse transfer (`from_script: <fleet>-workspace`, to the runner) with the previous
  runner, uploads the previous operator, and only then deletes cos-workspace and cos-executor. The
  engine carries this as a step the release declares (`rollback: workspaceBack`), not a general
  feature, and the staging check runs the whole upgrade and this rollback on its throwaway fleet
  before the release is published. The data is never copied, so a rollback loses nothing written
  before it; anything written to a workspace between the switch and the rollback moves back too.
- The database needs no restore in either case: this release migrates nothing.

### Two-client tests

- `apps/runner/vitest.two-client.config.ts` runs the three Workers: cos-runner as the main Worker,
  cos-executor and cos-workspace as auxiliary Workers from their own configs, `EXECUTOR` and
  `EXTENSION_WORKSPACE` (`script_name`) bound as the fleet binds them, with the test props.
- `entries.test.ts` covers each Worker's entries: the executor refuses `callAs` without the props,
  with another environment's proof, or for a method not in `EXECUTOR_METHODS`; it has no `fetch`,
  `queue` or `scheduled`; the workspace has only its class and `WorkspaceTransfer`.
- `scopes.test.ts`: a record-triggered automation's tool step crosses runner → executor →
  Dynamic Worker → back to the runner, and the host module's call runs in the run's client's scope,
  with gym-a and gym-b interleaved.
- A new test: gym-a's and gym-b's runs of the same pack version get different Loader ids and never
  the same isolate (the executor's module state is checked as the runner's is).
- `workspace-transfer.test.ts` reaches the workspace through the operator's binding to
  cos-workspace, with every refusal it has today.
- `scripts/check-module-state.mjs` and `scripts/check-module-env.mjs` read the two new entries;
  the executor's module state is `call` or keyed by the Loader id, nothing `client`.

### Startup CPU and bundle size, per Worker, in CI

`apps/runner/scripts/bundle-budget.mjs` builds and checks each Worker as it ships, and runs where it
runs today (the runner's unit shard on every pull request, ADR 1170, and the release):

| Worker | Main module (shipped) | Startup (JavaScript and GC, `wrangler check startup`) | Also fails when |
| --- | --- | --- | --- |
| cos-runner | the current 8,192 KiB, to be lowered to what it measures after the split plus 10% | 100 ms (ADR 1230) | its main module imports more than `cloudflare:workers` at load; it binds `LOADER` |
| cos-executor | 1,024 KiB | 50 ms | it imports packages/core, kysely or pg; the compiler is anywhere but `checker.txt`; it binds anything but `LOADER` |
| cos-workspace | 2,048 KiB | 50 ms | it imports packages/core's operations; it binds `LOADER` or a queue |

The numbers are set from the spike's measurements before the stage spec, not from this table, which
is the shape. Each Worker's whole upload stays under 32 MiB, as today.

### Costs

- **Workers**: two more per deployment (four on the fleet: live and staging). Workers are not billed
  by count on the paid plan, and the account's limit on Workers is far off.
- **Requests and CPU**: a tool run is one more call (runner → executor), and each host module call
  goes back over RPC to the runner. CPU is billed in each Worker for its own work; whether a call
  over a service binding is billed as a request is to be confirmed on Cloudflare's pricing page
  (open question 6). The executor no longer loads core, so its cold isolates cost less than the
  runner's do today; the runner's cron and queue isolates no longer load the executor's code.
- **Latency**: each host module call gains an RPC hop inside the host, expected to be a few ms. ADR
  0043's benchmark (20 concurrent tool runs, each one `crm.call` and a 50 ms wait: 82 ms) is run
  again; the split is refused if that more than doubles.
- **Durable Objects and storage**: none; the class moves with its data.
- **Work**: the engine's transfer step and its rollback, the manifest roles, three configs, the
  tests above, and the staging check's coverage of an upgrade across the split.

## Options considered and rejected

- **Keep one Worker (ADR 1230 alone).** Startup is fixed, and this is the cheapest. Rejected because
  every isolate still loads everything, unrelated work still shares one isolate's limits, and the
  Worker running untrusted code still holds every binding. It stays the fallback if the spike's
  numbers do not justify the split (open question 1).
- **An executor that runs operations itself** (binds the database and builds the client's
  environment). It saves the RPC hop per host module call, but it puts packages/core back in the
  executor's bundle and startup, gives the Worker that runs untrusted code the database, and makes
  a cycle: its integration calls need the runner's `IntegrationHost`, and the runner's Workflow
  steps need the executor.
- **Rename the background Worker** (`cos-background`). Cleaner names, but the Workflows, the queue
  consumers, the parking ledger, the integration hosts and the stubs gatekeepers stored to the
  runner's entrypoints would all have to move, each with its own failure modes, for no gain.
- **The app binds the executor directly.** The app would need the executor's props and would make
  each run's host itself, which means the run-host code and its scope moving into the app; the
  runner already holds the run's context, and an app → runner → executor path costs one hop the
  app → runner call already pays.
- **The integration hosts with the workspace** (every Durable Object in one "state" Worker). It
  would break no cycle once the executor binds nothing, and moving `IntegrationHost` means moving
  objects that hold irrevocable stubs.
- **More Workers** (one per queue, per pack, or the cron alone). Each adds a cold load of core and
  a deploy step for little isolation beyond what three give.
- **Workers for Platforms or a container for the executor.** Worker Loader is the sandbox already
  (ADR 0006, 0043); neither adds isolation it lacks, and both add a platform to operate.

## Open questions for the owner

1. **Now, or after measuring?** The recommendation is a short spike first (the executor and
   workspace entries on a branch, measured: startup, bundle, ADR 0043's benchmark, a Workflow in
   flight across the switch, the transfer and its rollback on the staging check's throwaway fleet),
   then the stage spec. Is the split wanted even if ADR 1230's startup stays comfortably under the
   limit?
2. **The executor without core** (decision 2): accept an RPC hop on every host module call in
   exchange for an executor that holds only `LOADER`?
3. **The background Worker keeps the name `cos-runner`** (decision 1): agreed, so the app, the
   Workflows, the queues and the integration hosts do not move?
4. **The built-in mail and `CodeModeGate` stay in the background Worker**, with the integration
   hosts they live in or beside; only `ExtensionWorkspace` moves. Agreed?
5. **Rollback**: this release can be rolled back only by its own reverse transfer, built and run on
   the staging check before the release ships. Acceptable, or should the split wait for a general
   way to move Durable Object classes in the engine?
6. **Pricing**: confirm on Cloudflare's current pricing page whether service binding calls are
   billed as requests; the estimate above assumes they are not, and the decision does not depend
   on it.
7. **Self-hosted single-client installs** get three Workers too. Agreed, or should a single-client
   deployment keep one Worker (three entries bundled as one) at the cost of two configurations to
   test?

## Consequences (if agreed)

- A stage spec turns this into steps: the spike, the executor entry, the workspace entry and the
  transfer, the engine's order and rollback, the tests, the per-Worker budgets.
- ADR 0004's topology, ADR 0043 (where the executor runs), ADR 0615's table of entries and ADR
  1230 are amended as built; `docs/architecture.md` and `docs/deploying.md` follow.
- Adding a binding to the executor becomes a reviewed change with a reason, as opening an operation
  to customers is (ADR 0402).
