# ADR 1092: The checks sandbox, as built

Status: accepted, 2026-12-03 (stage 87 step 4, built on `feat/stage-87-checks-sandbox`). Builds
[ADR 1090](1090-the-builder.md)'s decision 28 and the spec's Part H
([stage 87](../stages/87-the-builder.md)); records what the build decided that they left open.
Builds on ADRs [0043](0043-extension-executor-and-stable-loader-ids.md) (extension code runs under Worker
Loader with no network), [0405](0405-skills-ship-with-the-platform.md) (`cos ext check`
and `cos ext test`) and [0615](0615-every-entry-decides-the-client.md) (the wrappers).

## Context

ADR 1090 decided that a business's own extension, written by its builder, passes the same checks
ours do before it is published: `cos ext check` (already run on the host as `extension.check`),
`cos ext test` and the screen lint. The last two need Node, so they run in a Cloudflare Sandbox (a
container) built for each release from the repository's own checkout, with the extension's files
and no network. Until this step, Publish ran the dry run and the extension check, and the dialog
said the tests did not run.

## Decision

### What runs, and where

- **`apps/checks`**: a Node server (`src/server.ts`, bundled to `bundle/server.mjs`) with one route,
  `POST /run { extensions: [{ id, files, declares }] }` (at most ten), answering `{ tests, screens,
  ms }`, each check `{ ok, issues }` and each issue `{ extension, check, file?, line?, message }`.
  One run at a time.
- **An extension's code never runs in Node** (the security review of PR #665). `declares` holds
  the names of its tools and automations, from the manifest the runner evaluated under Worker
  Loader; its tests run in workerd; its files are otherwise read as text. `cos ext check`'s own
  evaluation in Node stays the command's, on a developer's own code.
- **Each run is a job process** (`src/job.ts`, `bundle/job.mjs`) started in a process group of its
  own (`src/supervise.ts`). The group is killed when the job answers, at the run's deadline (five
  minutes for the whole run), and when the caller goes (the runner's own timeout closes the
  request): vitest, workerd and anything they started end with it, and a request waiting its turn
  never starts. A run stopped at its deadline answers with an issue on the extension it stopped in
  ("The checks took longer than 300 s and were stopped"), so the builder is told, as for a
  failing test. The server reads only the request and the job's answer.
- **The files**: each run writes into a folder of its own under `apps/checks/work/`, inside the
  checkout so the test toolchain resolves from the package, and the server removes it after,
  however the run ended. The tests see only the extension's source files: never a dot-file or a
  dot-folder, a config file (`*.config.*`), a `package.json` or a `tsconfig`, so nothing it sends
  is loaded by vite or vitest as configuration. The platform's vitest config (a pack's, PostCSS
  off, vite's cache in the run's folder) and vitest's report sit in the run's folder, outside the
  extension's.
- **The image** (`apps/checks/Dockerfile`) is `node:24-slim`, the checkout's tracked files copied
  in (`scripts/build-image.mjs` builds from a tar of `git ls-files`, so no untracked file, a local
  setting, a key or a `.dev.vars`, is ever in it), `pnpm install --frozen-lockfile` for the checks
  package and what it needs (the SDK, extension-check, vitest, the Workers pool with workerd) and
  the root's (TypeScript), the server bundled, run as a user of its own that owns only `work/`: the
  checkout, its `node_modules` and the server are read-only to every run (vitest loads its config
  with `--configLoader=runner`, writing no bundled copy). Everything is installed at build: the
  container has no network. It needs the system's CA certificates even so, because workerd loads
  them as it starts.
- **`cos-checks`** (`apps/checks/src/worker.ts`, `wrangler.jsonc`) holds the container
  (`@cloudflare/containers`, `enableInternet = false`, no allowed host, `standard` instance, asleep
  after ten idle minutes). It has no public URL. **One container per client**: the request's
  `cos-checks-instance` header names it.
- Extension code is still compiled and run where it was (the runner, Worker Loader, no network);
  the container runs only what needs Node.

### Reaching it

- **The runner** (`apps/runner/src/checks/sandbox.ts`) offers `runChecks({ extensions: [{ id,
  commit }] })` on its extension host (`ExtensionHost.runChecks`, optional so a test's fake host
  needs none, and on `RUNNER_METHODS`). It reads each extension's files at its commit from the
  workspace, evaluates its manifest there (the executor, as `extension.check` does) for the names
  its tests must mention, and sends both. Where:
  - `CHECKS_SANDBOX`, a service binding to cos-checks. On a host of many clients it is kept apart
    (`keepChecksApart`): the client's id is set as the instance header on every request, whatever
    the request carried, so one business's files never share a container with another's. A bound
    sandbox that does not answer is `broken`.
  - `COS_CHECKS_URL`, development only (`apps/runner/.dev.vars.example`): the server run by `pnpm
    --filter @composable-os/checks dev` on port 8788. One that does not answer is `not_run`, with
    how to start it.
  - Neither: `not_run`.
- Its answer is read strictly (anything else is a sandbox that did not answer).

### In the draft

- **The draft's checks keep the sandbox's answer** (`BuildChecks.sandbox`: `tests` and `screens`
  each `passed`, `failed`, `not_run` or `none`, the reason, its issues, and the list it ran over as
  `id@commit`). Its issues join the checks' list on the change that put the extension in the draft
  ("Tests: …", "Screen rules: …"). Checks kept before this step read as not run.
- **`build.extension` runs it** on the draft's extensions with the new commit, after the extension
  check passes. An issue in that extension fails the change exactly as a failed check does: the
  builder's answer is `check_failed` with the issues ("Tests: The tool budgetLeft is named in no
  test"), so the chat says which and the model fixes them; the change is recorded failed and
  Publish stays disabled until a later commit passes and replaces it. A sandbox that did not
  answer fails the checks, never the change. The spec said "in the background": the run is part of
  the builder's turn (a tool call that already commits and checks), not a job of its own, so its
  answer reaches the model in the same turn. Nothing waits on it but the turn.
- **A change that leaves the extensions as they were** (a view, a dashboard) keeps the last answer:
  the sandbox runs again only when the list of extensions and commits changes, or when a person
  presses Check again (`build.check`).
- **Publish runs it again**, always, with the dry run, before anything reaches live, and is refused
  with the issues when it fails.
- **Without a sandbox** (a deployment without Containers, or development without the server) the
  tests and screens are `not_run`, the checks can pass, and the dialog says the extension tests
  and the screen rules did not run, and why. This is the spec's state before step 4, kept for
  deployments that cannot have a container (a self-hosted install on the free plan).
- **The dialog's checks line**, with an extension in the draft and the sandbox passed: "Checks
  passed: the extension check, its tests, and the screen rules."

### The release, and a fleet

- `release.yml`'s `checks-image` job builds the image for each release from the tag's checkout and
  proves it (`apps/checks/scripts/image-test.mjs`): run with `--network none`, it cannot reach the
  internet, its user cannot write the toolchain, the checkout or the server, it passes a tested
  extension, refuses a tool no test names, and a test that fetches from the internet fails.
- **cos-checks is a fleet Worker** (role `fleet`, `FLEET_PACKAGES.checks`): Containers need the
  Workers Paid plan, which the fleet's account has and a self-hosted install may not, so it is
  deployed on a host of many clients only. A single-client deployment has no `CHECKS_SANDBOX`,
  and Build says the tests did not run.
- **The image is in the fleet account's own registry** (Cloudflare's, `registry.cloudflare.com`),
  named as the release names cos-checks for the fleet's host and tagged with the version
  (`composable-checks:1.2.3`). The release manifest's cos-checks entry carries it
  (`containers: [{ className, image: { name, tag }, instanceType, maxInstances }]`, from
  wrangler.jsonc; its `image`, a Dockerfile, is for a developer's own `wrangler deploy`), never
  an account, and only when it was pushed: `build-release.ts --images-pushed`, which release.yml
  passes only when its push job pushed this version's image. The engine pulls
  `registry.cloudflare.com/<the deployment's account>/<name>:<tag>`.
- **`release.yml` pushes it** (`checks-image-push`, `scripts/release/push-checks-image.ts`:
  built from the tracked files for linux/amd64, then `wrangler containers push`), in a
  `checks-image` environment of its own, whose token has only Containers Edit on the fleet's
  account: never a fleet's environment, which holds that fleet's keys. It runs before the build,
  which writes its outcome into the manifest. Until that environment is set up (its marker
  secret, as the staging check's), nothing is pushed, the job passes with a notice, and the
  release names no image.
- **The deploy engine makes the container application** (`ensureContainers` in
  `packages/release/src/deploy.ts`, called by `deployWorkers`, which install, `cos install`,
  `runUpdate` and `cos fleet upgrade` all run). After cos-checks is uploaded (the container's
  Durable Object namespace exists only then), and before the runner that binds it switches, it
  makes `<cos-checks' deployed name>-checkscontainer` (wrangler's own name for it) tied to that
  namespace with the release's image, or, when it exists, changes it and rolls a new image or
  instance type out to every container at once; unchanged, it makes no request. A Worker that runs
  a container is uploaded whole while staging (as wrangler's deploy does), its upload naming its
  container class (`containers: [{ class_name }]`), and its application is made then, before the
  runner's version is staged. It is in `deployWorkers`, not `provisionDeployment`, because it
  needs the namespace the upload makes; every path that provisions also deploys, so an upgrade of
  a fleet installed before it gets the Worker, the application and the runner's binding in one
  run.
- **Without the image or the permission, a fleet degrades; it does not fail**
  (`containersUnavailable`). When the release names no image, or the Containers API refuses the
  token (HTTP 401 or 403, listing or making the application), cos-checks is deployed without its
  container, no Worker is bound to it (the runner has no `CHECKS_SANDBOX`, so Build says the tests
  did not run), and the deploy logs one line naming what to set up: the `checks-image`
  environment, or Containers: Edit on the deploy token. Any other error still fails the deploy.
  The next upgrade with both makes the application and binds the runner. (Without this, an
  upgrade before the owner set either up failed, or made an application whose image no registry
  held.)
- **The runner's binding** is a fleet binding (`fleetBindings`): `CHECKS_SANDBOX`, a service
  binding to cos-checks, when the release carries it and its container was made.
- **The fleet staging check** pushes its throwaway product's image for the upgrade's version
  (`cosstg-<run id>-checks:0.1.1`) before it builds its releases, so its install runs without the
  sandbox and its upgrade adds it, the path a fleet takes when the push is first set up; a refused
  push leaves both without it and the check goes on. Its teardown deletes the container
  application with the run's Workers (its inventory lists them) and the image after.
- **A check's time from a cold container** is in the runner's log: cos-checks' answer says
  whether the container was started for it and how long it took to be ready (`cos-checks-start`),
  and the runner logs that beside the checks' own time and the whole (`checks sandbox: …`).
  docs/deploying.md ("The checks sandbox on a fleet") says how to read it on staging.

Amended 2026-12-03 (the stacked PR "Stage 87 step 4: the checks sandbox on a deployment"): this
section replaces "What staging still needs", which listed the registry, the deploy engine and the
cold-container measurement as still to come. Not yet run on Cloudflare: the engine's requests
follow wrangler 4.157's own (the Containers API, as its deploy calls it) and are proved against
the fake API.

## Consequences

- A business's tool no test names, a failing test, or a hand-written shared part keeps its draft
  from being published, and the builder is told which in the same turn.
- The checks run against the platform version the deployment runs: the image is the release's.
- A check is slow from a cold container (the image's toolchain loads, then workerd starts: about
  six seconds for three extensions warm, half a minute cold on a laptop); it runs once per
  extension change and once per Publish.
- One container a client, so a fleet of many clients may have as many containers as businesses
  building at once (`max_instances`, 20).

## Amended 2026-12-15 (stage 69 step 9, [ADR 1315](1315-pack-and-extension-code-in-lambda-as-built.md)): the checks function
The checks run in the fleet's checks function, a Lambda function built from the checks image, in
the sandbox subnets with no route out; `cos-checks`, its container, the push to Cloudflare's
registry, `ensureContainers`, `containersUnavailable`, the manifest's `containers` and
`CHECKS_SANDBOX` are deleted. What stands: the job process in its own group, killed at five
minutes with the same issue; the file rules; a read-only toolchain; the image built from tracked
files and proved by the release (now as Lambda runs it, with `/tmp` the only place it may write).
What changed:

- **An extension's code now runs in Node,** in vitest with the SDK's fake host modules
  (`defineExtensionTestConfig`), not in workerd. The rule becomes: an extension's code never runs in
  a host process, or in any process that holds a credential, a client's data or the host's network.
- **One invocation per run.** The image's own runtime interface client takes one invocation and
  exits, emptying `/tmp` before and after. The host invokes it as an event with the run's door and
  token; the function reads the files from the door (`GET /checks`) and posts the answer there
  (`POST /checks`).
- **The image** goes to GHCR and is named in the manifest (`checks`); `cos fleet install` and
  `upgrade` copy it into the fleet's ECR repository and publish the function.
- **A business's tests could forge their own report** now that they run in Node beside vitest: the
  checks are a gate for the builder, and the function is the boundary.
