# Stage 69: Pack and extension code in a Lambda sandbox

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/architecture.md`](../architecture.md),
[`CONTEXT.md`](../../CONTEXT.md), ADRs [1310](../adr/1310-one-target-aws.md) (decisions 18 to 21,
25 and 26), [1100](../adr/1100-two-targets-cloudflare-and-aws.md),
[0006](../adr/0006-dynamic-runtime-cloudflare-computer.md),
[0025](../adr/0025-extension-authority-and-runtime.md),
[0040](../adr/0040-extension-runtime-build.md), [0042](../adr/0042-code-mode.md),
[0043](../adr/0043-extension-executor-and-stable-loader-ids.md) and
[1092](../adr/1092-the-checks-sandbox.md); the spike
[`docs/spikes/0001-dynamic-runtime.md`](../spikes/0001-dynamic-runtime.md); stages
[66](66-one-host-many-clients.md), [68](68-host-on-node.md) (the Sandbox port, the local sandbox,
leases) and [70](70-deploy-to-aws.md) (the box); `apps/runner/src/executor/executor.ts`,
`host.ts`, `worker-code.ts`, `build-cache.ts`, `code-gate.ts`,
`apps/runner/src/extensions/code-mode.ts`, `producers.ts`, `runs.ts`,
`apps/runner/src/checker/entry.ts`, `packages/core/src/operations/code.ts`, `apps/checks/src/` and
`packages/sdk/src/testing.ts`.

Status: **spec agreed (2026-12-14)**. The owner agreed it in that day's interview (ADR 1310 decision 40).

> Revised 2026-12-14 ([ADR 1310](../adr/1310-one-target-aws.md)). AWS is the only target. The
> proposal of 2026-11-26 kept Worker Loader as the sandbox on Cloudflare and made the Lambda
> function its twin under one contract. Now the function is the sandbox: the contract is kept, and
> the Worker Loader implementation is deleted in this stage. The host is one EC2 box (decision
> 11), not ECS tasks, so the function's one path back is to a host process on that box. The
> owner's answers to the three questions of 2026-11-26 are decisions 6 to 8 below. Code Mode is
> kept and runs in the same function (decision 20), and the builder's checks move from
> Cloudflare Containers to a second Lambda function built from the checks image, one invocation
> per run (decision 26, which replaces decision 21's Fargate task), which this stage builds as its
> last step.

## Goal

Pack code, extension code and Code Mode scripts run in a Lambda function that has no network but
a door back to the host process that invoked it, one invocation per run, under today's contract:
the same built modules, the same host modules, the same limits, the same run history and
quarantine. The builder's checks, which run an extension's tests, run in a second Lambda function
built from the checks image, one invocation per run, in the same subnets with no route out. Worker Loader, the checker's Workers entry and the `cos-checks` Worker and its
container are deleted. The stage starts with a spike that measures whether Lambda is fast enough;
nothing else is built on the function until it passes.

## What exists today (from the code)

- **What runs in a sandbox.** Tools, automation steps and manifest evaluation of every extension,
  shipped packs included (18 in `packs/`; there is no trusted fast path, ADR 0025); saved A2UI
  producers; Code Mode scripts; and the TypeScript checker. All through Worker Loader, in
  `cos-runner`.
- **What is loaded** (`worker-code.ts`). A fixed entry module, the SDK bundle (a text module of
  about 470 KB) and the extension's built modules under `ext/`. A build is a sucrase transpile
  with import rules plus a type check, cached by content hash (`build-cache.ts`).
- **Stable ids** (ADR 0043). Repeat code comes from `LOADER.get(id, …)`, whose callback supplies
  the code only when no isolate with that id is loaded. A tool worker's id hashes the extension,
  commit, host-module set and runtime; a manifest worker's hashes the source; the checker's
  hashes the compiler. Only Code Mode uses `LOADER.load()`, new code every time.
- **No authority in the worker.** `globalOutbound: null` and `env: {}`. Everything about a run
  travels as arguments: the request, and `RunHost` (`host.ts`), a per-run RPC object whose
  `call(module, method, args)` is the only way out.
- **Host modules:** `ops`, `storage`, `log`, `ai`, `routine-mail` and one `codemode:<gatekeeper>`
  each. `RunHost` answers only the declared ones, acts as the extension's principal (or the
  caller's for Code Mode), and collects the run's logs (at most 200, `MAX_LOGS`) and operations.
- **Limits.** 30 seconds for a tool and for Code Mode, 10 for a manifest (`TOOL_TIMEOUT_MS`,
  `MANIFEST_TIMEOUT_MS`, `CODE_TIMEOUT_MS`), as a timer raced against the call, with
  `limits.cpuMs` set to the same number.
- **Code Mode** (`code.run`, the MCP `code` tool; ADR 0042). The script is a module of at most
  50,000 bytes, run as the caller (`mcp` or `assistant`) with their role and scopes. Limits: 100
  host calls (`CODE_MAX_CALLS`), a 256 KB result (`CODE_MAX_VALUE_BYTES`), 200 captured `console`
  lines, 30 seconds. One script per user at a time: `CodeModeGate` (`code-gate.ts`), a Durable
  Object per client and user holding one lease that expires on its own. A rate limit per user:
  the Workers Rate Limiting binding `CODE_MODE_RATE_LIMIT` in `cos-app`
  (`withCodeModeRateLimit`).
- **Cancellation.** There is none of the code itself. On a timeout the host stops waiting,
  closes `RunHost` (every later call is refused) and drops the stub.
- **Reuse.** Runs of one id share a warm isolate and its module state, concurrently. Run state
  is only in `RunHost`. Stage 66 keeps ids free of the client.
- **Run history and quarantine.** Every run is a `core_extension_runs` row with its duration,
  outcome, logs and operations (`runs.ts`). Three consecutive failures that are the code's doing
  quarantine the extension (`QUARANTINE_AFTER`, `CALLER_ERRORS` in `executor.ts`).
- **The builder's checks** (ADR 1092). `apps/checks` is a Node server in a Cloudflare container
  (`cos-checks`, no internet, one container per client, at most 20) that runs an extension's
  tests and the screen lint. The tests run in workerd through the Workers vitest pool
  (`defineWorkersTestConfig`, the config every pack uses); ADR 1092's rule is that an
  extension's code never runs in Node. The manifest's `declares` come from the runner's
  evaluation under Worker Loader. Each run is a job process in its own process group, killed at
  five minutes. The release builds the image, proves it with `--network none`, and pushes it to
  Cloudflare's registry; the deploy engine makes the container application (`ensureContainers`).
- **Measured, on the local Workers runtime only:** a warm tool run 55 ms, 20 concurrent runs in
  82 ms (ADR 0043), a cold start around 10 ms (spike 0001). Nothing is measured on Lambda.

## Decided by the owner

On 2026-11-26:

1. The sandbox for pack and extension code on AWS is a Lambda function with no network access,
   one call per run.
2. Cold-start latency is measured in a spike before the build depends on it.
3. The AWS infrastructure is OpenTofu. Where it lives changed on 2026-12-14: only in the private
   repository that holds the gym and trades products and the fleet, never in this one (ADR 1310
   decision 5). This repository publishes the sandbox function.
4. The reason for AWS was a health product that must keep its data in Australia. That is history:
   the reason now is the owner's move of the whole host to AWS (ADR 1310 decision 1), with what
   we store kept in Sydney (decision 10).

On 2026-12-14 (ADR 1310):

5. **One target** (decisions 1 and 2). The function is the only sandbox. Worker Loader is not kept
   beside it; the Cloudflare fleet is frozen at its release.
6. **A warm sandbox serves one client only** (decision 18): the key includes the client. This was
   question 1 of 2026-11-26.
7. **The accepted wait** (decision 19): about 100 ms more on a warm tool call, about 1.5 s on the
   first call after a quiet spell, 5 s for an automation's first step, no provisioned
   concurrency. The spike measures against these figures. This was question 2.
8. **One network path,** back to the host process that invoked the function, with a token good
   for that run alone; every deploy checks it from inside the function (decision 18). This was
   question 3: option A below is accepted.
9. **Code Mode is kept** (decision 20) and runs in the same function with the script as data. Its
   per-user lock is a Postgres lease; its limits are unchanged.
10. **The builder's checks run in a microVM per run with no route out** (decision 21). A container
    on the box was refused: it would share a kernel with every client's database.
11. **Local development and tests run the sandbox in a child process** (decision 25).

On 2026-12-14, answering this spec's question:

12. **The checks run as a Lambda function built from the checks image,** in the sandbox subnets
    with no route out, not as a Fargate task (decision 26, replacing decision 21's Fargate). A
    task with no route out needed private ECR endpoints, about US$20 to 30 a month whether or not
    a check ran; Lambda pulls its image outside the network, so the sandbox VPC has no endpoint.

On 2026-12-15, after the spike was refused tenant isolation mode
([`../research/lambda-sandbox-spike.md`](../research/lambda-sandbox-spike.md)):

13. **One sandbox function per client, not one per fleet in tenant isolation mode.** The
    isolation key is the function: a warm environment serves only the client whose function it
    is, because no other client's runs are ever sent to it. Stage 70's client commands (`cos
    client add` and `remove`, its step 5) create and delete the client's function, role and log
    group with the client. No AWS Support case for tenant isolation; with a modest number of
    clients the simple choice is enough. Revisiting it as clients grow is issue #920. Where this
    spec below says tenant isolation, one function per fleet or the tenant id, read the client's
    own function; within a client's function, a run still gets a fresh token and nothing a run
    leaves behind is trusted by the next. The checks function is unchanged: it serves the
    builder, not a client, and one run at a time is invoked with no reuse relied on.

## The design in one page

```
  the box (EC2, ADR 1310 d.11)                         sandbox function (one per fleet)
 ┌───────────────────────────────┐  Invoke, one per run ┌──────────────────────────────┐
 │ web / worker process          │─────────────────────►│ fixed entry + SDK (packaged) │
 │   Executor ─ Sandbox port     │ { key, tenant, run,  │ the extension's modules,     │
 │   RunHost (this run only)     │   token, door }      │ fetched once when cold       │
 │   door :port (private addr) ◄─┼──────────────────────┤                              │
 └───────────────────────────────┘ host calls, HTTP,    └──────────────────────────────┘
        the only reachable port     with the run's token    sandbox subnets, no route out
                     ▲
                     │ files in, answer out, with the run's token
          ┌──────────┴────────────┐
          │ checks function       │  checks image, one invocation per check run,
          │ (Lambda)              │  never reused for another run
          └───────────────────────┘
```

- **One function per fleet** (2026-12-15: one function per client, decision 13). Its package is our entry and the SDK. Extension code is never
  deployed as a function: it arrives as data.
- **The host process invokes it once per run** and waits. Host modules are HTTP calls from the
  function back to the process that invoked it, carrying a token that is that run and nothing
  else.
- **A warm environment is reused only for the same key,** by Lambda's tenant isolation mode, and
  every key includes the client. (2026-12-15: the key is the client's own function, decision 13.)
- **The boundary is the function's microVM and its network rules.** Nothing inside the function
  is trusted to enforce anything.

## The model

### Reaching the host from a function with no network

A Lambda function outside a VPC can reach the internet, so "no network" means a function in
subnets with no route out. The question was how host calls cross.

| Option | How | For | Against |
| --- | --- | --- | --- |
| A. A door to the host | The function's security group allows one destination: the fleet's door ports on the box. Calls carry a per-run token | A run is one invocation; a host call is one awaited round trip, as now | The function has a network path, to the door. The rule is configuration |
| B. Calls carried by the invocation | The function returns "I need this call"; the host makes it and invokes again with the answers so far; the code re-runs from the top | No network path at all | Tools must be replayable, which they are not written to be; cost grows with the square of the calls; many invocations per run |
| C. A stream | Lambda can stream a response out | | It cannot take answers in during an invocation |

**Chosen: A** (the owner, decision 8).

- **The door** is a second listener in each host process that runs code (web and worker; the
  connections process never invokes the function), bound to the box's private address only,
  apart from the port CloudFront reaches. It accepts `POST` of `{ module, method, args }` for a
  run, and a `GET` of the run's modules. It answers only a request whose token names a live
  `RunHost` in that process. It has no other route.
- **The token** is random, made per run, held in memory beside the `RunHost`, and dead when the
  run ends or passes its deadline. The extension's code can read it, since it shares a process
  with our entry. That gives it nothing: the token allows exactly what that run may do.
- **The address** in the invocation is the invoking process's own door (the box's private
  address and that process's port), because the `RunHost` is in that process's memory. Nothing
  sits between.
- **Network rules** (written for the spike here; shipped by stage 70's module):
  - The function sits in sandbox subnets whose route table has only the VPC's local route: no
    internet gateway, no NAT, no VPC endpoint.
  - Its security group allows egress only to the box's security group on that fleet's door
    ports. The box's security group allows those ports only from the fleet's sandbox security
    group (the sandbox function and the checks function). Postgres, the CloudFront listener and the other
    fleet's doors are closed to it.
  - The box keeps its public address for its own calls out (decision 11); the sandbox subnets
    never route through it.
- **Names.** Security groups and network ACLs do not filter queries to the VPC's own resolver, so
  a function with no route could still leak data through DNS lookups. Route 53 Resolver DNS
  Firewall is attached to a whole VPC, not to subnets, and the box needs names for its own calls
  out. So the sandbox subnets are in a VPC of their own, peered with the box's, and that VPC
  blocks every name. Both functions' images are pulled by Lambda outside the VPC, so nothing in
  it needs a name. The door is reached by address. To be confirmed in the spike, from inside the function.
- **The function's role** can write its logs and nothing else. Its credentials are visible to
  the code and reach no AWS endpoint, since none is routed.
- **Plain HTTP** on this hop, inside the VPCs, with a token that dies with the run.
- **One function per fleet.** Staging and live share the box (decision 11) but each fleet has its
  own function, sandbox security group and role, so a staging run cannot reach live's door at
  all, token or no token.

### Getting code into the function

| Option | For | Against |
| --- | --- | --- |
| One generic function, code as data | The host needs only permission to invoke one function; Code Mode and unsaved source work the same way | A warm environment could serve another extension or client next, unless reuse is tied to the key |
| A function per extension version | Reuse is tied to the code by construction | The host, or the deploy, must be able to create functions, which is the power to create one with a network; seconds to create; no answer for Code Mode or unsaved source |

**Chosen: one generic function, with reuse tied to a key by Lambda's tenant isolation mode.**
(2026-12-15: the account was refused tenant isolation; the same generic function is deployed once
per client instead, decision 13.)
A function created in that mode takes a tenant id on each invocation and never reuses an
execution environment across tenant ids. We pass the sandbox key as the tenant id.

- **The key** is today's stable id with the client added: client, extension, commit, host-module
  set, runtime. "Invoke with this key" means what `LOADER.get(id)` meant: maybe warm, same code.
- **Code when cold.** The entry keeps the modules it has loaded. With none, it fetches the run's
  modules from the door once, writes them under `/tmp` and imports them. A warm run sends no
  code.
- **Throwaway code** (a manifest of unsaved source) carries its modules in the invocation, keyed
  by the client and the source's hash.
- **Code Mode** has its own key: client, user and runtime (next section).
- **One run at a time per environment.** Lambda gives each concurrent invocation its own
  environment, so two runs never share a process, where Worker Loader let them share an isolate.
  A burst therefore means cold starts. Module state still survives between runs of one key, and
  ADR 0043's rule for authors (keep nothing per call in module scope) stands.
- **Not verified:** that tenant isolation mode works for a function in a VPC, how many tenant
  ids a function may see, how long an idle environment is kept, and what it adds to a cold
  start. Each is a line in the spike.

### Code Mode

The script is data, as the 2026-11-26 design had it; only where it runs changes.

- **`code.run`** (`packages/core/src/operations/code.ts`) is unchanged: its schema, its
  description, its permission (`records:write`), its actors and its result. `host.runCode` goes
  through the Sandbox port to the function.
- **The invocation** carries the script, already built by the host (sucrase and the import rules,
  as now), and the run's token. Host modules are `codemode:ops` and the caller's gatekeepers, as
  now, answered by a `RunHost` that acts as the caller.
- **The key is client, user and runtime** (2026-12-15: superseded, see the amendment below). A script is new code every time, but `globalThis`
  survives in a warm environment. Keyed per user, what a script leaves behind can only be read by
  that user's next script, which could have read the same records anyway. A person running
  several scripts in a row gets warm runs. A key per script (always cold, about 1.5 s) is the
  alternative.
- **The entry imports each script as a module of its own** (a fresh file under `/tmp`), so one
  script's module scope is never another's.

> **Amended 2026-12-15: every run starts clean.** With one function per client (decision 13), a
> warm environment serves every user of the client, and a key per user can no longer choose the
> environment: `globalThis`, module scope and `/tmp` would carry from one user's run to another's.
> So each run of a client's code (a tool, an automation step, a manifest, a saved producer, a Code
> Mode script) runs in a new Node process inside the function, started ahead while the run before
> is answered and ended when its run is answered. The run's process has no `process` global, no
> Node built-in modules (and so no filesystem), and the narrowed `fetch`; the run's code directory
> is written by the function's own process, read-only, and a throwaway script's is deleted after
> its run. The door's token is per run, and a finished run's token is refused. What carries over
> in an environment is only the platform's: the code files of a key (no second fetch from the door)
> and Node's compile cache. The type checker, the platform's own code that runs none of the
> client's, stays loaded in the function's own process. A `node:vm` realm per run was weighed and
> not chosen: tightening a realm so that nothing of the main one is reachable (the host proxies,
> timers, `TextEncoder`, the promises they return) is harder to keep right than a process. The cost
> is a process per run, hidden by starting it ahead; ADR 0043's warm module state across runs of
> one key is given up. The conformance suite records the difference (its `AMENDED`), and
> `apps/sandbox/test/clean-runs.test.ts` shows two users' runs in a row on one warm environment.
- **One script per user at a time** is a lease in Postgres (a lease row in the client's schema, built by stage 68 step 4),
  named for the client and user as `CodeModeGate` was, with the same expiry: the script's timeout
  plus a margin, so a crashed caller cannot lock a user out. A second script while the lease is
  held answers `concurrency_limit`, as now.
- **The rate limit per user** is stage 68's rate limit, counted in the web process (stage 68 step 9), with today's numbers.
- **The other limits** (100 host calls, a 256 KB result, 200 `console` lines, 30 seconds) are
  enforced where they are now: the call count and the result size by `RunHost` and the executor,
  the time by the host's timer. `console` output is captured in the function and returned with
  the result, as now.

### The same contract inside

Lambda's Node has what Worker Loader's isolate did not: `process`, a filesystem, `fetch`. The
network rules make them harmless. The entry still narrows them, so that a pack's behaviour does
not change with the move:

- `fetch` and `connect` throw at once, as they do with `globalOutbound: null`. Without this a
  call would hang until the run's timeout.
- Node's globals are taken away from extension modules as far as is cheap. This keeps packs
  from coming to depend on them; the spec does not count it as protection.
- `console` output from extension code is dropped, or captured for Code Mode as now. The only
  logs a run has are those it wrote through `codemode:log`.
- **A conformance suite** of small extensions (a host call, an undeclared module, a network
  attempt, a timeout, a crash, a large result, module state, a Code Mode script) is written
  first and run against Worker Loader while it still exists. Its results there are recorded as
  the expected results; the local sandbox and the deployed function must give the same.

### Limits, cancellation, logs and the tail of a run

- **Time.** The host races its own timer against the invocation, with today's numbers. Lambda
  has no CPU-time limit, only wall time and memory, so `cpuMs` has no twin; it equals the
  timeout today, so nothing is lost.
- **Cancellation.** As now, the host stops waiting and closes `RunHost`, so the token is dead and
  the run can do nothing more. We know of no way to stop an invocation in flight (to be
  confirmed). The function's own timeout, the longest limit plus a margin, is the hard stop, and
  Lambda then discards the environment.
- **Memory** is a setting of the function, chosen in the spike. Running out is a crash.
- **Architecture.** arm64, like the box, unless the spike shows x86 starts faster.
- **Concurrency** is capped by the function's reserved concurrency. A throttled invocation is
  retried briefly, then fails as `rate_limited`, which does not count towards quarantine.
- **Errors.** A timeout and a crash map to today's `timeout` and `crashed`. Run history, the
  failure counter and quarantine are code above the port and do not change.
- **The tail.** Each invocation asks Lambda for the end of its log. From it the host keeps
  numbers only: cold or warm, initialisation time, duration, peak memory, stored on the run's
  row. The text is not stored, since a crash can quote record content (ADR 0320).
- **The function's log group** holds our entry's lines only (key, run id, timings), kept 14 days,
  in Sydney.

### The type checker, manifest evaluation and builds

- **Manifest evaluation runs extension code,** so it runs in the function: no host modules, no
  door needed beyond fetching modules, keyed by client and source hash.
- **The type checker runs in the function** too, keyed by client and the compiler's hash. It is
  our code reading text, so it could run on the box, but the box is a t4g.small that holds two
  fleets and their Postgres; the 3.5 MB compiler and its working memory are better kept off it.
  **If the spike shows its cold start above 3 seconds at the 95th percentile,** it runs instead in
  a worker thread of the host's worker process, loaded on first use with a time and memory
  limit, and step 4 records which and why.
- **Builds** (sucrase and the import rules) run in the host, as now.

### The builder's checks in a Lambda function

The checks run an extension's tests, which is running code we did not write, so they belong to
this stage. They are its last step, because they reuse the door and the network rules. They run
in a second function per fleet, "the checks function", built from the checks image (decision
26).

- **Tests run in Node vitest inside the function,** with the SDK's host modules faked in memory
  (`createTestHost` in `@composable-os/sdk/testing`, which already fakes `ops`, automations and
  gatekeepers). workerd and the Workers vitest pool are removed (decision 25), so the extension
  test config every pack uses (`defineWorkersTestConfig` in `@composable-os/config/vitest`)
  becomes a plain Node config, here or in stage 68 if it gets there first. `cos ext test` on a
  developer's machine runs the same config.
- **ADR 1092's rule is restated, not dropped.** It said an extension's code never runs in Node,
  because the container's Node held the checks server. Now: an extension's code never runs in a
  host process, or in any process that holds a credential, a client's data or the host's
  network. In the checks function it runs in Node inside a microVM of its own, with nothing to
  reach but its own run's door.
- **One invocation per run, never reused for another.** The function is in tenant isolation mode
  like the sandbox function, and the tenant id is the check run's id, so no execution environment
  serves two runs or two clients. ADR 1092's job process, process group, five-minute deadline,
  file rules (no dot-files, configs, `package.json` or `tsconfig` from the extension) and
  read-only toolchain carry over into the function unchanged.
- **Files in, answer out, through the door.** The host invokes the function with the run's token
  and its door address; the function fetches the files and the `declares` from the door and posts
  its answer there, as the sandbox function fetches modules. `declares` come from manifest
  evaluation in the sandbox function.
- **The deadline.** The job inside is killed at five minutes, as now. The function's own timeout
  is that deadline plus a margin, the hard stop, since an invocation cannot be stopped from
  outside. At the run's deadline, or when the builder's turn ends, the host stops waiting and
  ends the token, so the run can post nothing more, and the run answers as ADR 1092 says ("The
  checks took longer than 300 s and were stopped").
- **Its network** is the sandbox VPC's, the same as the sandbox function's: no route out, no VPC
  endpoint, no name resolution, security group egress only to the fleet's doors. Lambda pulls the
  image outside the VPC. The function's role can write its logs and nothing else.
- **Its limits** (15 minutes, up to 10 GB of memory and of `/tmp`) are above the checks' five
  minutes. Its memory is chosen in the spike.
- **The image** is built by the release from the tracked files, as ADR 1092 says, published to
  GHCR (decision 24) and copied into the account's ECR, where Lambda takes its images from
  (stage 70's concern). The release's image test keeps its checks: no internet, a read-only
  toolchain, a tested extension passes, a tool no test names is refused, a test that fetches
  fails. The image gains the Lambda runtime interface client, so it runs as a function.
- **What is deleted:** `cos-checks` (`apps/checks/src/worker.ts`, its `wrangler.jsonc`), the
  push to Cloudflare's registry (`checks-image-push`, `push-checks-image.ts`),
  `ensureContainers` and `containersUnavailable` in the deploy engine, the runner's
  `CHECKS_SANDBOX` binding and `keepChecksApart`. `COS_CHECKS_URL` stays for development.
- **Without the checks function** (a deployment that does not declare one, or development
  without the local server), the checks answer `not_run` and the dialog says so, as now.

### Local development and tests

The same entry runs in stage 68's local sandbox: a child process per key, speaking the same
invocation and door. The checks run as a child process too (the job the checks function runs), as
`COS_CHECKS_URL` does today. Neither has network rules, and the Node entry refuses to start with
them outside development and tests. The network boundary can only be proved deployed, so
criterion 3 runs in an AWS account.

### The security statement

- **Extension code, saved producers and Code Mode scripts** run in a Lambda execution
  environment, a microVM, in subnets with no route to the internet or to AWS's services and no
  name resolution. The code can open a connection to its fleet's door ports on the box and
  nowhere else, and a door answers only the token of a run in progress in that process. What the
  run may do there is decided in the host, by `RunHost`. The boundary is the microVM and those
  network rules.
- **An extension's tests** run in the checks function, a microVM of its own per run, in the same
  network, never reused for another run.
- **Part of the boundary is configuration** in the private repository's OpenTofu module, and a
  wrong rule weakens it. A check run from inside the function on every deploy is how a
  deployment proves it.
- **The code has a general-purpose runtime inside its box,** where Worker Loader gave it almost
  nothing. No two runs share a process, no two clients share an environment, and no two users
  share a Code Mode environment.

## Out of scope

- The two functions, the sandbox VPC, the peering, DNS Firewall, the account's ECR copy of the
  checks image, and running the boundary check on every deploy: stage [70](70-deploy-to-aws.md), in the private repository.
  This stage writes the check and a throwaway configuration for the spike.
- What `codemode:ai` and `codemode:<gatekeeper>` reach: stages
  [71](71-models-vectors-mail-on-aws.md) and [73](73-connections-on-aws.md). Until then they
  answer "not configured".
- A warm pool or provisioned concurrency, unless the spike shows they are needed.
- The rest of the Cloudflare deploy engine and the frozen fleet: stage 97.
- A client's own Worker-shaped code (stage 66's namespace): not extension code.

## Acceptance criteria

1. The spike's numbers and its verdict against decision 7's figures are recorded in this spec.
2. The conformance suite's results, recorded on Worker Loader before it was deleted, are the same
   on the local sandbox and the deployed function.
3. From inside the deployed sandbox function and from inside the checks function, each of these
   fails: a
   connection to a public address, a lookup of a public name, a call to an AWS endpoint with the
   role's credentials, a connection to the box's public listener, to Postgres and to the other
   fleet's door, and a call to the door with no token, an ended run's token and another run's
   token.
4. A pack's tool, an automation started by a record change, a manifest evaluation, a Code Mode
   script and a saved producer each run on the Node host through the function, and their run
   rows match those recorded on Worker Loader for the same input, timings aside.
5. A tool that loops forever ends as `timeout` at its limit, can make no host call afterwards,
   and three in a row quarantine its extension.
6. Two runs with different keys never execute in one environment, shown by a marker each leaves
   in module scope and in `/tmp`: two clients on one pack version, and two users' Code Mode
   scripts in one client.
7. Code Mode keeps its limits: a second script by the same user while one runs answers
   `concurrency_limit` (the Postgres lease), and the 101st host call, a result over 256 KB, a
   script past 30 seconds and a user over the rate limit are each refused as today.
8. The type checker gives the issues recorded on Worker Loader for the SDK's test extensions.
9. The builder's checks run in the checks function: a tested extension passes, a tool no test
   names is refused, a test that fetches fails, a test that never ends is stopped at the deadline
   with its issue, and a second check run, of the same client or another, never lands in the
   first run's environment (a marker in `/tmp`).
10. Each fleet's host can invoke its own two functions, and cannot invoke the other fleet's, or
    create or change any function.
11. The sandbox VPC has no VPC endpoint and no route out; both functions start without one.
12. Nothing of Worker Loader, the checker's Workers entry, `CodeModeGate`, `cos-checks` or its
    container remains in the repository, and workerd runs no extension test.
13. `docs/architecture.md`, `CONTEXT.md` and a new ADR carry the security statement, and ADRs
    0006, 0025, 0042, 0043 and 1092 are amended with a dated note.

## Dependencies

- Stage [68](68-host-on-node.md) (revised 2026-12-14): the Node entries (step 7), the Code Mode
  lease (step 4), rate limits in the process (step 9), the Sandbox port and the local sandbox
  (step 10), the test suites on Node (step 11).
- The AWS account (ADR 1310 decision 9), in ap-southeast-2, for the spike. Its Lambda concurrent
  executions quota must be raised from a new account's default before reserved concurrency can
  be set.
- The AWS SDK's Lambda client.

## Migrations and numbers

The build step that needs them claims a block in [`docs/parallel-work.md`](../parallel-work.md)
for the ADR and one migration: columns on `core_extension_runs` for cold or warm, initialisation
time and peak memory.

## Suggested build order

1. **The spike.** A hand-made function and a stub host on a t4g.small box, with the sandbox VPC
   peered to the box's, created by a throwaway OpenTofu configuration that is not kept in this
   repository. It measures, cold and warm, 200 samples each, at the median and the 95th
   percentile:
   - a tool call that makes one `ops` call, from the host's request to its answer;
   - an automation started by a record change, from the commit to its first step finished;
   - a Code Mode script that makes five `ops` calls;
   - a manifest evaluation of new source, the type checker cold, and all 18 packs installed on a
     fresh client;
   - 20 tool calls at once;
   - the checks function, cold, from the invocation to its first request at the door, and a
     whole check run of a pack's tests;
   - and it answers each "not verified" above and runs criterion 3's checks by hand.

   **Pass mark** (decision 7): the sandbox adds at most 100 ms to a warm tool call and 1.5
   seconds to a cold one at the 95th percentile, and a record-change automation's first step
   finishes within 5 seconds cold. **If it fails or tenant isolation mode does not fit:** stop
   and return to the owner with the numbers. The fallbacks to bring are provisioned concurrency
   for the keys customers wait on; a function per shipped pack version created by the deploy,
   never by the host; and, last, a sandbox service of our own in a container, which is a
   different security statement.
2. **The entry for Node** (`apps/sandbox`): loading modules, host-module proxies over the door,
   the narrowed globals. It runs in the local sandbox. The conformance suite, its expected
   results recorded on Worker Loader, and passing locally.
3. **The door and the Lambda implementation of the port:** tokens, the listener, invoke by key
   with the client in it, code when cold, error mapping, the tail and its migration. Criterion 4
   for tools, automations and producers.
4. **Code Mode, throwaway code and the checker:** Code Mode in the function with its key per user,
   the Postgres lease and rate limit; manifests of unsaved source; the type checker in the
   function, or in a worker thread if the spike said so. Criteria 7 and 8.
5. **Limits and failure:** timeouts, throttling, memory, quarantine parity. Criteria 5 and 6.
6. **Worker Loader deleted:** the Worker Loader implementation of the Sandbox port, the `LOADER`
   binding, `worker-code.ts`'s loader parts, the checker's Workers entry and whatever of
   `CodeModeGate` stage 68 left. Criterion 12 for these.
7. **The boundary check** as a script a deployment can run from inside the function, and the
   conformance suite against the deployed function. Criteria 2, 3 and 10 for the function.
8. **The checks in a Lambda function:** the Node test config for extensions, the checks image
   as a function, the job in it, files and answers through the door, the invocation and the
   deadline from the host; `cos-checks`, its container and the deploy engine's Containers code
   deleted. Criteria 9, 3, 10 and 11 for the checks function, and 12.
9. **Docs, the ADR and the amendments.** Criterion 13.

## Decided by this spec, open to override

- **Host calls go through a door on the invoking process,** with a per-run token (option A,
  agreed as decision 8).
- **One generic function per fleet; the host never creates functions.**
- **Reuse is tied to the sandbox key by tenant isolation mode,** if the spike confirms it.
- **The sandbox subnets are in a VPC of their own,** peered with the box's, so DNS Firewall can
  block names for the sandbox without blocking them for the box.
- **Code Mode's key is client and user,** so a person's scripts in a row run warm and no other
  user's script shares their environment.
- **The type checker runs in the function,** unless the spike shows its cold start above 3
  seconds; then in a worker thread of the host's worker process.
- **An extension's tests run in Node in the checks function,** with the SDK's fake host modules; ADR
  1092's rule becomes "never in a host process".
- **The checks function gets its files and posts its answer through the door,** not through S3
  or the invocation's payload.
- **A check run's tenant id is its run id,** so the checks function never reuses an environment.
- **Plain HTTP on the door.** TLS there is a setting to add if a reviewer asks for it.
- **`fetch` throws at once inside the function.**
- **Only numbers are kept from a run's tail.**
- **The function runs the Node version the host does,** if Lambda offers it; else the nearest.

## Questions for the owner

None open. The question of 2026-12-14 (the checks on Lambda or Fargate) is answered: decision 12
above.

## Status

Spec agreed (2026-12-14). Steps 2 to 6 are built on branch `aws/69-sandbox`, not yet merged,
offline (no AWS call: the local sandbox and a fake Lambda), before step 1's rerun reported. Each
build step changes its own line here (CONTRIBUTING.md, Working in parallel).

Deviation for steps 2 to 6, the amendment of 2026-12-15 ("every run starts clean", under Code
Mode above): each run of a client's code is a new process inside the function, so module state no
longer carries from one run to the next, as it could on Worker Loader (ADR 0043's note).

- **Step 1** — built — commit 17d29c81d — The spike: cold and warm latency, tenant isolation, the network checks, the checks function's start

  2026-12-15: the first run in the owner's account was refused tenant isolation mode for the account in ap-southeast-2; nothing measured, the resources destroyed. See [the spike's record](../research/lambda-sandbox-spike.md).
  2026-12-15, with a function per client (decision 13): passes decision 7 (a warm tool call adds 24 ms at p95, a cold one 768 ms, a record-change automation's first step 755 ms cold); no run crossed clients in 1,100; criterion 3 holds from inside the sandbox and checks functions, and criterion 10 for the box's role; a check run of a pack takes 2.4 s at p95. Deviation: the type checker is 6.8 s cold at p95, over the 3 s that would move it to a worker thread on the box, but it peaks at 400 to 600 MB and the box has about 400 MB left with two fleets, so it stays in the function. The throwaway configuration is destroyed.

- **Step 2** — built — commit 54946cc6e — The entry for Node and the conformance suite, recorded on Worker Loader
  `@composable-os/sandbox` (`apps/sandbox`): the function's entry (`src/function`, bundled by
  `pnpm --filter @composable-os/sandbox build` to `dist/function/index.mjs` and `run.mjs`, the
  package stage 70 ships), and the local sandbox that runs it in child processes, replacing
  `@composable-os/db/local-sandbox`. The conformance suite (`apps/runner/test/conformance`) was
  recorded on Worker Loader in Miniflare (wrangler 4.157.0) and runs on the local sandbox in the
  Node suite. Built before step 1's rerun reported. Deviations: the loop past its limit is not
  recorded (Miniflare does not enforce `cpuMs`); module state is amended to start clean on every
  run (below); values cross as JSON, so a `Date` arrives as its string.

- **Step 3** — built — commit 54946cc6e; commit 4c6c98a36; commit c1644a3ce — The door and the Lambda implementation of the port
  The door in each host process (`GET /code`, `POST /call`, a token per run that dies when the
  call returns or at its deadline; only `call` is callable). `lambdaInvoker` signs Invoke with
  `@composable-os/aws` (no SDK), reads the tail's REPORT as numbers only, migration 1765 keeps
  them per tool and manifest run (not per automation step, which records no run). The host reads
  the settings stage 70's engine writes: `COS_SANDBOX_FUNCTION_PREFIX` (function
  `<prefix>-<client>`), `COS_SANDBOX_VERSIONS` (client to published version, the Qualifier),
  `COS_SANDBOX_REGION`, `COS_SANDBOX_DOOR_ADDRESS`, `COS_SANDBOX_DOOR_PORT`; a client with no
  version is refused plainly (`cos client add` creates its function). Credentials come from the
  host's env (`COS_AWS_CREDENTIALS_FILE` once stage 70's `packages/aws` is merged). Deviations: a
  key's code is fetched by the function from the door once per environment, not carried in each
  invocation (the invocation stays small); the host has no function of its own, so code with no
  client is refused on a deployment; the contract's `sandbox.functionPrefix` and the docs for the
  settings are stage 70's (contract 2), not changed here; `COS_CHECKS_FUNCTION` and
  `COS_CHECKS_VERSION` are left to step 8.

- **Step 4** — built — commit 54946cc6e; commit c1644a3ce — Code Mode, throwaway code and the checker in the function
  Code Mode's script is throwaway code (`load()`), written per run and deleted after it; the type
  checker is the platform's own code (`ours: true`), kept loaded in the function's own process. A
  throwaway key per user is superseded by the amendment: every run is a new process.

- **Step 5** — built — commit 54946cc6e; commit 4c6c98a36 — Limits and failure
  The run's limit goes with the invocation; past it plus a second the run's process is killed and
  the run fails as a timeout. A throttled invocation is retried at 100, 300 and 900 ms, then fails
  `rate_limited`, which does not count towards quarantine; a function error is `crashed` and its
  text is not kept. Criterion 6 (two users of one client see nothing of each other) is shown
  locally by `apps/sandbox/test/clean-runs.test.ts`; step 7 shows it on the deployed function.

- **Step 6** — built — commit c1644a3ce — Worker Loader deleted
  The binding is `SANDBOX` everywhere; `keepLoaderApart` sends a client's calls to its own function (`forClient`). Deviation,
  criterion 12 only in part: the runner's Workers suites (products, two-client, accounting) still
  run packs in workerd, so `wrangler.test.jsonc` keeps a Worker Loader bound as `SANDBOX` and
  `RunHost` stays an `RpcTarget` and the checker a `WorkerEntrypoint` (the function's entry shims
  `cloudflare:workers`; Worker Loader refuses a plain class) until stage 73 step 9 moves those
  suites to Node.

- **Step 7** — built — commit e460624f0 — The boundary check and the suite against the deployed function
  Run on staging 2026-12-15 (0.1.99-beta.6, client `ghetto`): every item held. From inside the
  sandbox function and the checks function, a public address, a public name, AWS by name and with
  the function role's keys, the box's public and private listeners and Postgres all failed; the
  door refused no token, an ended run's token and a token no run holds (401) and answered the
  run's own; the host role invoked its own two functions (dry run) and was refused GetFunction,
  UpdateFunctionConfiguration and CreateFunction; the 11 conformance cases matched the recorded
  results. The other fleet's doors and functions were skipped (live not installed yet): run it
  again once live is up. CreateFunction's refusal was the cross-account role check, so the host
  role was also checked with IAM's policy simulator: an explicit deny of CreateFunction,
  UpdateFunctionCode, UpdateFunctionConfiguration and GetFunction, no PassRole. The first run
  found the checks image could not start on Lambda (`tini -s`: Lambda refuses a child subreaper),
  fixed by dropping tini. `cos fleet check --env <e> [--client <id>] [--no-conformance]` sends one SSM
  command: the box script adds the box's public listener (the instance metadata) and asks the
  fleet's worker inside its container (`docker exec <name>-worker node … cos.mjs boundary-check`,
  to a Unix socket only that container reaches), which runs, in `apps/app/src/node/boundary.ts`:
  the probe (`apps/sandbox/src/probe.ts`) from inside the client's sandbox function (a probe
  invocation, run in the function's own process with its real network) and from inside the checks
  function (a check run whose read is the targets and whose answer is the report); criterion 10
  from the host role's credentials (`checkHostPermissions`: dry-run invokes of its own functions
  allowed and of the other fleet's refused, GetFunction, UpdateFunctionConfiguration with a revision
  that never matches and CreateFunction with a role of no account refused by Lambda itself); and
  the conformance suite (moved to `apps/runner/src/conformance`) through the client's deployed
  function, each case against the recorded result. PASS, FAIL or SKIP per item; exits 1 on any
  failure. Docs: `docs/deploying-to-aws.md` (Checking the sandbox's boundary). Deviations: (1) the
  suite runs in the worker process, on request, not in the operator container: a function can call
  back only on the doors' ports, which web and worker hold, and the worker has the host role's
  keys; (2) "another run's token" is a token no run holds: a token is a run's only name at the door,
  so another run's can only be guessed; (3) a reset connection (ECONNREFUSED) counts as reached;
  (4) the function role's keys are kept in the function's own process for the probe before they
  leave the environment; (5) running the check on every deploy stays stage 70's (the engine does
  not call it yet); criterion 6 on the deployed function (two users' markers) is not part of the
  check.

- **Step 8** — built — commit 4ca8bccd9; commit 5efad1328; commit 14c91ae38; commit 207059984 — The checks in a Lambda function; cos-checks and its container deleted
  Extensions' tests on Node: `defineExtensionTestConfig` (`@composable-os/config/extension-test`,
  UTC, `fetch` refused at once), used by every pack, the SDK, `cos ext test` and the checks; no
  pack or the SDK needs the Workers pool. The checks image is the checks function: `src/lambda.ts`
  is its runtime interface client (Lambda's Runtime API, written here, not `aws-lambda-ric`, which
  needs a native build), one invocation then exit, `/tmp` emptied before and after; `src/function.ts`
  reads the run from the door (`GET /checks`, once), runs the job (process group, five-minute
  deadline) and posts the answer (`POST /checks`, once). Each run writes under `/tmp/cos-checks`
  with a `node_modules` of links to vitest, the SDK and the test config (vite's `.vite-temp` lands
  there); the tests get none of the function's environment. Host side in `@composable-os/sandbox`:
  the door's `/checks` path, `checksFunction` (token per run, ended at the answer or at deadline
  plus a minute), `lambdaChecksInvoker`; the Node host binds it as `CHECKS` from
  `COS_CHECKS_FUNCTION` and `COS_CHECKS_VERSION` (shared in a client's environment); the runner's
  `runChecks` uses it, `COS_CHECKS_URL` stays for development. The release builds the image for
  linux/arm64, proves it as Lambda runs it (`image:test`: no network, read-only but `/tmp`, a user
  owning nothing, four runs through a stand-in Runtime API and door, a marker one run leaves in
  `/tmp` not seen by the next), pushes it to GHCR and names it with `--checks-file` (the manifest's
  `checks`, which stage 70's engine already places). Deleted: `apps/checks/src/worker.ts`, its
  `wrangler.jsonc` and Workers types, `checks-image-push` and `push-checks-image.ts`,
  `ensureContainers`, `containersUnavailable` and the Cloudflare client's Containers calls, the
  manifest's `containers`, `--images-pushed`, `CHECKS_SANDBOX` and `keepChecksApart`.
  Deviations: (1) the host invokes the function as an event (202), not RequestResponse: the answer
  comes through the door, and the host holds no connection for five minutes (Node's fetch gives up
  waiting for headers at 300 s); the module should set `MaximumRetryAttempts: 0`
  (docs/deploying-to-aws.md, "What the checks function must be"); (2) no tenant isolation: one
  run per environment comes from the process exiting after each invocation and `/tmp` emptied,
  to be confirmed on AWS (step 7); (3) the extension's code now runs in Node in the job, so it
  could forge its own vitest report: the checks are a gate for the builder, the boundary is the
  function; (4) a product repository's release (`cos release build`) names no checks image yet,
  so its fleets' checks do not run until it can take the platform's record; (5) criteria 3, 9, 10
  and 11 for the checks function need the AWS account: proved here only locally and in the image
  test.

- **Step 9** — built — commit 14410e226 — Docs, the ADR and the amendments
  [ADR 1315](../adr/1315-pack-and-extension-code-in-lambda-as-built.md) records the stage as built
  and carries the security statement (one function per client, decision 13; no route out; the door
  and its tokens; every run a new process; the checks function; `cos fleet check`), with the spike's
  numbers. `docs/architecture.md` (Extensions: the security statement; Trust boundaries) and
  `CONTEXT.md` (sandbox function, door, checks function, boundary check) say the same. ADRs 0006,
  0025, 0042, 0043 and 1092 carry a dated note of 2026-12-15. Deviations: the ADR number is 1315,
  in block DH, whose row in `docs/parallel-work.md` is left as written (CONTRIBUTING.md); the
  statement says the deploy does not yet run `cos fleet check` (step 7's deviation 5) and that the
  runner's Workers suites still bind a Worker Loader until stage 97 step 4 (step 6's deviation).
