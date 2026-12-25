# ADR 1315: Pack and extension code in Lambda, as built

Status: accepted, 2026-12-15 (stage [69](../stages/69-lambda-sandbox.md), step 9). Records what
stage 69 built under [ADR 1310](1310-one-target-aws.md) (decisions 18 to 21, 25 and 26) and the
stage's decision 13, and what its build decided that the spec left open. Amends, by dated notes,
ADRs [0006](0006-dynamic-runtime-cloudflare-computer.md),
[0025](0025-extension-authority-and-runtime.md), [0042](0042-code-mode.md),
[0043](0043-extension-executor-and-stable-loader-ids.md) and [1092](1092-the-checks-sandbox.md).
Its migration is 1765 (step 3). The spike's numbers are in
[`../research/lambda-sandbox-spike.md`](../research/lambda-sandbox-spike.md).

## Context

Until stage 69, pack code, extension code, saved producers, Code Mode scripts and the TypeScript
checker ran under Worker Loader in `cos-runner`, with `globalOutbound: null` and `env: {}`, and the
builder's checks ran in a Cloudflare container (`cos-checks`). ADR 1310 made AWS the one target, so
neither exists there. Decision 18 put the code in a Lambda function with no network, one call per
run; decision 26 put the checks in a second Lambda function built from the checks image. The spec
planned one function per fleet in Lambda's tenant isolation mode. The account was refused that
mode in Sydney, and the owner chose a function per client instead (the stage's decision 13).

## Decision

1. **One sandbox function per client.** Each client of a fleet has its own function,
   `<functionPrefix>-<client>` (the deployment contract's `sandbox.functionPrefix`), made by
   `cos client add` from the release's `sandbox/sandbox.zip` (nodejs24.x, arm64, 1024 MB) and
   deleted by `cos client remove` with its log group. The function is the isolation key: a
   warm environment serves only the client whose function it is, because no other client's runs
   are sent to it. The host never makes, changes or deletes a function; it may only invoke its own
   fleet's, at the version `/<name>/release` names (`COS_SANDBOX_VERSIONS`). Moving to tenant
   isolation mode once there are many clients is issue #920.
2. **No route out.** Both functions sit in sandbox subnets in a VPC of their own, peered with the
   box's: the route table has only the VPC's local route (no internet gateway, no NAT, no VPC
   endpoint), and Route 53 Resolver DNS Firewall on that VPC blocks every name. The functions'
   security group allows egress only to the box's private address on the fleet's door ports, and
   the box's security group opens those ports only to that group. Postgres, the box's CloudFront
   listener and the other fleet's doors are closed to it. The functions' role can write their logs
   and nothing else; its keys are visible to the code and reach no AWS endpoint, since none is
   routed. Lambda fetches the package and the checks image outside the VPC, so nothing in it needs a
   name. This is configuration in the private repository's OpenTofu module.
3. **The door and its tokens.** Each host process that runs code (web and worker; never
   connections) has a second listener, the door, bound to the box's private address. It answers
   `GET /code` (a key's modules), `POST /call` (`{ module, method, args }` for the run's `RunHost`)
   and the checks' `GET` and `POST /checks`, and nothing else. A request must carry a token: random,
   made for one run, held in memory beside that run's `RunHost`, and ended when the run is answered
   or passes its deadline. A request with no token, an ended run's or one no run holds is refused
   (401 or 403). The code can
   read its own run's token; that gives it exactly what the run may do. The invocation carries the
   invoking process's own door address, because the `RunHost` is in that process's memory. Plain
   HTTP inside the two VPCs. Values cross as JSON.
4. **Every run is a new process** (the stage's amendment of 2026-12-15). With one function per
   client, a warm environment serves every user of that client, so nothing one run leaves may be
   seen by the next. Inside the function each run of client code (a tool, an automation step, a
   manifest, a saved producer, a Code Mode script) runs in a new Node process, started ahead while
   the run before is answered and ended when its own is answered. The run's process has no
   `process` global and no Node built-in modules, so no file system; `fetch` and `connect` throw at
   once, as they did under `globalOutbound: null`; `console` output is dropped, or captured for Code
   Mode. The run's code directory is written by the function's own process and is read-only to the
   run; a throwaway script's is deleted after it. What carries over in an environment is the
   platform's only: the code files of a key (so the door is not asked again) and Node's compile
   cache. A `node:vm` realm per run was weighed and refused: closing every path to the main realm
   is harder to keep right than a process. ADR 0043's warm module state across runs is given up.
5. **Code Mode** runs in the same function, its script throwaway code (`load()`), built by the host
   as before and run as the caller. One script per user at a time is a lease row in the client's
   schema (`code-mode-lease.ts`, stage 68 step 4) with the script's timeout plus a margin as its
   expiry; the rate limit per user is counted in the web process (stage 68 step 9). Its other
   limits (100 host calls, a 256 KB result, 200 `console` lines, 30 seconds) are unchanged and
   enforced where they were.
6. **Limits and failure.** The run's limit travels with the invocation; the host races its own
   timer against it; past the limit and a second more the run's process is ended and the run fails
   as `timeout`. A throttled invocation is tried again at 100, 300 and 900 ms, then fails as
   `rate_limited`, which does not count towards quarantine. A function error is `crashed`, and its
   text is not kept. From the invocation's log tail the host keeps numbers only (cold or warm,
   initialisation time, duration, peak memory) on the run's row (migration 1765), for tool and
   manifest runs. Run history, the failure counter and quarantine are code above the port and did
   not change.
7. **The type checker stays in the function**, as the platform's own code (`ours`), kept loaded in
   the function's own process. It is 6.8 s cold at the 95th percentile, over the spec's 3 s mark for
   moving it to a worker thread on the box, but it peaks at 400 to 600 MB and the box has about
   400 MB to spare with two fleets.
8. **The checks function.** One per fleet, built from the checks image (`apps/checks`), whose own
   runtime interface client (`src/lambda.ts`, Lambda's Runtime API written here) takes one
   invocation and exits, emptying `/tmp` before and after, so no environment serves a second run.
   The host invokes it as an event with the run's door and token alone (no retry,
   `MaximumRetryAttempts: 0`); the function reads the run's files from the door once, runs the job
   (its own process group, killed at five minutes) and posts the answer there once. The host ends
   the token at the answer or a minute past the deadline. An extension's tests run in Node vitest
   (`defineExtensionTestConfig`, `fetch` refused at once), the config every pack, the SDK and
   `cos ext test` use; workerd runs no extension test.
9. **ADR 1092's rule, restated.** An extension's code never runs in a host process, or in any
   process that holds a credential, a client's data or the host's network. In the checks function
   it runs in Node inside a microVM of its own. It could forge its own vitest report there: the
   checks are a gate for the builder, and the function is the boundary.
10. **The boundary is proved on the deployed fleet** by `cos fleet check --env <e> [--client <id>]
    [--no-conformance]` (`apps/app/src/node/boundary.ts`, the probe in `apps/sandbox/src/probe.ts`),
    run by the fleet's worker inside its container through one SSM command. From inside a client's
    sandbox function and the checks function: a public address, a public name, AWS by name and with
    the function role's keys, the box's public and private listeners, Postgres and the other
    fleet's doors must each fail; the door must refuse no token, an ended run's and one no run holds,
    and answer the run's own. From the host role: its own two functions may be invoked (a dry run),
    the other fleet's may not, and getting, changing or creating a function is refused by Lambda.
    Then the conformance suite (`apps/runner/src/conformance`) through the client's function, each
    case against the results recorded on Worker Loader before it was deleted. It held on staging on
    2026-12-15. The deploy does not run it yet.
11. **Locally** the same entry runs in child processes (`localSandbox`, `COS_SANDBOX=local`), and
    the checks as a child process (`COS_CHECKS_URL`). Neither has network rules; both are allowed
    only in development and tests, and neither is a boundary.
12. **Deleted:** Worker Loader's implementation of the port, the `LOADER` binding, the loader parts
    of `worker-code.ts`, the checker's Workers entry, `CodeModeGate`, `cos-checks` and its
    container, the push to Cloudflare's registry, `ensureContainers`, `containersUnavailable`,
    `CHECKS_SANDBOX` and `keepChecksApart`. One exception: the runner's Workers test suites
    (products, two-client) still bind a Worker Loader as `SANDBOX` in `wrangler.test.jsonc`, and
    `RunHost` stays an `RpcTarget` for them, until stage 97 step 4 moves them to Node.

## The security statement

- **Pack code, extension code, saved producers and Code Mode scripts** run in a Lambda execution
  environment, a microVM, in the client's own sandbox function, in subnets with no route to the
  internet or to AWS's services and no name resolution. The code can open a connection to its
  fleet's door ports on the box and nowhere else, and a door answers only the token of a run in
  progress in that process. What the run may do there is decided in the host, by `RunHost`, as the
  extension's principal or the script's caller. The boundary is the microVM and those network
  rules; nothing inside the function is trusted to enforce anything.
- **No two clients share an environment** (a function each), **and no two runs share a process**
  (a new process per run), so no run sees what another left, a user's or another client's.
- **An extension's tests** run in the checks function, a microVM of its own per run, in the same
  network, never reused for another run.
- **Part of the boundary is configuration** in the private repository's module, and a wrong rule
  weakens it. `cos fleet check` is how a deployment proves it, from inside both functions.
- **The code has a general-purpose runtime inside its box,** where Worker Loader gave it almost
  nothing. The narrowed globals keep packs from coming to depend on Node; they are not counted as
  protection.

## Measured (2026-12-15, a function per test client, arm64, 1024 MB)

| Measure | p95 |
| --- | --- |
| A warm tool call, one `ops` call | 24 ms |
| A cold tool call | 768 ms |
| A record-change automation's first step, cold | 755 ms |
| A Code Mode script of five `ops` calls, warm / cold | 32 / 449 ms |
| The type checker, warm / cold | 2,598 / 6,849 ms |
| A whole check run of a pack in the checks function | 2,381 ms |

Against ADR 1310 decision 19 (100 ms warm, 1.5 s cold, 5 s for an automation's first step): pass.
In 1,100 runs over up to four client functions no run reached another client's function. An idle
environment was cold again after about a minute.

## Consequences

- A burst of runs means cold starts: Lambda gives each concurrent invocation its own environment.
  No provisioned concurrency; the spike's second burst of 20 was warm at 35 ms each.
- `cos fleet upgrade` publishes every client's function, so a deploy's time grows with the number
  of clients; `cos client add` takes the function's creation with it. Issue #920 is the way back to
  one function per fleet.
  (2026-12-22: the issue's plan was checked against the code and AWS's documentation,
  [`../research/lambda-tenant-isolation-check.md`](../research/lambda-tenant-isolation-check.md),
  and the move is proposed, not agreed, as [stage 131](../stages/131-sandbox-tenant-isolation.md).)
- A process per run costs a Node start, hidden by starting the next one ahead; a pack that kept
  state in module scope between runs no longer can, which ADR 0043 already told authors not to do.
- A product repository's release names no checks image yet (stage 69 step 8, deviation 4), so its
  fleets' builder checks answer that the tests did not run until it can carry the platform's.
- Running `cos fleet check` on every deploy, and against live once live is installed, are stage 70's
  and stage 97's.

## Amended 2026-12-25 ([ADR 2600](2600-proved-packs-run-in-the-host-process.md))
Point 9's rule, "an extension's code never runs in a host process", holds for every extension but
one kind: a shipped pack that the release lists as proved and the deployment names in
`COS_IN_HOST_PACKS`, run from the code compiled into the release. The setting is empty by default.
For such a pack a run is not a new process and is not stopped if it never waits; ADR 2600 lists
what is lost. Nothing here changes for runtime extensions, Code Mode, saved producers, builds, the
type check and the checks function.
