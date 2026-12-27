# ADR 0043: Extension executor and stable loader ids

Status: accepted, 2026-11-04 (runtime rework after the Cloudflare cost audit). Amends ADRs 0006,
0025, 0040 and 0042. Decides D1 and D2 of
[`docs/research/cloudflare-cost-audit.md`](../research/cloudflare-cost-audit.md).

## Context
Stage 3 ran every execution (tool runs, manifest evaluation, Code Mode, type checks) through
`@cloudflare/computer`'s `worker-javascript` backend inside the one `ExtensionWorkspace` Durable
Object. Two problems came out of the cost audit:

- **F1.** The backend calls `LOADER.load()` with no id. Each execution is a new billed Dynamic
  Worker ($0.002 a day beyond 1,000 a month) with a cold start that parses the 470 KB SDK bundle.
  Stage 5 automations would make that about $180–600 a month. Wrapping the backend with `get()` was
  not safe: its runtime re-patches `Date`, `Math.random`, timers and `fetch` on every evaluation,
  so a reused isolate would stack the patches.
- **F2.** The DO serialised every execution in the deployment behind one queue, about 1–5 runs a
  second for the whole org. Code Mode, type checks and listing queued behind it too.

Worker Loader's documented contract
([API](https://developers.cloudflare.com/dynamic-workers/api-reference/),
[pricing](https://developers.cloudflare.com/dynamic-workers/pricing/)): `get(id, callback)` caches
isolates by id, and the callback runs only when no isolate with that id is loaded. The same id
must always return the same code. A unique Dynamic Worker is "Worker ID and code", counted per day;
`load()` or no id counts one per invocation. Warm reuse is likely but never guaranteed.

## Decision

**The rule.** Anything that runs more than once gets its Dynamic Worker from
`LOADER.get(stableId, …)`. The id is deterministic. Only throwaway code, Code Mode scripts, uses
`LOADER.load()`.

| Worker | Id | Inputs hashed into it |
| --- | --- | --- |
| Tool run (and stage 5 steps) | `ext:<id>:<commit12>:<hash>` | extension id, commit, sorted host-module set, `RUNTIME_HASH`, `SDK_HASH`, supported contract versions, compatibility date and flags |
| Manifest evaluation | `manifest:<id>:<hash>` | extension id, a content hash of the source files, the same runtime key |
| Type checker | `tsc@<typescript version>+<checker hash>` | the bundled compiler, SDK declarations and checker entry |
| Code Mode script | none (`load()`) | new code every time |

`scripts/bundle.mjs` computes `RUNTIME_HASH` from the SDK bundle, sucrase's version, `build.ts`
and the entry module source (`src/executor/worker-code.ts`), so a release that changes what a
build produces changes every id.

**Our own executor** (`apps/runner/src/executor/`) replaces the computer backend for execution.
`@cloudflare/computer` stays for the workspace filesystem and git only.

- **Fixed entry module.** A `WorkerEntrypoint` with `evaluateManifest()` and
  `runTool(request, host)` (stage 5 adds `runStep`). Its text depends only on the declared
  host-module set, which is part of the id. It patches no globals, so a warm isolate starts every
  run the same way.
- **Per-run context as RPC arguments.** The request carries the tool, input, version, run id and
  deadline. `host` is a per-run `RpcTarget` (`RunHost`) that holds the principal, the declared
  modules and permissions, the deadline, and the run's logs and operations. Its
  `call(module, method, args)` is the only way to reach the CRM. The worker gets `env: {}` and
  `globalOutbound: null`. Host modules are not `env` service stubs: a stub would need the
  principal baked into the worker (breaking the rule above) or supplied by the untrusted code.
- **ADR 0025's guarantees, unchanged.** No network (`globalOutbound: null`). Only declared host
  modules: the entry wires only those, and `RunHost` refuses any other. `codemode:crm` is gated as
  the extension principal (actor `extension`). There is a wall-clock deadline (30 s tools, 10 s
  manifests, 30 s Code Mode) with a matching `limits.cpuMs`. On timeout or the end of a run,
  `RunHost` is closed, so a run that is still executing cannot act. Run history, the failure
  counter, quarantine and rollback are unchanged.
- **Isolation.** Two runs on one warm worker share module state, which is ADR 0025's accepted
  caveat: one id is one extension version, so the same principal. They never share run state,
  which lives in each run's `RunHost`. Tests prove that globals are the same objects before and
  after runs, that logs stay per run, including for concurrent runs, and that the worker is
  actually reused.

**Execution out of the workspace DO (D2).**

- Tool runs, manifest evaluation, type checks and Code Mode run in the caller's isolate: ros-runner's
  stateless entrypoint, and from stage 5 a Workflow step.
- The DO keeps git, working copies and two caches. Only git mutations are serialised.
- A tool run reads its `core_extensions` row from D1 and calls `LOADER.get`. It touches the DO only
  when no isolate is warm, to fetch the cached build in the callback.

**Builds by content hash.**

- A build is the sucrase transpile and import rules (`build.ts`) plus the type check.
- It is cached in DO storage under a hash of the source files, `RUNTIME_HASH` and
  `CHECKER_HASH`. A commit maps to its source hash once.
- The work runs in the caller, not the DO. `extension.check` on a working copy and
  `extension.propose` of the same files share one build, one type check and one manifest worker.
- The cache keeps the 200 most recent builds. The stage 3 `/build/` directories are removed once.

**The type checker** runs in its own Dynamic Worker:

- The compiler, the SDK declarations and `src/checker/entry.ts` are bundled into `checker.txt`.
- ros-runner ships `checker.txt` as a Text module, so it never parses the 3.5 MB compiler.
- The SDK bundle is a Text module too.

**Code Mode** (ADR 0042) runs in the stateless entrypoint with `LOADER.load()`, and the script
source goes straight into the worker (no more `/code/<uuid>` directories). Its limits:

- **Permission:** `code.run` needs `records:write`.
- **Concurrency:** one script per user at a time. A `CodeModeGate` DO per user (`getByName(userId)`)
  holds a lease that expires after the timeout plus 5 s. A second run fails with `rate_limited`.
- **Rate limit:** the `CODE_MODE_RATE_LIMIT` Workers Rate Limiting binding in ros-app, keyed per
  user. `withCodeModeRateLimit` wraps ros-app's host.

**Smaller audit fixes in the same change:**

- `extension.list` reads directory names plus a stored dirty flag. There are no per-file reads and
  no git status.
- `extension.write` and `extension.eject` return paths, not contents.
- `extension.read` reads only what it is asked for.
- Proposal diffs are bounded: 8M LCS cells per proposal. The stored diff is capped at 500 KB
  (`capDiff`), and files past the cap keep their path and counts.
- The `build` role's summary is cached by (extension, commit, base) and runs outside the DO.
- Migration 0070 drops the unused `core_extension_proposals_ext_idx`.

## Measurements (local workerd, `apps/runner/test`)

| | Before | After |
| --- | --- | --- |
| Loader calls per tool run | 1 `load()`, a new billed Dynamic Worker each time | 1 `get()`, with the same id on every run of a version: one unique Dynamic Worker per version per day |
| Code Mode | 1 `load()`, plus a directory written and deleted in the DO | 1 `load()`, with no DO |
| 20 concurrent tool runs (each one `crm.call` and a 50 ms wait) | 1,452 ms (13.8 runs/s), serialised | 82 ms (244 runs/s) |
| One warm tool run | 71 ms | 55 ms |
| ros-runner main module | 10,348 KiB (2,069 KiB gzip for the whole upload) | 3,368 KiB. The whole upload is 7,768 KiB (1,772 KiB gzip), with the compiler and the SDK in Text modules |
| Type check of the example, cold | 203 ms, plus about 130 ms to load the compiler in ros-runner | 281 ms in the checker worker, including loading the compiler |
| Type check of the example, warm | about 110 ms | 97–121 ms |
| `extension.check` again on unchanged source | a full build and type check | 2 ms (cache hit) |
| `check` then `propose` of the same files | 2 builds and 2 type checks | 1 |

## Consequences

- Stage 5 automations must use the same executor (`runStep` on the fixed entry, the same id
  scheme). They must never use `load()`.
- A Worker request can have 4 Dynamic Workers in flight, and a DO 10. Nested tool calls stay well
  under that.
- If a `get()` callback fails (a commit that no longer builds), the run fails with code `build`.
  Worker Loader does not document whether it caches a failed callback. The failure is
  deterministic for that id, so either way the result is the same.
- Module state survives across runs of one version. Extension authors must not keep per-call
  state in module scope. The SDK README now says so.
- Upstreaming a reuse-safe mode (a `loaderId` option) to `cloudflare/computer` remains a possible
  follow-up (audit D1, option a). Nothing here depends on it.

> Amended 2026-11-05: the ros-runner main-module budget is raised from 4,096 to 5,120 KiB (stage 5's automation engine reached 4,221 KiB; stage 7a's AI SDK adds about 1.1 MB). The rule that the TypeScript compiler must not be in the main module is unchanged.

> Amended 2026-11-06 (stage 17 W6, ADR 0346): saved A2UI producers are a fourth stable id, `a2ui:<name>@<version>:<hash>`, hashing the version, its source, the entry module and the compatibility date. They run on `LOADER.get`, with a fixed entry that patches no globals, and the viewer's host as a per-run argument.

> Amended 2026-11-23: **the budget measures the module that ships, minified for whitespace only.**
> - **The build.** `apps/runner/scripts/build.mjs` builds cos-runner for every path that ships it:
>   wrangler bundles it as before (`deploy --dry-run --outdir`, the product's alias), then esbuild
>   rewrites the main module with `minifyWhitespace` only. Nothing is renamed and no syntax is
>   rewritten, so function and class names, `keep_names`, operation and tool names, strings and
>   template contents (the Dynamic Workers' entry modules among them) are as wrangler emitted them.
>   Parsed with acorn, the two modules' syntax trees are identical (1,060,588 nodes, positions,
>   quote style and redundant parentheses aside). The Text modules (`checker.txt`,
>   `sdk-bundle.txt`, `shipped.txt`) are copied byte for byte. The source map is chained through
>   wrangler's to the original sources (`index.js.map`).
> - **Where it ships.** `pnpm build` (so the release, ADR 0160, and `cos deploy`, the installer and
>   the updater, which deploy release modules) and `scripts/deploy.mjs`, which now uploads that
>   output with `--no-bundle` and uploads its source map too (`upload_source_maps`). The dry run
>   shows the same three Text modules and main module as the release. `wrangler dev` and the tests
>   still bundle the sources unminified. A release still drops source maps (ADR 0160), as it did
>   before; its builds are reproducible, so rebuilding the release commit gives the exact map.
> - **Sizes** on `main` at 57be31f8: the main module was 7,578 KiB (1,510 KiB gzip) and is 5,531
>   KiB (1,269 KiB gzip). The whole upload was 12,822 KiB (2,867 KiB gzip, wrangler's figures) and
>   is 10,775 KiB (2,629 KiB gzip). The map is 16,610 KiB (3,797 KiB gzip).
> - **The budget** is 7,168 KiB of the shipped main module, set from an experiment: a scratch entry
>   that re-exports `src/index.ts` and imports `typescript` made the shipped main module 13,002 KiB
>   (+7,471 KiB; unminified, 18,409 KiB). That accident fails by about 5.8 MB, and the compiler
>   markers catch it at any size. The script also fails on React's element symbols in the main
>   module, on an upload (the main module and its Text modules) over 32 MiB, and on a source map
>   over 7.5 MiB gzipped. Earlier numbers in this ADR and in the script are unminified and are not
>   comparable with the new budget.
> - **Platform limits**, checked 2026-11-23: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
>   (updated 2026-11-19): a Worker's size is 64 MiB uncompressed on the Free and Paid plans, there
>   is no compressed limit (wrangler's gzip figure is for reference only), and the global scope
>   must parse and run within 1 second at startup (error 10021). [Source maps](https://developers.cloudflare.com/workers/observability/source-maps/)
>   (updated 2026-10-23): 15 MiB gzipped, 60 MiB uncompressed. The upload and map budgets are half
>   of those. Startup time is reported only by a real upload (`startup_time_ms`), so no check here
>   measures it; whitespace minification can only shorten the parse.

> Amended 2026-12-01: **sucrase is a module of its own, loaded on first use.** `origin/main` at
> baf90411 measured 7,645 KiB of the 7,680 KiB budget. What filled it (wrangler's metafile,
> unminified, 10,223 KiB in all): packages/core 5,307 KiB (operations/ 2,339 of it),
> `@cloudflare/computer` 838, zod 833 (401 of it every locale: zod's ESM entry re-exports them as
> `z.locales`, which esbuild cannot tree-shake), kysely 578, sucrase 493, packages/sdk 466, the AI
> SDK about 680.
>
> sucrase only transpiles extension source, Code Mode scripts and producers. `scripts/bundle.mjs`
> prebuilds its `transform` into `src/generated/sucrase.js` (minified, 204 KiB), `src/sucrase.ts`
> imports it with `import()`, and `wrangler.jsonc` keeps it a module of its own
> (`find_additional_modules` with one ESModule rule), so the main module neither carries it nor
> parses it at startup. `buildExtension` (packages/extension-check, private) now takes the
> `transform` it uses; `cos ext check` passes the package's. With `find_additional_modules` on,
> wrangler names the Text modules by path (`generated/checker.txt`) rather than by hash; the
> release reads the output directory recursively and `scripts/deploy.mjs` already uploaded with
> it on. The budget script now also fails on sucrase in the main module or a missing `sucrase.js`.
> The main module is 7,286 KiB shipped, 394 KiB under the unchanged budget.
>
> zod's locales (about 305 KiB shipped) were not removed: a pnpm patch dropping the namespace broke
> Starlight, which imports `locales` from `astro/zod`. Removing them from the runner alone would
> need its own build of zod for the runner's bundle.
>
> **Amended 2026-12-02 (0.1.0-beta.22's upgrade failure).** With `find_additional_modules` on,
> wrangler keeps a Text module's import as written too, not only sucrase's: `index.js` shipped
> `"../generated/checker.txt"`, `"../generated/sdk-bundle.txt"` and `"./shipped.txt"`, which
> resolve to no uploaded module from `index.js`, and Cloudflare refused the version (10021,
> "Invalid module specifier"). The release carried the modules and the uploader sent them as text;
> the specifiers were wrong. The three Text modules are now imported once, in
> `src/generated-text.ts` at `src/`'s top, where each specifier is the module's name. The release
> build (`scripts/release/module-imports.ts`) and the bundle budget now fail when any relative
> import in a Worker's modules names no module of its upload, or one of another type.

## Amended 2026-12-10 (stage 67, ADR 1101): Postgres, not D1

Where this ADR says D1, read the client's Postgres schema, which the host reaches through
Hyperdrive; the decision stands.

## Amended 2026-12-11 (ADR 1230): startup is checked

Where this ADR says no check measures startup time, read: the bundle budget profiles the global
scope with `wrangler check startup` and fails over 100 ms of JavaScript and garbage collection, and
the runner's main module (`src/index.ts`) is shells that load the runner's code
(`src/runner.ts`) at the first event. v0.1.0-beta.32's runner was refused at upload for its
startup CPU (10021).

## Amended 2026-12-15 (stage 68, ADR 1311): the Sandbox port, and no bundle budget

The rule stands: code that runs more than once is asked for by a stable id, and only Code Mode's
script is throwaway. What it runs on changed. `LOADER` is now the Sandbox port
(`@composable-os/db/sandbox`), which keeps the Worker Loader's shape (`get(key, code)`,
`load(code)`, the checker by its own key) so the executor, the checker and Code Mode did not change.
On the Node host its implementation is the local sandbox, a child process per key
(`@composable-os/db/local-sandbox`), allowed only in development and tests and not a boundary; a
deployment's is the Lambda function of stage 69, where ADR 1310 decision 18 sets the boundary.
The per-run host object's `call(module, method, args)` stays the code's only way out. The runner is no longer uploaded as a Worker, so its main-module budget and the startup check are
deleted with `apps/runner/scripts/bundle-budget.mjs` (ADR 1230's note of the same day). The text
modules (the SDK bundle, the checker, the shipped packs) are still bundled as text.

## Amended 2026-12-15 (stage 69 steps 2 to 6): the sandbox function, and no state between runs

The Sandbox port is bound as `SANDBOX` and implemented by `@composable-os/sandbox` (`apps/sandbox`):
on a deployment each client's own Lambda function, invoked by name (stage 69 decision 13); in
development and tests the same entry in local child processes (`localSandbox`, which replaces
`@composable-os/db/local-sandbox`). The stable id still names the code, and the function keeps a
key's code on disk once fetched, so a warm environment does not fetch it again. What a run leaves
is no longer kept: every run of client code is a fresh process, killed after its run, so a module's
state does not carry from one run to the next as it could in a warm Worker Loader isolate (the
stage's amendment of 2026-12-15: one user's run must see nothing another left). Only the platform's
own code (the type checker, `ours`) stays loaded between runs. The per-run host object is reached
through the host process's door with a token for that run alone; values cross as JSON.

## Amended 2026-12-15 (stage 69 step 9, [ADR 1315](1315-pack-and-extension-code-in-lambda-as-built.md)): one function per client
The function is one per client (`<functionPrefix>-<client>`), not one per fleet in Lambda's tenant
isolation mode, which the account was refused; the stable id names the code within a client's
function. Worker Loader's implementation, the `LOADER` binding and the loader parts of
`worker-code.ts` are deleted; only the runner's Workers test suites still bind a Worker Loader as
`SANDBOX`, until stage 97 step 4. The measurements above are workerd's; Lambda's are in ADR 1315
(a warm tool call 24 ms at p95, a cold one 768 ms). A burst of runs is a burst of cold starts,
since Lambda never runs two invocations in one environment.

## Amended 2026-12-27 (stage 174, [ADR 2340](2340-what-cancelling-a-one-to-one-costs.md)): 2 MB of source
An extension's source may be 2 MB, tests left out, raised from 1 MB: Bookings passed the old limit
with one to ones' extras. The limit still stops a run-away extension; nothing else depends on it.
