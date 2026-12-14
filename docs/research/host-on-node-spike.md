# The app on Node: the spike (stage 68 step 1)

2026-12-14. [Stage 68](../stages/68-host-on-node.md) step 1 asked whether TanStack Start can serve
this app from Node, and what the Workers runtime gives it that Node does not. It can. This page
records what was built to find out, what had to be stubbed and every Workers-only API in the code
the Node host will run. The spike's code is on the local branch `aws/COS-86-spike` and is not
merged (the spec's step 1: "on a branch that is not merged"); step 7 builds the real entry.

## What was tried

- **The build.** `apps/app`'s Vite config without `@cloudflare/vite-plugin`: the same plugins
  (pack blocks, pack screens, Tailwind, the configurator specs, TanStack Start, React), the
  `cloudflare:workers`, `cloudflare:workflows` and `cloudflare:email` imports aliased to small
  stand-in modules, and `ssr.noExternal: true`. `vite build` makes `dist-node/server/server.js`
  (20 MB with its chunks) and `dist-node/client` (5.7 MB) in about 45 seconds. TanStack Start
  needs no Node adapter: its server bundle's default export is `src/server.ts`'s
  `{ fetch, queue, scheduled }` object, unchanged.
- **The server.** A 130-line script: Node's `http.createServer`, each request turned into a
  `Request` (body as a web stream, `duplex: "half"`) and the `Response` written back (with
  `getSetCookie()` for the cookies), the client's built files served from `dist-node/client`, and
  `server.fetch(request, env, ctx)` called with an `env` built from `wrangler.jsonc`'s vars and
  `.dev.vars`, and a `ctx` whose `waitUntil` keeps a set of promises.
- **The database.** Real: `COS_DATABASE=postgres`, the checkout's dev schema, and `HYPERDRIVE` as
  `{ connectionString }` to the local container. `singleClientEnv` makes its `pg` pool from that
  string, so stage 67's handle runs on Node unchanged.

## What it proved

On Node 24 against the local Postgres (`cos-postgres`, the checkout's `cos_dev_*` schema):

| Call | Answer |
| --- | --- |
| `GET /` signed out | 302 to `/sign-in` |
| `GET /sign-in` | 200, server-rendered |
| `POST /api/auth/sign-up/email` (better-auth, password) | 200, a session cookie |
| `GET /setup` signed in (the `_app` layout's loaders, server-rendered) | 200, the person's name on the page |
| `GET /api/v1/manifest` signed in | 200, 658 operations |
| `POST /api/v1/op/task.create`, then `task.list` | the task written to Postgres and read back |
| `GET /assets/index-*.js` | 200, the client's bundle |
| `POST /mcp` with no token | 401 from `@cloudflare/workers-oauth-provider` |
| `GET /.well-known/oauth-authorization-server` | 200 |

The process held about 400 MB resident after these calls (the whole server bundle is loaded at
start). Stage 70's t4g.small has 2 GB for a `web` and a `worker` per fleet: worth measuring there.

## What had to be stubbed

| Stand-in | Why | The step that replaces it |
| --- | --- | --- |
| `cloudflare:workers`: `env` (the process's env object), `DurableObject`, `WorkerEntrypoint`, `WorkflowEntrypoint`, `RpcTarget`, `RpcStub` as empty bases, `waitUntil`, an empty `exports` | The bundle imports them at load; nothing on Node constructs one | 7 (the module `env`, `request-env.ts`), 3, 4, 8 (the classes); 72 to 74 for the rest |
| `cloudflare:workflows` and `cloudflare:email` | written in case; the app's bundle reaches neither (the runner's workflow; the generated Worker types) | 6, 8; 71, 73 |
| `RUNNER.installShipped()` answering `[]` | **every staff request** calls it (`staffContext` → `ensureShippedExtensions`); without it every signed-in API call is a 500 | 7 (the runner in process) and 10 (the sandbox it installs into) |
| `AUTOMATION_EVENTS.sendBatch` dropping its messages | `task.create`'s automation event, sent after commit | 8 |
| The rate limits answering `{ success: true }` | read on the API's calls | 9 |
| `OAUTH_KV` as a `Map` | the OAuth wrapper reads it on `/mcp` | 4 |
| `cf-connecting-ip` set from the socket's address | the six reads of it | 7 |
| `BLOBS`, `ASSISTANT`, `AGENT_JOB`, `LIVE_ROOM`, `BUILDER` as recorders that throw | not reached by these calls | 9; 72; 74 |

Externals did not work: with Vite's default (dependencies left as `import`s), Node resolved
`@ai-sdk/provider-utils` from `apps/app` to another version than the build used (`does not provide
an export named 'StreamingToolCallTracker'`), and `agents` imports `cloudflare:workers` itself. So
the bundle holds every dependency (`ssr.noExternal: true`), and the Node resolve hook the spike
also wrote for `cloudflare:*` in externals was not needed. Step 7 should keep everything bundled,
or pin the versions the image installs.

## The Workers-only APIs in the code

In `apps/app/src`, `apps/runner/src`, `packages/core`, `packages/db` and `packages/auth`, tests
left out:

- **Module imports.** `cloudflare:workers` in 7 files of the app's `src` (`operations.ts`,
  `request-env.ts`, `ai.ts`, `live/index.ts`, `live/room.ts`, `assistant/job.ts`,
  `http/bound.ts`) and `packages/db/src/client-parking.ts`; 106 across the tree with the
  gatekeepers and the runner. `cloudflare:workflows` in the runner's `automations/workflow.ts`;
  `cloudflare:email` only in the generated Worker types (`worker-configuration.d.ts`). The `agents` package imports `DurableObject`, `RpcTarget`
  and `exports` from `cloudflare:workers`.
- **Durable Object storage and names:** `ctx.storage` in 10 files, `setAlarm` in 5 (the assistant,
  `AgentJob`, compaction, the live room, the integration host), `idFromName` / `getByName` in 16
  (the client bindings and proofs, the runner's executor, build cache, code gate, transfer,
  integrations).
- **Sockets:** `WebSocketPair` and `acceptWebSocket` in the live room only (stage 74); the
  assistant's socket goes through the `agents` package (stage 72).
- **The Worker Loader:** `env.LOADER` in `executor/executor.ts` and `client-environment-build.ts`
  (step 10).
- **Loopback exports** (`ctx.exports` and the module's `exports`): `client-entries.ts`,
  `client-parking.ts`, `client-proofs.ts`, `registry-secrets.ts`, `registry-hpke.ts`,
  `devices/screens.ts` and the runner's integrations.
- **Bindings read by name:** the queues (`AUTOMATION_EVENTS`, routine delivery) in 14 files,
  `BLOBS` in 17, the rate limits in 23, `OAUTH_KV` in 7, `RUNNER` in 7, `IMAGES` in 2.
- **The caller's address:** `cf-connecting-ip` in 6 files, as the spec lists.
- **`caches.default`** in `dashboards/cache.ts`, which already runs without a `caches` global.

None of these blocked loading the bundle; each fails only when its path is called.

## Notes for the later steps

- The OAuth library loaded and answered on Node with only the `cloudflare:workers` stand-in: the
  first sign that step 4's store and step 7's Node run of it will hold. It logs that CIMD is off
  without the `global_fetch_strictly_public` flag, a Workers flag with no meaning on Node.
- better-auth warns on each request that `BETTER_AUTH_URL` is unset; the Node entry should set it
  from the deployment's origin (step 7).
- The `env` the bundle's module-level code reads must be filled before the bundle is imported:
  `src/server.ts` reads `deploymentEnv` at load. Step 7's entry builds the settings first, then
  imports the server.
