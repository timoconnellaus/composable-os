# ADR 1230: cos-runner's main module loads the runner at its first event

Status: accepted, 2026-12-11. Amends [ADR 0043](0043-extension-executor-and-stable-loader-ids.md)
(the runner's bundle budget, which now checks startup too). Keeps
[ADR 0615](0615-every-entry-decides-the-client.md)'s rule that a client's object holds only its client's
environment.

## Context

v0.1.0-beta.32's smoke install was refused by Cloudflare at the runner's upload: `10021: Script
startup exceeded CPU time limit` (1 s of CPU for the global scope). v0.1.0-beta.31 had passed.

Measured with `wrangler check startup` on the runner as the release builds it (`COS_HOST=crm`;
the release artifacts' `index.js` is byte for byte the local build's), on an M-series Mac, five
runs each:

| | main module as shipped | active CPU at startup | of it JavaScript and GC (mean) |
| --- | --- | --- | --- |
| beta.31 | 8,098 KiB | 312 to 512 ms | 285 ms |
| beta.32 | 8,108 KiB | 317 to 774 ms | 396 ms |

Between them the main module grew by 10.9 KiB and the same five modules were uploaded: neither
#872 nor #873 brought screens, design fixtures or React into the runner, and the difference in
startup is within the runs' spread. The cause is older and grows with every operation:
`src/index.ts` imported `@composable-os/core` and everything else at load, so the global scope
ran all of packages/core: about 770 operations' zod schemas (`core/operations` alone about 150 ms
here), the registry's checks of each, the A2UI catalogue's JSON Schemas for `a2ui.show`'s
description, the SDK's schemas, pg and kysely. On Cloudflare's CPUs that was near the limit, and
beta.32 crossed it.

## Decision

1. **The main module is shells.** `apps/runner/src/index.ts` (wrangler's `main`) exports, under the
   same names, a class for each class of the runner the runtime instantiates (the default entry,
   the Durable Objects, the Workflows, the minted entrypoints, the fake gatekeeper's classes). It
   imports only `cloudflare:workers`. The runner's code is `src/runner.ts` (what `index.ts` was),
   loaded with `import()` once per isolate, at its first event; wrangler bundles it into the same
   main module, run when imported.
2. **A shell forwards and builds nothing else.** Constructed by the runtime, it builds the real class
   with the same `ctx` and `env` at its first call and forwards each of the class's methods (RPC,
   `fetch`, `queue`, `scheduled`, `alarm`, a Workflow's `run`). A Durable Object's shell gives its
   base no `env` and keeps the runtime's in a private field to build the real class, a
   `ClientDurableObject`, so nothing holds the host's environment as `this.env` (ADR 0615).
   `realOf(shell)` hands a test the real instance.
3. **Checks.** `apps/runner/test/entry.test.ts` fails when a class of `runner.ts` the runtime
   instantiates has no shell, or a shell does not forward one of its methods. The bundle budget
   (`apps/runner/scripts/bundle-budget.mjs`, run by the runner's tests) fails when `index.ts`
   imports anything but `cloudflare:workers` at load, and when the global scope's JavaScript and
   garbage collection, profiled with `wrangler check startup`, take over 100 ms. The runner with
   `import "./runner.ts"` added to `index.ts` measures 609 ms and fails both.

## Consequences

- Startup measures 40 to 93 ms active (five runs), of it about 20 ms JavaScript and GC; the main
  module is 8,113 KiB. What runs at startup no longer grows with core.
- The first event an isolate serves pays for loading the runner (what startup paid before, about
  0.3 to 0.5 s of CPU here), within that event's CPU limit. Every later event in the isolate does
  not.
- An error in `runner.ts`'s global scope fails the first event, not the upload. The runner's tests
  load it and the release's smoke install calls the runner, so such an error stops a release
  there. What `runner.ts` logs at load (a pack the deploy named that the release does not carry)
  is logged at the first event.
- A method added to a class the runtime instantiates is added to its shell's list in `index.ts`;
  the entry test names it when it is not.
- `scripts/check-module-env.mjs` lists `index.ts` among the host's own object classes (its shells
  are not clients' objects) and `runner.ts` as the module that reads `deploymentEnv`.

## Note, 2026-12-15 (stage 68 step 7, ADR 1310)

The runner no longer runs as a Worker: the Node host constructs its entry in process and calls it
as a function (`apps/app/src/node/host.ts`). The lazy main module existed for Cloudflare's upload
budget and is gone: `apps/runner/src/index.ts` and its shells, `realOf`, `apps/runner/test/entry.test.ts`
and the bundle budget (`apps/runner/scripts/bundle-budget.mjs`) are deleted. What `runner.ts` set up
at load from the module-level `env` (`deployment-env.ts`, also deleted) is `startRunner(env)`, which
the host calls once at start. Until stage 68 step 11 moves the runner's suites to Node, its Workers
test pool loads `apps/runner/test/worker.ts`, which exports the classes and starts the runner.

## Amended 2026-12-15 (stage 68, ADR 1311): history

This decision is history: no Worker of the runner is uploaded, so there is no global scope for
Cloudflare to time. The runner's code is loaded with the host's process and started once
(`startRunner`). The runner's suites run in Node (`apps/runner/vitest.node.config.ts`); the files
still on the Workers pool are listed in `apps/runner/test/on-workers.ts`, each with the stage that
moves it. [ADR 1311](1311-the-host-on-node.md) records the processes.
