# Architecture

> **Moving to AWS (ADR [1310](adr/1310-one-target-aws.md), 2026-12-14).** The owner decided to move
> the host entirely to AWS: one target, a Node host on one EC2 box with Postgres beside it, and a
> Lambda function as the sandbox. Stages 68 to 74 and 97 do the move. The Cloudflare fleet is frozen
> at its release of the day until stage 97 shuts it down. Since stage 70 the staging fleet runs on
> AWS (`cos fleet`, `cos client`; [Deploying to AWS](deploying-to-aws.md)); live follows in stage 97.
>
> **Stage 68 is built (ADR [1311](adr/1311-the-host-on-node.md)):** the host runs as Node processes
> on Postgres ([The host on Node](#the-host-on-node-stage-68)). What stages 69 to 74 replace (the
> assistant, the builder chat, connections and the gatekeepers, the live room, the sandbox of a
> deployment) is described below as built on Cloudflare until its stage lands; the Node host does
> not run it. Older text names the processes' code by its Workers' names: read `cos-app` as the
> app's code, `cos-runner` as the runner's, and "the minute cron" as the minute schedule the
> `worker` process fires.

**Composable OS** is a platform for composing products on a trusted host on Cloudflare. Its first
product is the **CRM** (its host, what is deployed, is `hosts/crm/host.ts`): an AI-native CRM
that each organisation deploys to its own Cloudflare account. What is deployed is called the
**host** (stage 81, ADR 1002): a host definition (`defineHost`, `HostDefinition`,
`hosts/<id>/host.ts`) names its Workers and resources, its update repository and billing page; a
build picks one with `COS_HOST` and the installer with `--host` (their old names are still read
for one release, with a warning). The ids published releases and deployment state
carry are unchanged and still called `product` there. An AI client over MCP (such as Claude) or the in-app assistant can do
anything a user can, including reshaping the CRM itself: new objects and fields, dashboards,
automations and custom tools are **code**, written by AI, approved, versioned and run safely. The
code is FSL-1.1-ALv2 (ADR 0190; `LICENSE`, `NOTICE`), and the Composable OS site
(composableos.dev) is `apps/marketing`.

Terms are defined in [`CONTEXT.md`](../CONTEXT.md). Decisions and their reasons are in
[`docs/adr/`](adr/). Build order is in [`docs/roadmap.md`](roadmap.md). What stages 21 to 28 add
(customers, an HTTP surface and typed client, client apps, behaviours, packs and blocks, skills) is
in [The platform: what stages 21 to 28 add](#the-platform-what-stages-21-to-28-add) at the end.

## Shape at a glance

```
                         ┌──────────────────── one image, a role per process ────────────────────┐
 Browser ── UI ────────► │  web (TanStack Start + shadcn)          worker                         │
 Claude ── MCP/OAuth ──► │   • UI routes + server functions         • the schedule list, fired    │
 Client domain ────────► │   • /mcp (OAuth 2.1, store in Postgres)    once per client and minute  │
                         │   • the HTTP surface, a client's own     • each client's jobs, woken   │
                         │     web domain                             by NOTIFY, a timer, the tick│
                         │   • operations ─► approval pipeline      • the workflow engine         │
                         │                                                                        │
                         │  the runner, in both, called as a function:                            │
                         │   • extension source: rows in the client's schema                      │
                         │   • executor ─► the Sandbox port (local: child processes; deployed:   │
                         │     each client's own Lambda function, stage 69)                       │
                         │   • connections: "not configured" until stage 73                       │
                         └──────────────┬─────────────────────────────────┬───────────────────────┘
                                        ▼ a pool per process               ▼
          Postgres: the registry, and a schema per client       S3: one bucket, a prefix per client
          (records, jobs, firings, workflow runs, extension
           source, Code Mode leases, the MCP OAuth store)
                                        Amazon Bedrock (model roles, stage 71) · SES v2 in Sydney (mail)
```

A fleet runs this shape on one AWS box (stage 70, below): its web, worker and connections
processes as containers beside its own Postgres, CloudFront in front, each client's sandbox
function in subnets with no route out. The frozen Cloudflare fleet, until stage 97 shuts it down,
runs the earlier shape (an app Worker and a runner Worker over a service binding, Queues,
Workflows, R2, Hyperdrive to Neon, gatekeeper Workers).

## Layers

### 1. Deployment (trusted, changes with releases)

Everything in this repo. Each org runs its own copy ([ADR 0001](adr/0001-self-hosted-single-org.md)),
installed from a release bundle or a fork ([ADR 0012](adr/0012-distribution.md)). The deployment
owns the root of trust: identity, the approval pipeline's floor, the operations registry and the
gatekeepers.

- **The app** (`apps/app`): TanStack Start (SSR + server functions) with shadcn/ui, plus `/mcp`.
  Pages get their data in route loaders that fill TanStack Query's cache on hover; the session,
  the menu and the objects are cached for minutes and asked for again after a write that changes
  them ([ADR 1250](adr/1250-staff-app-navigation-from-the-query-cache.md)).
- **The runner** (`apps/runner`): runs extension code, automations and their workflows. Since
  stage 68 it is code the host's processes hold and call as a function (`startRunner`, then
  `runner(env)` returns the entry itself); its lazy main module
  ([ADR 1230](adr/1230-the-runner-loads-at-its-first-event.md)) is deleted.
- **Gatekeeper Workers**: one per external service, vendored from Cloudflare OS
  ([ADR 0007](adr/0007-integrations-are-gatekeepers.md)). The Node host does not run them; stage 73
  makes the ones a product uses modules of the `connections` process.

#### The host on Node (stage 68)

[ADR 1311](adr/1311-the-host-on-node.md); spec [`stages/68-host-on-node.md`](stages/68-host-on-node.md).

- **One image, a role per process** (`COS_ROLE`): `web` serves HTTP, `worker` runs the background
  work, `all` does both (`pnpm dev` and the tests); `connections` is reserved for stage 73. The
  entries (`apps/app/node/main.mjs` for the built server, `node/dev.mjs` for `pnpm dev`) are the
  only modules that read `process.env`; they hand it to `readSettings` (`src/node/settings.ts`),
  which builds the `Env` the code reads, and to `startNodeHost` (`src/node/host.ts`).
- **What the host binds.** One Postgres pool per process (`pooledDatabase`, still bound as
  `HYPERDRIVE` so stage 67's code is unchanged); the fleet's bucket on S3 as `BLOBS`; the rate
  limits the role counts; the Sandbox port as `SANDBOX` (each client's own Lambda function with
  `COS_SANDBOX_FUNCTION_PREFIX`, its runs calling back on the process's door; the local sandbox
  with `COS_SANDBOX=local`, only in development and tests); the runner's entry as `RUNNER`. What stages 69 to 74 brought
  were stand-ins that threw, naming the stage (`src/node/pending.ts`); the list is empty since stage
  73 step 9 deleted the integration host, the last of them. `cloudflare:workers` resolves to a small
  stand-in (`src/node/workers-shim.ts`) for the classes those parts still declare.
- **The web process** turns Node's requests into `Request`s and writes the `Response`s back
  (`src/node/http.ts`, `serve.ts`), serves the built client files, and answers a client's own web
  domain itself (`frontFetch`; `apps/front` is deleted). The caller's address is decided once
  there (`COS_CALLER_ADDRESS_HEADER`, the trusted proxy's header, or the socket's) and stamped on
  the request; code reads it with `callerAddress` (`@composable-os/core/caller-address`). Every
  answer of a staff or desk address gets the headers it lacks in the entry (`withStaffHeaders`,
  ADR 1520): `nosniff` and a referrer policy on everything, `X-Frame-Options: SAMEORIGIN` and
  `frame-ancestors 'self'` on a page, and `Strict-Transport-Security` over HTTPS; an answer's own
  header stands.
- **The worker process** (`src/node/worker.ts`) fires the schedule list (the runner's minute tick,
  the app's ten-minute steps and its daily maintenance) once per client served and minute, and
  runs each client's due **jobs** (`@composable-os/core/queue`, `core_jobs` in the client's
  schema). A commit that enqueued jobs sends `NOTIFY cos_jobs` with its scope
  (`@composable-os/db/notices`); the worker listens on one connection outside the pool and runs
  that scope's jobs. A timer covers work due within the minute, and the minute tick is the floor.
  A paused, moving or behind client is not visited: its jobs wait in its schema. Job kinds:
  `automation-event`, `workflow-slice`, and the app's: `routine-delivery` (a routine's message
  into its owner's thread), `agent-slice` and `assistant-idle` (stage 72). A job that fails its last retry is dead, kept 30 days for the operator.
- **Workflows** run on the host's own engine (`@composable-os/core/workflows`): instances, step
  outcomes and events as rows, a slice a job, `run` replayed with stored outcomes. Only
  `AutomationWorkflow` uses it.
- **Held work and shutdown.** A process holds its requests in flight and what they pass to
  `waitUntil` (`@composable-os/core/held`). On `SIGTERM` it answers 503 to new requests, waits up
  to 30 seconds for what it holds, and closes its pool; a job cut off is claimed again once its
  claim lapses.
- **Locally**, `docker compose up -d` (`compose.yaml`) starts Postgres and an S3 gateway; `pnpm dev`
  starts both if they are down, applies the migrations and runs the host with the role `all`, the
  local sandbox and Vite's dev server in one Node process.
- **On AWS** (stage 70; [`deploying-to-aws.md`](deploying-to-aws.md)): the infrastructure is
  OpenTofu kept in the private product repository, never here, with the fleet's runbooks.
  - **The box.** One EC2 t4g.small in Sydney runs both fleets, staging and live: each a web, a
    worker and a connections container of the host image and a Postgres 17 container, on its own
    Docker network `cos-<name>`, with 2 GiB of swap for the peaks (one fleet with one client idle
    takes about 780 MiB). No SSH and no open port: `cos` reaches it only through SSM Run Command,
    and only CloudFront's VPC origin reaches each fleet's web port. Each fleet's containers hold
    that fleet's host role, from a credentials file the module's unit refreshes.
  - **The deployment contract.** What the module made is the SSM parameter `/<name>/deployment`, a
    JSON object with a contract number, checked by `readDeployment`
    (`packages/release/src/deployment-contract.ts`) before any deploy, and published as
    `deployment-contract.schema.json` in each release.
  - **The deploy.** `cos fleet install` and `upgrade` (`packages/release/src/aws/`) put a release
    on the box through SSM alone: the host image (`apps/app/Dockerfile`, arm64, its digest in the
    release's manifest) copied into the fleet's ECR repository and pulled by digest; the processes'
    environment written on the box, its secrets read there from `/<name>/secret/`; each client's
    sandbox function given the release's package and published, and the checks function the
    release's checks image; the **operator process** (the image run once, `operator migrate`)
    migrating the registry and each client's schema; connections, worker and web restarted as
    systemd units, logging through `awslogs`; the smoke check through CloudFront;
    `/<name>/release` recorded. `cos fleet rollback` restarts the release before (refused across a
    migration marked `-- cos: breaking`, which also stops the processes before it runs;
    `scripts/check-migrations.mjs` in `pnpm lint`), and `cos fleet status` reads it all back.
  - **Clients.** `cos client` (`create-composable-os/src/fleet/`) reaches the registry and the
    clients' schemas only through SSM, each statement to the operator process in a session
    container on the box (`packages/release/src/aws/operator.ts`). `client add` makes the client's
    schema, its sandbox function and its sender `<client>.<mail domain>`; `sender add` an SES
    identity tagged with the fleet; `hostname add` and `verify` a CloudFront distribution tenant on
    the clients distribution (`aws-edge.ts`), made once the client's CNAME points at it, with the
    certificate CloudFront issues put on it; `export` writes to the files bucket; `remove` deletes
    the function and the identities with the client.
  - **The sandbox's boundary** is proved by `cos fleet check` (stage 69, ADR 1315): from inside a
    client's sandbox function and the checks function, through the fleet's worker.
  - **Backups.** wal-g archives each fleet's write-ahead log to its backup bucket continuously,
    with a base backup nightly (both kept 14 days), and a nightly `pg_dump` is kept 30 days. A
    restore rewinds a whole fleet to a named second and follows the private repository's runbook:
    about 2¼ minutes onto a fresh box, 16 seconds on the box itself, as drilled on staging.

#### Distribution and updates (stage 8)

> The deploy engine over the Cloudflare API below is the single-client install's (`cos install`,
> `cos upgrade`, a client repo's `cos deploy`), which stage 97 step 4 deletes. A fleet's deploy is
> the AWS one above. The release, its verification and its versions stay.

```
 tag vX.Y.Z ─► release.yml: build-release (twice, hashes compared) ─► attest ─► draft ─► smoke ─► publish
                    │ manifest generated from every wrangler.jsonc (placeholders, golden-tested)
                    ▼
 GitHub Release: composable-os-crm-X.Y.Z.tar.gz · composable-os-crm-X.Y.Z.manifest.json · SHA256SUMS · build attestation
                    │ downloaded + verified (sha256, attestation, every file vs manifest)
        ┌───────────┴─────────────┐
 npx @composable-os/cli install / cos upgrade    Settings → Platform → Updates (self-updater, optional COS_UPDATE_TOKEN)
        └───────────┬─────────────┘
          packages/release: Cloudflare REST API (no wrangler) — provision, migrate, stage versions,
          switch all Workers, smoke-check; a rollback redeploys (the provider's backup restores data)
```

- **Release bundle** ([ADR 0160](adr/0160-release-manifest-and-bundle.md)): `scripts/release`
  builds every Worker with wrangler's dry run, cos-app's assets and the migrations into one
  reproducible tar.gz; the manifest is generated from the wrangler configs, with `$ACCOUNT_ID`,
  `$HOSTNAME`, `$SECRET(…)`, `$WORKER_NAME(…)` and resource placeholders.
- **Versions and channels** ([ADR 0161](adr/0161-versions-channels-and-release-workflow.md)):
  semver, stable and beta; the changelog is generated from PR titles.
- **Verification** ([ADR 0162](adr/0162-release-verification.md)): SHA256SUMS plus GitHub's
  attestation store; `gh attestation verify` in the CLI when available.
- **Deploy engine** ([ADR 0163](adr/0163-deploy-engine-over-the-cloudflare-api.md)) and the
  **create-composable-os** CLI ([ADR 0165](adr/0165-installer-cli-and-deployment-state.md)); installer choices
  live in the database (`core_install`) so every later deploy matches. One of them is an optional
  **location hint** ([ADR 0580](adr/0580-a-location-hint-on-new-installs.md); `--location`, or
  `location` in a client's `product.ts`), sent only when the R2 buckets are
  created: a preference Cloudflare follows best effort, never applied to a store that exists.
- **Self-updater** ([ADR 0054](adr/0054-self-updater.md), [ADR 0164](adr/0164-update-procedure-preflight-and-rollback.md)):
  `update.*` operations (human admins) behind an `UpdaterRuntime` port; preflight blocks an
  update that would break a runtime extension; history in `core_update_runs`; an update needs the admin's confirmation that the database
  provider's backup was taken, and a rollback after migrations that it was restored.
- **Setup wizard** ([ADR 0167](adr/0167-first-run-setup-wizard.md)): `/setup` on the first admin
  visit; `setup.*` and `sample.*` operations. A product's `setupRequires` (the Gym's `["timezone", "name"]`,
  ADR 0167 amended 2026-12-22) is what must be chosen before it closes: `setup.status` names what
  is not yet (`needs`), `setup.finish` is refused until then and the wizard offers no Skip. A
  product's `setupScreen` (the Gym's "Your gym", amended the same day) is one screen in place of
  the steps: it saves the general settings (`settings.update`) and nothing of its own, opens again
  for an admin while a requirement is not chosen (`setupGate`), and leaves a "Get started" list on
  Today (`setup.status` `getStarted`) until an admin dismisses it (`setup.dismissGetStarted`).
- **Demo data** (`packages/demo-data`, the framework; `products/<id>/demo/`, a product's dataset;
  `packages/core/src/operations/demo.ts`): a dataset is a product's demo, listed in the build's
  catalogue's `demos` (stage 92 Part A), keyed by the product's id (the demo gym, `gym`; stage 91 Part G), a list of
  steps, each an operation and its input, generated from a seed and the day it is loaded, with
  references to what earlier steps made. A client is offered its product's dataset only
  (`currentProduct`; another product's still loaded is offered to clear). It runs on top of the
  product's setup: a step names a set-up record by `{ $setup: key }`, read from the client's
  `core_product_setup` and kept as used (Clear leaves it); where setup made nothing (a business
  running before the entry shipped, or one that deleted the record) the demo makes the entry's
  record itself, as the entry says, and Clear removes that one. `checkProduct` fails a product
  with no dataset unless it is on `DEMO_PENDING` (only shrinks; the CRM), and a `$setup` naming
  no `record` entry of the product's setup (`demoSetupKeys` feeds the catalog's `demos`). `demo.step` runs a budget of
  them through the pipeline as the admin who pressed Load (Settings → Your business → General),
  keeping what each made in `core_demo_records` (migration 1670), so a re-run makes nothing twice
  and `demo.clear` removes exactly those (the subscriptions it started first, then people: erasing a
  person takes their bookings and passes with them). History runs at a **carried clock** ([ADR 1060](adr/1060-a-clock-an-invocation-carries-into-a-tool-run.md),
  `carried-clock.ts`): a past instant carried into every nested call and tool run, honoured only on
  a host known not to be live (a `staging:` client, or `COS_TEST_ENVIRONMENT` in local
  development), set by the demo job only, and recorded beside the real time on every audit row.
  Refused on a live client; asks for confirmation on a client holding more than 20 people. The
  paid parts (memberships, orders, tickets, shipments) go through the payments gatekeeper's pretend
  provider, which the demo connects when no payments are (with the order currency and return site,
  only where unset), paying through its own pretend Pay (`payPretendCheckout`,
  `stepPretendSubscription` in `orders/gateway.ts`); beside a real provider they are skipped.
  Clear undoes what it set, except paid orders and their currency, which it says it leaves. The
  inbox is not made yet.
- **No telemetry** ([ADR 0166](adr/0166-no-telemetry.md)). Real-account CI:
  [ADR 0168](adr/0168-real-account-install-test.md).

### 2. Operations registry (the one API)

Every thing a user or AI can do is an **operation** defined once in `packages/core`: name, zod input
and output, description (written for a model), required permission, and **risk class**
([ADR 0003](adr/0003-operations-registry.md)). Each operation is exposed three ways from that single
definition:

| Surface | Consumer |
| --- | --- |
| TanStack Start server function | the UI |
| MCP tool | Claude and other MCP clients |
| host module (`codemode:ops`) | extension code in dynamic workers |

Every call passes through the **approval pipeline** before it takes effect. In code that is
`invoke()` in `packages/core` (ADR 0018): validate → gate → role check → handler → one batch
holding the handler's writes, timeline activities and the audit row with field diffs. Handlers
read with Kysely and queue writes; list operations take filter JSON validated against the **field
registry** and compiled to parameterised SQL. `packages/core/README.md` shows how to add one.

### 3. Data

**Postgres**, the only database ([ADR 1101](adr/1101-postgres-the-only-database.md), stage 67), with
real tables ([ADR 0002](adr/0002-d1-real-tables.md)), reached with the `pg` driver through one
pool per process on the Node host (stage 68; on the frozen Cloudflare fleet, until stage 97,
through Hyperdrive to Neon). A client is a schema: a single-client deployment's records are the schema `host`, a fleet's
clients each `c_<client id>` beside the `registry` schema in one database. No table holds a
client's id.

- **The handle** (`CrmDb`, `createPostgresCrmDb` in `@composable-os/db/postgres`): `query` (Kysely
  over Postgres's dialect), `batch(statements)`, `readOnly()`, `size()`, and
  `readWithSettings(settings, query)`, a read whose unit sets transaction-local server settings
  first (`pgvectorStore`'s iterative index scan, issue #923). A unit of work goes to
  the server as one message group with one Sync: the isolation level (`READ COMMITTED`, `READ ONLY`
  for a read), for a write the client's advisory lock (keyed on the schema's name), the schema path
  (transaction-local, never left on a connection), then the statements. Postgres runs the group as
  one transaction: a failure anywhere rolls it all back. Every write, batched or single, holds the
  lock; interactive transactions are refused, but for the host's own short open unit
  ([ADR 2601](adr/2601-several-saves-as-one-unit.md), `packages/db/src/open-unit.ts`). Booleans, `timestamptz`, `date`, `time` and `jsonb`
  are Postgres's own types; instants and dates come back as the strings the wire carries, never
  JavaScript `Date`; money is whole minor units in `bigint`; every `text` column is `COLLATE "C"`.
- **Errors** are read once into a normal form (`@composable-os/db/errors`: `rule` with the code a
  trigger raised, `unique`, `foreign_key`, `check`, `not_null`, `serialization`, `connection`),
  which `errors.ts` in core maps to an operation's error by a table.
- **The schema** is one baseline (`packages/db/postgres`: `baseline.sql`, `seeds.sql`, `search.sql`,
  `views.sql`, `triggers/<area>.sql`), then one file per change in `postgres/migrations/`, each
  applied with every other pending one in one transaction. The rules a trigger enforces raise a
  rule code (`packages/db/postgres/README.md`). `core_migrations` records the baseline by its
  version and each file after it by name; `CORE_SCHEMA_VERSION` is generated from the files.
- **Locally** one Postgres container (`scripts/postgres.mjs`, or `docker compose`'s `postgres`
  service, the same container) serves every checkout and test run:
  a checkout in a schema of its own, a test file in a database of its own copied from the run's
  template ([ADR 1190](adr/1190-test-files-copy-a-migrated-template-database.md)); `cos ext check` and `cos ext test` in a client's repository run on
  PGlite.

- **The operator's commands** (stage 66 step 7,
  [ADR 0618](adr/0618-the-operators-commands-for-a-host-of-many-clients.md); on AWS since stage
  70): a fleet's registry and its clients' schemas are written only by the operator process in the
  host image, which `cos` reaches through SSM, one statement a command
  (`packages/release/src/aws/operator.ts`; the operator's Worker, `apps/operator`, is deleted):
  `cos client add`, `cos fleet upgrade` (migrate each client in a transaction of its own; a client
  whose migration fails is left as it was and the others go on), `cos client export` (to the files
  bucket) and `remove` (the client's extension source is rows of its schema, so it moves with
  them: stage 68 step 3; `@composable-os/db/postgres-transfer`: a schema's rows in parts, imported
  only as a new client). Each records its progress in `registry_operations`.
  For a client's first day (stage 66 step 9, ADR 0618 "The first client's day one"): `cos client
  setting` changes a fixed list of a running client's settings over the registry alone (each value
  checked; `COS_ADDITIONS` only wider, the host installing a new pack at the next request); `cos
  client add --admin` and `cos client first-admin` name the client's first admin, whose setup link
  (`/sign-in#first-admin=<token>`, the token made offline by the owner, `cos client
  first-admin-token`, and only its SHA-256 given to the registry command and kept in
  `COS_FIRST_ADMIN`) is the only way its first account is made on a host
  of many clients (Better Auth's user-create hook); `--name` sets
  the client's `COS_CLIENT_NAME` (was `COS_PRODUCT_LABEL`, migration 1590), which `productName`
  reads from the client scope the code runs in, so the client's screens and mail name it. A
  client's product (`COS_PRODUCT`, stage 81 step 3; required at `cos client add --product`) is
  carried on its scope the same way and read by `currentProduct` (packages/core/src/product.ts):
  each client's menu follows its own product, and its environment derives `COS_PACKS` from the
  product's packs and its `COS_ADDITIONS` (`clientPacks`, packages/db/src/registry.ts); an
  addition `<pack>:<part>` is a part, not a pack (`clientParts`, stage 91 step 4). A client
  added before stage 81 keeps its `COS_PACKS` and `COS_PRESET` rows until `cos client product
  set` moves it (step 5: before and after compared, `setClientProduct` writing all four rows in
  one registry batch); a
  single-client deployment's menu and its `COS_PACKS="*"` follow its `COS_PRODUCT` var
  (`COS_PRESET` still read), else its host's `defaultProduct` (stage 81 step 6). A client
  repository's bespoke product (`menu` in its `product.ts`, started by `cos product copy gym`) is
  checked by `cos deploy` (`checkBespokeProduct`), pinned by hash in BLOBS beside its own
  extensions (`COS_PRODUCT_DEFINITION`) and read by cos-app at its first request
  (`setDeployedProduct`, refused when it does not match its hash).
  A fleet is installed as the **hosted product** (`hosts/composable/host.ts`, the owner's
  decision of 2026-11-27), not the CRM: `cos fleet install --host composable` takes that
  product's release, and every later `cos fleet` and `cos client` command names the product too. A tag's release carries a bundle of every product
  in `hosts/index.ts` (`build-release.ts --hosts all`), each built as it would be alone, with
  one `SHA256SUMS`; `npm create composable-os` and a single-client `cos install` still take the
  CRM's by its name.

- **Hostnames and the front rules** (stage 66 step 8,
  [ADR 0619](adr/0619-hostnames-and-cos-front.md); on AWS, stage 70 step 7): every hostname of a
  fleet is one the registry records. A client's staff and desk hostnames and the callback hostname,
  on the fleet's domain, reach the web process through the fleet's CloudFront distribution, one
  wildcard record and certificate for them all; it serves the staff and desk surfaces, and the
  builder's preview hostname (`<id>-preview.<domain>`, stage 87 step 2,
  [ADR 1091](adr/1091-the-draft-scope-and-the-preview-copy.md)): the client's draft scope, its
  preview copy as the database (a second schema, `d_<client id>`, copied from the client's inside
  Postgres in one unit holding the client's lock, `@composable-os/db/postgres-draft`), signed in by
  a preview ticket only, every gatekeeper refused. A client's own domain is a tenant of the fleet's
  multi-tenant CloudFront distribution with a certificate CloudFront issues for that one name,
  made once the client's CNAME points at it and named by its `_cos-client` TXT record, verified in
  the registry only once the certificate is issued and the record names the client. The web
  process answers it with the **front rules** (`frontFetch`, `@composable-os/db/front`; cos-front,
  the Worker that did this on Cloudflare, and `apps/front` are deleted): the hostname looked up
  exactly, every header that could name a client removed, and the request handed to the client's
  web target (`WebTarget`) with the client fixed from the registry; today its one target is a
  holding page, and stage 75 step 5
  adds the client's published version. Since there is no Public Suffix listing of the fleet's
  domain, three rules keep clients apart there, and under every **product's domain** (stage 133,
  [ADR 1820](adr/1820-a-products-domain-shared-by-its-customers.md): `registry_product_domains`,
  whose clients are at `<id>.<domain>` and `<id>-desk.<domain>` and nowhere else, held to that by
  the registry's triggers and again by the host as it reads): client code runs only on a client's
  own domain
  (where, since stage 67 step 13, the client's staff and desk hostnames may be too, as tenants
  served as the staff and desk surfaces; ADR 0619, amended 2026-12-09);
  on a many-client host every state-changing request comes from the exact same origin
  (`apps/app/src/server/same-origin-writes.ts`, with the existing token, allowed-origin and
  callback exceptions); and only `__Host-` cookies are read (`scripts/check-host-cookies.mjs`).

- **The registry and the client's environment** (stage 66 step 3,
  [ADR 0613](adr/0613-the-registry-and-the-clients-environment.md)): a host that serves many
  clients has its registry as the schema `registry` in the fleet's database
  (`packages/db/postgres/registry.sql`; `registry_*` tables: clients, hostnames, settings, the
  encrypted secrets' columns, a version stamp moved by triggers). Only the operator writes it;
  `@composable-os/db/registry` reads it in one batch whatever the number of clients, and nothing
  in packages/core or a pack names it. `@composable-os/db/client-environment` turns the real `env`
  and a client into that client's environment: `DB` is the handle for the client's own schema, through the one `HYPERDRIVE` binding, the
  settings in `CLIENT_SETTINGS` are the client's (or the deployment's), the operator's shared
  values pass through, a shared binding is in only through its wrapper (`BindingWrapper`; rate
  limits have one), and everything else, the host's own names and the secrets and addresses step 6
  fills in included, is left out (`ENV_NAMES`, checked against every name the app and the runner
  declare or read). `ClientDirectory` holds the registry per isolate, reads its stamp at most every
  10 seconds, matches a hostname exactly in memory and keeps one frozen environment object per
  client until the registry changes. It hands an environment out only for a client that is served
  (active, of the deployment's `COS_HOST_ENVIRONMENT`, its schema not behind); any other answer is
  a refusal with its reason (`unknown`, `unverified`, `paused`, `moving`, `schema-behind`) and no
  environment, and a failed registry read fails the call. The account's Stream credentials are
  kept apart (left out of every client's environment; step 5's creator-checked video host uses them). Without `COS_REGISTRY = "postgres"`, the client's environment is the real
  `env` with the deployment's own schema as `DB`: a single-client deployment.

- **Every entry decides the client** (stage 66 step 4,
  [ADR 0615](adr/0615-every-entry-decides-the-client.md)): on a many-client host each entry of
  the app and the runner decides the client before anything else and runs as before on its
  environment, or refuses. A request: its verified staff hostname (anything else is one plain 404;
  a client paused, moving or behind gets "being updated"), held for TanStack Start's code by
  AsyncLocalStorage (`requestEnv()`). A job (stage 68): its scope, the client's schema it sits in
  (`@composable-os/db/job-scopes`), named by the notice its commit sent and visited by the minute
  tick, which leaves out a client not served. A Durable Object: its name
  `<client>:<name>`. An entrypoint the host mints for a gatekeeper or a web app: its props. The
  runner: `callAs(<client>, <method>, args)` from the app's RUNNER wrapper, called in process. The
  shared bindings are wrapped (`@composable-os/db/client-bindings`: files by a key prefix, search
  by a namespace and client-hashed ids, Durable Objects by name, the runner by `callAs`), and
  sandbox keys carry the client. Before stage 68 a queue message carried a client stamp, a
  Workflow id the client, and crons fanned out through each Worker's queue, one message per
  client; those, parking and the OAuth key-value wrapper are deleted. `scripts/check-module-env.mjs`
  refuses the module-level `env` in the app's and the runner's code. The two-client
  suites (`apps/app/test-two-clients`, `apps/runner/test-two-clients`) run through the real
  entries with a registry and every client's database.

- **Module-level state per client, and the creator-checked video host** (stage 66 step 5,
  [ADR 0617](adr/0617-module-state-per-client-and-the-creator-checked-video-host.md)): what core
  keeps between requests (the extension schema registry, entitlements, the plan on sale, schema
  names, query embeddings, Today's failed items, the rate-limits-down notice) is a `clientState`,
  one value per **client scope**: the database a client's requests reach, held by an
  AsyncLocalStorage the host Worker gives core at load (`provideClientScope`), set by each entry
  once it decides the client, by every call into a client's Durable Object, by each Workflow step and Worker Loader callback (which the runtime enters with no scope), and by `invoke` where none did; code outside every scope is refused.
  The zone's shared caches (widgets, public content) key by the client's stamp, `<environment>:<client>`. Caches in the app and the runner are keyed by
  the client's environment. `scripts/check-module-state.mjs` (in `pnpm lint`) finds every piece
  of module-level state in the code the host's Workers load, gatekeepers included, and fails
  unless `scripts/module-state.mjs` lists it with its reason. On a many-client host each client's
  video host (`creatorCheckedVideoHost`) stamps the client as the creator of every upload and copy
  and refuses any call or playback token for a video another creator made. A single-client
  deployment gives no store: every value is one module-level value, as before.

- **Secrets and addresses per client** (stage 66 step 6,
  [ADR 0616](adr/0616-secrets-and-addresses-per-client.md)): on a many-client host the staff,
  customer and desk secrets of a client (and so its person-code and practitioner keys), its
  support cookie's key and its client-address key are derived with HKDF from the host's
  `COS_ROOT_KEY` for that client, purpose, environment and secret generation, and stored nowhere
  (a deployment imported as a client keeps its own, stored sealed; a leaving client takes its
  own). A client's given secrets (its own Google sign-in, Turnstile, judge and
  AI keys) are sealed with HPKE (X25519, AES-256-GCM) to the host's public key in
  `registry_secrets`, bound to the environment, kind, client, name and key id, written only by
  the operator's command (`@composable-os/db/registry-sealing`, which can seal but never open) and
  opened only by the directory, with `COS_SECRETS_PRIVATE_KEY`, into that client's environment,
  never into the cached snapshot. Its session cookies are `__Host-` prefixed. Each
  address (`BETTER_AUTH_URL`, `APP_ORIGIN`, `MCP_RESOURCE`, `CUSTOMER_AUTH_URL`, `DESK_HOSTNAME`,
  `STREAM_ALLOWED_ORIGINS`) comes from the client's verified hostnames, one marked per surface;
  `NATIVE_REDIRECT_URIS` is a registry setting, with `cos … import`'s loopback redirects always
  added (issue #879, ADR 0616's note of 2026-12-11). Gatekeeper callbacks arrive on the deployment's
  one callback hostname (`COS_CALLBACK_HOSTNAME`, `@composable-os/db/callbacks`), no client's;
  the gatekeeper checks the state or endpoint against what that client's connection stored. An
  OAuth return's state names its client with a MAC under that client's own derived secret
  (`CALLBACK_STATE_SECRET`), which the runner's door checks before it hands the request to that
  client's gatekeeper (`connections/callback-door.ts`, ADR 1600, proposed). The
  payments, text, inbound webhook and email-receiving gatekeepers hold one deployment's
  credentials or state for every account, so they are left out of every client's environment
  until each is made per client. Email sending is per client (ADR 0616, "Email sending per
  client"): a client's sender domains are registry rows (`registry_sender_domains`, one client a
  domain, none under or over another client's), written and verified only by the operator
  (`@composable-os/db/registry-senders`; verified once the domain is onboarded to Email Sending in
  the deployment's account), and only the verified ones reach its environment
  (`COS_SENDER_DOMAINS`). The connections process's email-send module reads them from the
  client's environment at every bind, send and apply; on a host of many clients it never reads
  `ALLOWED_SENDER_DOMAINS` and refuses any sender off them (stage 73 step 6). A client with a verified domain has the
  host's **built-in mail** (ADR 0991): the runner keeps `no-reply@<domain>` bound in the
  connections process as `con_host_mail` (no connection row, so nothing but host code reaches it)
  and the host's mail goes from it while no admin has chosen a connection; its sign-in codes apply
  without review until a human admin sets that switch. A fleet's gatekeepers are a fixed
  list, today email sending alone, installed by `cos fleet install` and kept by `cos fleet upgrade`
  (ADR 0618, "A fleet's gatekeepers"); it needs no secret, only each client's domain onboarded.

- **Core schema** (`core_*` tables): our versioned migrations, applied on deploy or upgrade. It covers
  the minimal core objects (People, Organisations, Activities, Tasks), users, settings, the approval
  queue and the audit log. Deletes are soft (Trash); a daily cron trigger on `cos-app` purges
  people, organisations, activities and tasks after 30 days through the operations pipeline
  (`trash.purge`), and admin erase redacts the append-only audit log through a sanctioned path
  ([ADR 0019](adr/0019-audit-redaction-for-erasure.md)).
- **What it costs** ([`cloudflare-costs.md`](cloudflare-costs.md)): an idle host's minute cron
  writes nothing. Each host step reads whether it has work before it calls its operation, so a
  quiet minute leaves no audit row. Its every-minute reads use indexes that hold only what is due;
  the few reads no index holds run once an hour
  ([ADR 0130](adr/0130-automation-runtime.md), amended 2026-11-24). Cost tests count statements
  and round trips (`meterDatabase()`).
- **Duplicates** ([ADR 0247](adr/0247-duplicate-rules-and-scan.md)): plain rules in code with a
  stated reason, no score. Every write that sets a name writes `name_key`, so `duplicate.check` at
  creation and the scan are indexed lookups. cos-runner's minute cron runs a bounded
  `duplicate.scan`: the one-off name-key backfill, a full scan in progress, the nightly incremental
  scan (records changed since a cursor) and the scan after an import. Pairs live in
  `core_duplicate_pair`; dismissals are kept. `duplicate.mergeMany` calls `person.merge` or
  `organisation.merge` once per duplicate, and merge re-points extension relation fields
  generically.
- **Erase reaches every store** ([ADR 0320](adr/0320-erase-reaches-every-store.md)): besides the
  record and the audit log, an erase scrubs or deletes shared activities, pending actions, AI
  summaries and vectors, assistant threads, sync's suggestions and signatures, extension
  data (generically, through relation metadata), automation run history, notifications,
  integration events and the outbox, duplicate pairs, the booking system's copy (its rows go and
  their outside refs and addresses are suppressed by keyed hash, ADR 0926), and the R2 bodies of
  synced email (through
  `core_blob_deletion`, drained after the commit and by the 10-minute cron). Erased people's
  addresses go on the **erased-address list** (`core_erased_address`, SHA-256 hashes only), which
  `sync.ingest` checks so they are not collected again. Each erase writes an **erase log** entry
  (hashes) to R2, outside the database, and `erasure.reapply` re-applies erasures after a restore.
  Model calls go to Amazon Bedrock, which keeps no prompts or answers (stage 71), and
  errors reach Workers Logs masked (`errorForLog`). An organisation erase drops a shared email's
  body only when no person is left linked to it; otherwise it scrubs the organisation's terms
  from it (ADR 0320 amendment). A person erase ends every subscription the Person pays for or
  holds as a member's own deletion does ([ADR 0533](adr/0533-erase-ends-a-subscription-at-the-end-of-the-period-paid-for.md),
  issue #293, `subscriptions/erase.ts`): before its batch commits it asks the provider to end one
  whose current period is paid when that period ends, and one past due, paused, unpaid or waiting
  for its first payment at once; nothing is refunded or charged, and the record moves with the
  provider's events. It asks once more after the commit for a checkout of theirs confirmed
  meanwhile. The admins are told of one it could not ask and of one another live Person is on, and
  `subscription.resume` and `.unpause` refuse one with a Person gone. A checkout the provider
  confirms after the erase (or whose holder was erased) makes nothing and is asked to end the same
  way.
- **The shared inbox** ([ADR 0740](adr/0740-conversations-messages-as-activities-and-private-conversations.md),
  stage 36): a **conversation** (`core_conversation`) is a core record with its person (or an
  unknown sender's address), channel, status, assignee, what it is about and a private mark; its
  messages are `email` and `chat` activities and its staff notes `note` activities, each carrying
  `conversation_id` (migration 1430 rebuilt `core_activity` for the `chat` type, after the note
  levels and kinds it carries forward). Only host code
  writes messages (`inbox/index.ts`). A private conversation is read only by admins and its
  assignee, through one rule every read path takes (the inbox's operations, timelines, activity
  reads); search, the `rec_*` views, embeddings and summaries leave it out for everyone. `inbox:*`
  permissions are core and never held by a pack role. An erase and the Trash purge delete a
  Person's conversations whole; a merge moves them. The admin's web screens (step 3,
  [ADR 0749](adr/0749-saved-replies-inbox-categories-and-the-inbox-screens.md)) are core, not pack
  screens: the inbox (`/inbox`, mine, unassigned and all), a conversation (`/inbox/<id>`), saved
  replies (`core_saved_reply`, migration 1051: a staff member's own or shared, fixed slots the
  host fills) and Settings → Your business → Inbox settings (the categories, in `core_settings` under `inbox`), and a
  Person's Conversations tab. They show only what the operations return.
- **Storage retention** ([ADR 0090](adr/0090-storage-retention.md)): the database is kept under a 10 GB
  cap, so the same cron keeps growth bounded. Successful reads by AI, extensions and automations are counted per
  hour (`core_audit_read_counts`) rather than audited row by row. Write audits are kept forever by
  default; an admin can choose 1, 2 or 7 years, and `audit.purge` then deletes older rows through
  a second sanctioned path (purge markers). Run history goes after 30 days (failures 90), decided
  pending actions are compacted to a summary after 30 days, and Settings → Platform → Storage shows the
  database size against the cap.
- **Extension schema** (`x_<extension>_*` tables): declared in extension code (`defineObject`) and
  reconciled into the client's schema by the host, additive-first. Core migrations never touch `x_` tables.
- **`rec_*` views**: generated read views, one per object (`rec_person`, `rec_organisation`, …;
  ADR 0015 amendment). They are what list operations, dashboard SQL and AI queries run against. Since migration 0020 the person,
  organisation, activity and task views are owned by the schema reconciler: core migrations change
  their `core_base_*` views, and the reconciler regenerates `rec_*` over them with extension side
  tables and formulas joined in. Extension objects read through `rec_x_<ext>_<object>`.
- **Files** are in S3 (stage 68, `@composable-os/db/s3-bucket`; R2 on the frozen Cloudflare
  fleet): one bucket per fleet, a key prefix per client, bound as `BLOBS`, never served by a signed
  link. They hold attachments (and, later, large imports: stage-1 CSV imports arrive inline,
  [ADR 0020](adr/0020-query-sql-validator-and-csv-import.md)). Older text that says R2 means this
  bucket.

Core migrations are Postgres SQL in `packages/db/postgres`: the baseline, then
`postgres/migrations/NNNN_name.sql`, which the release carries and the deploy engine and the
operator apply (every pending file in one transaction, recorded by name in `core_migrations`).
`core_meta.schema_version` is the highest applied, which `/api/health` compares with the version
the code expects.
Typed access to core tables uses Kysely ([ADR 0014](adr/0014-kysely-for-core-schema.md)).

### 4. Extensions (the AI-built layer)

An **extension** is code against one contract (`packages/sdk`): `defineObject`, `defineView` /
`defineDashboard`, `defineAutomation`, `defineTool` ([ADR 0005](adr/0005-extensions.md)).

- **Shipped extensions** are packs: they live in `packs/` and ship with the releases of the products
  that list them (stage 24). Deals/Pipelines is the first;
  Leads is the second business extension and depends on it. `lifecycle` is shipped but opt-in
  (`composableOs.optional` in its `package.json`): an admin installs it from Settings → Platform → Installed features.
- **Runtime extensions** are written by Claude in-app or via MCP. They are stored as versions in
  the client's schema (stage 68 step 3; before it, an `@cloudflare/computer` Durable Object with
  git, [ADR 0006](adr/0006-dynamic-runtime-cloudflare-computer.md)), approved as a diff, and rolled
  back by reinstalling an earlier version.

Extension code runs in the sandbox with **no network**: the Sandbox port (`SANDBOX`,
`@composable-os/db/sandbox`), implemented by `@composable-os/sandbox` (`apps/sandbox`, stage 69).
A deployment invokes each client's own Lambda function (`<prefix>-<client>`, decision 13), with no
route out; in development and tests the same entry runs in local child processes, which are not a
boundary. Inside the function every run of client code is a fresh process, killed after its run,
so nothing one run sets (globals, module state, files) is seen by the next (the 2026-12-15
amendment); only the platform's own code (the type checker) stays warm. The run reaches only the
host modules it is given (CRM operations, the AI model roles, enabled gatekeepers) through its
host process's door, with a token for that run alone. The runner's products and two-client Workers
test suites still run packs under Worker Loader, bound as `SANDBOX` in `wrangler.test.jsonc`, until
stage 97 step 4.

**Proved packs in the host process** ([ADR 2600](adr/2600-proved-packs-run-in-the-host-process.md)).
A deployment may run a shipped pack in the host process instead: it names the pack in
`COS_IN_HOST_PACKS` (empty by default), the release lists the pack as proved
(`apps/runner/scripts/in-host-packs.mjs`; Deals and Leads so far), and the installed version's source is the
release's by hash. What runs is the module compiled into the runner
(`apps/runner/src/executor/in-host.ts`), through the same `RunHost`, so permissions, the principal,
approvals, audit, run history, the time limit and quarantine are the same. Everything else runs in
the sandbox as below: runtime extensions, an organisation's own, an ejected or edited pack, one on
an earlier release's version, drafts, Code Mode, saved producers, and every build and type check.
Taking the name out puts the pack back.

A pack there may save several things as one unit
([ADR 2601](adr/2601-several-saves-as-one-unit.md)): `ctx.together` opens one transaction
(`openUnit`, `packages/db/src/open-unit.ts`) holding the client's lock, and every operation called in
it goes through the pipeline on that handle, with its own checks and audit row. All of it is kept, or
none. `RunHost.together` holds it to 20 calls and 5 seconds, and `unit-operations.ts` in core lists
what may be called in one. The sandbox refuses it, and so does a customer's call. No pack uses it
yet.

**The sandbox's security statement** ([ADR 1315](adr/1315-pack-and-extension-code-in-lambda-as-built.md),
stage 69):

- **Where the code runs.** Pack code, extension code, saved producers and Code Mode scripts run in
  a Lambda execution environment, a microVM, in the client's own **sandbox function**
  (`<functionPrefix>-<client>`, one per client: the stage's decision 13), made by `cos client add`
  and deleted by `cos client remove`. No two clients share an environment; the host can invoke its
  own fleet's functions and can make, change or delete none.
- **No route out.** The functions sit in sandbox subnets in a VPC of their own, peered with the
  box's: no internet gateway, no NAT, no VPC endpoint, and DNS Firewall blocking every name. Their
  security group reaches only the fleet's door ports on the box's private address; Postgres, the
  CloudFront listener and the other fleet's doors are closed. The function's role writes its logs
  and nothing else.
- **The door and its tokens.** The web and worker processes each have a door, a second listener
  on the box's private address (`GET /code`, `POST /call`, and `/checks` for the checks function).
  It answers only a token made for one run, held beside that run's `RunHost`, and ended when the
  run is answered or passes its deadline. What a run may do there is decided in the host.
- **Every run a new process.** Inside the function each run of client code is a new Node process
  with no `process` global, no Node built-ins and a `fetch` that throws at once, ended when its run
  is answered; only the platform's own code (the type checker) stays loaded. So no run sees what
  another left, another user's included.
- **The checks function** runs an extension's tests from the checks image, one invocation per run,
  in the same subnets, exiting after each (below, "The checks sandbox").
- **Proved on the fleet.** Part of the boundary is configuration in the private repository's
  module, so `cos fleet check --env <e>` proves it from inside both functions: nothing out but the
  door, the door only with the run's own token, the host role able to invoke only its own fleet's
  functions, and the conformance suite through the client's function
  ([`deploying-to-aws.md`](deploying-to-aws.md), "Checking the sandbox's boundary").
- **Not a boundary:** the local sandbox (child processes, `COS_SANDBOX=local`), allowed only in
  development and tests, and the narrowed globals, which keep packs from depending on Node.

How stage 3a built it ([ADR 0040](adr/0040-extension-runtime-build.md)):

- **Contract**: `defineExtension({ id, version, contractVersion, permissions, objects, fields,
  views, tools, automations })` in `packages/sdk`, with every field type and a typed formula
  language compiled to Postgres (`@composable-os/sdk/formula`). See `packages/sdk/README.md`.
- **Reconciler** (`packages/core/src/extensions/reconciler.ts`, its parts by subject in
  `extensions/reconcile/`): manifest → ordered DDL over
  `x_<ext>_<object>` tables and 1:1 side tables `x_<ext>_<target>`, plus regenerated `rec_*` views,
  dry-run by `extension.check` and applied atomically by `extension.install`.
- **Registry**: extension objects and fields join the field registry (refreshed per invocation), so
  `record.*` operations, filters, saved views, search, CSV export and history work for them. Tools
  are operations `x.<ext>.<tool>`.
- **Runtime** (`apps/runner/src/extensions/`, `apps/runner/src/executor/`,
  [ADR 0043](adr/0043-extension-executor-and-stable-loader-ids.md)):
  - **The workspace.** Each extension's versions and working copy, and the build cache, are rows
    in the client's schema (`packages/core/src/extensions/source.ts`, migration 1750; stage 68
    step 3). A write moves the extension's revision, so writes to one extension run one at a time
    from any process. In a builder's draft scope it is live's rows. It runs no code.
  - **Builds.** A build is a transpile, an import check and a TypeScript type check against
    `@composable-os/sdk`'s declarations. The type check runs in the sandbox as the platform's
    own code (`ours`). Builds are cached by
    a content hash of the source.
  - **The executor.** It runs from cos-runner's stateless entrypoint, so runs execute in parallel.
    Tool and manifest workers come from `SANDBOX.get(stableId)`: the id hashes the extension,
    commit, host modules, SDK and runtime. Only Code Mode uses `load()`.
  - **Per-run context.** Each call gets its context as arguments, including a per-run host
    object, reached over the door, serving the declared `codemode:ops`, `codemode:storage`, `codemode:log` and
    `codemode:ai` modules.
  - **Principal.** Code acts as `extension:<id>` (actor `extension`) within its declared
    permissions.
  - **Failures.** Runs are recorded. 3 consecutive failures quarantine an extension. Rollback
    reinstalls an earlier commit.
- **Shipped extensions** (`packs/<id>/`; Deals is the first) are bundled as source at build time,
  the packs the product lists and only those, and installed through the same `extension.install`
  path at boot: on an isolate's first request, which waits for it at most 2 s (a call to a pack
  not installed yet answers a retryable 503 meanwhile), and once installed checked with one read
  of the client's database ([ADR 0040](adr/0040-extension-runtime-build.md), amended 2026-11-28).
  A pack's `client/` and `blocks/` are client code and are not bundled.
- **Leads** ([ADR 0246](adr/0246-leads-as-an-extension-and-assignment-rules-in-core.md)) is built on
  the public contract like Deals. A relation to `deals.deal` refuses the install where Deals is
  missing. Conversion is a tool making several CRM calls, written to be run again. The contract
  keys it added are general: `owner`, `requireOneOf`, `titleDefault`, field
  `default`, `defaultSetting` and `editableOptions`, tool `recordAction`, automation `enabled`.
- **Assignment rules** (`packages/core/src/assignment`, ADR 0246) are core, because they apply to
  people and organisations too and must set the owner in the create's own insert. Every create path
  calls `assignOwner` in its handler. A round-robin rule's state is read there and advanced in the
  same batch by a guarded write; if another create moved it, the batch fails and the pipeline runs
  the call again, so rotation is exact.
- **Stage behaviour** ([ADR 0100](adr/0100-stage-behaviour-and-object-contract-additions.md)):
  an object's declarative `stages` key is enforced by the host inside `record.create`,
  `record.update` and `import.records.commit` (`packages/core/src/records/stages.ts`): stage rules
  (a `StageRuleError` naming the missing fields; a rule may require a read-only host fact, set
  only by the host or a person's tool, whose stages only an admin in person changes, ADR 0750),
  default stage and pipeline, probability,
  status and won/lost date, `core_transition_history` rows (read as `rec_stage_history`) and
  "Moved to <stage>" timeline posts on the record and its `timelineLinks`. Since stage 25 it runs
  on the transition engine it shares with `states` (see Behaviours,
  [ADR 0425](adr/0425-one-transition-engine-for-stages-and-states.md)). The reconciler also
  creates declared `indexes` (partial, live rows) and inserts `seed` records once.
- **UI**: generic list and record pages at `/x/<ext>.<object>` (with CSV import and export),
  a New button only for an object that declares `byHand` (its words, the few fields asked, a
  relation narrowed by another field, made by `record.create` or the pack's tool the form names;
  ADRs 1050, 1052), an edit form whose state field offers only the
  moves staff make from where the record is, only the view types its object declares (a board
  by its state, stage or a `board` field, a calendar by its declared `calendar` date, a gallery by
  an image field; ADR 1051), field widgets for every type (a select or multi-select shows up to seven options whole and
  searches more, chosen ones as chips; on a record form an admin adds to a field with
  `editableOptions` from its picker with `fieldOptions.add`; `docs/ui-rules.md` U4, U5), extension
  fields on core record pages, Settings → Platform → Installed features, set-up objects
  (`navigation: "settings"`, e.g. pipelines) under Settings → Your business, an object's list in the menu only when it suggests a place
  (`place`, ADR 1000), and Settings → Your business → General (the
  base currency, [ADR 0101](adr/0101-base-currency.md)).
- **Products** (stage 81, ADR 1002; the menu is stage 79's preset, ADR 1000): what one kind of
  business runs, as a typed value in `products/<id>/product.ts` (`defineProduct`,
  `@composable-os/products`): its `packs`, its `menu`, its `glossary` (its own words for the platform's terms, filled when a label is read: ADR 1400) and its staff `theme` (ADR 1041
  as amended 2026-12-11: one of `PRODUCT_THEMES`, the brands `design/tokens/tokens.css` marks as a product's;
  left out, the default look). The server renders the staff app with the theme of the product the
  request runs under as `data-brand` on `<html>` (`apps/app/src/components/product-theme.tsx`), and
  `apps/app/src/styles.css` loads `design/tokens/tokens.css` once over packages/ui's theme, so the
  first paint wears it; dark is `.dark` with `data-theme="Dark"`, still the person's choice. A
  client's `product.ts` that names a `theme` (`cos product copy` writes the product's) gets a phone
  `brand.ts` naming it, so the phone wears the same brand. The menu holds its places in
  order, each with a label, a lucide icon and its tabs (a pack screen `<pack>/<key>`, a list
  `<pack>.<object>` with an optional saved view, or a core page from `CORE_PAGES`), each role's
  menu by role key, where each pack's settings and set-up lists sit, how a pack's suggested place
  key maps onto its places (`absorbs`), and the order and labels of record-page tab keys
  (`recordTabs`). It may name the host's own pages its kind of business does not have
  (`without`, [ADR 1440](adr/1440-a-product-leaves-out-a-host-page.md): the gym's Suggested
  contacts), which the menu puts in no place and search does not offer;
  `places.mine` returns their addresses in `leftOut`. A menu may group its places into slices (`slices`, `landing`, `across`; stage 86,
  ADR 1080), which `places.mine` gives each person: they group Settings and name the app's pages. The
  menu staff see is the side menu (`sideMenu`: areas, each with pages; [ADR 2700](adr/2700-one-side-menu-behind-a-switch.md)), which
  `places.mine` gives as `side` (`packages/core/src/side-menu.ts`), a plain one for a product that
  wrote none; it rearranges the places and opens nothing more, and the app draws it
  (`apps/app/src/components/frame/side-frame.tsx`). A
  page may join several lists in one, which the app reads and draws at `/page/<page>`
  (`apps/app/src/components/places/mixed-list.tsx`). `gym` (an owner's 19 places in eight
  slices, a coach's 6) and `crm` (no slices) ship; [the products
  guide](guides/products.md) says how one is written and chosen. `checkProduct` holds a product to
  every pack the release carries: its menu names only packs it lists, every listed pack's
  requirements are listed, and every screen and list of a listed pack is held or left to search,
  so a pack that adds a screen fails CI until each product listing it says where it goes. A
  pack a product drops moves to its `retired` (stage 81 step 4): the client's environment carries
  them as `COS_RETIRED_PACKS` (`clientRetiredPacks`, never a registry row), cos-runner's shipped
  list marks each `retired`, and the boot's install updates one where the client has it and
  installs it nowhere else (outcome `retired`; `extension.list` never offers it).
  `checkHistory` holds each product to `products/released.json` (each product's `packs`, every
  pack it has listed, and its `setup`, every setup key a release shipped with its kind and
  hash), so no pack leaves unmarked, no released key is reused for another kind and no released
  `call` changes. A product's **setup** (stage 91 step 1, ADR 1160; `setup?: SetupEntry[]`,
  `products/src/setup.ts`) lists the set-up records and settings a business starts with, as
  `record`, `settings` and `call` entries with `{ $ref }` to earlier entries and `{ $seed }` to a
  pack's seed records; `checkSetup` (part of `checkProduct`) refuses an object, field, seed or
  setting no listed pack declares, a reference to a later key, a repeated key, and a call that
  sends or touches identity, approval policy, billing, extension authoring or starters
  (`setupRefusal`), against a catalog that carries each pack's fields, seeds, settings and tools
  and core's operations. **At install** (stage 91 step 2, ADR 1161;
  `packages/core/src/extensions/product-setup.ts`) cos-runner's `installShipped` decides once,
  before the packs install, whether the client is new on its product (`beginProductSetup`: no
  extension and no install record means new), then after them runs each entry as one operation
  call through `invokeByName` as the system user, origin `{ surface: "system", automationId:
  "product-setup", setupKey }` (`runProductSetup`), recording per key in the client's
  `core_product_setup` (migration 1870; a `$start` row per product holds new or running) what it
  made, the entry's hash as applied and as shipped, and the hash of the values it wrote, read
  back. A later run updates an untouched record or settings entry, leaves an edited or deleted
  one, keeps a dropped one, never re-runs a `call`, and gives a running business only `upgrade`
  entries. The install record's list hash includes `productSetupHash`, so a release that changes
  setup, or a client moved to another product, runs it once. An entry needing a pack the client
  lacks (`setupPacks`) is skipped as `pack-missing` and runs once the pack is installed; a failed
  entry is recorded with the install's `retry` time (from five minutes, doubling, to six hours),
  so it is tried again then, never on every request. `dryRunProductSetup` runs the setup over the builder's simulation (`simulatedCall`,
  ADR 0022) with nothing written; an entry naming a pack record an earlier entry would make is
  `deferred` to the real run, as the simulation's overlay holds core's records only. **Scenarios**
  (stage 91 step 7, Part H) are tests in `products/<id>/scenarios/` walking a day of the business
  through operations; they and each product's product test (`products/test/workerd/<id>.test.ts`,
  `productTest`: setup new, twice, the demo on top of an edited setup, then the upgrade entries)
  start from the harness `productHost` (`products/src/testing`, `@composable-os/products/testing`)
  and run in workerd on cos-runner's test host, in a run of their own (`vitest.products.config.ts`,
  `test:products`), whose setup file gives the harness its runtime (the
  runner's host, install, setup runner and pipeline; `apps/runner/test/products/`), since core
  depends on the products package. `checkProduct` fails a product with no scenario unless it is on
  `SCENARIOS_PENDING` (empty; only shrinks). `modulesTest`
  (`@composable-os/products/testing/modules`, ADR 1910) tries every general pack on a gym and on a
  trades business there, and reads each answer for another trade's words. **The catalogue is a build input** (stage 92 Part A, ADR 1180): `products/catalogue.ts` exports
  the build's `products` and `demos`, and `COS_PRODUCTS` names another `catalogue.ts` as
  `COS_HOST` names another host (`productsAlias()` in `packages/product/src/node.ts`, used by the
  runner's build, the app's Vite config, the shared vitest preset and `build-release.ts`, which
  refuses a host whose `defaultProduct` is not in it). The host's runtime reads it through
  `@composable-os/products/built` (`productById`, `PRODUCT_IDS`, `DEMO_DATASETS`, the registry's
  default `ProductLookup`); `@composable-os/products` itself names no product. A release's client
  kit carries `products.json` (each product whole: label, packs, retired packs, parts, menu and setup
  keys; `kitProducts`) and `catalog.json` (what a product may name: every carried pack's facts and
  core's operations and pages, `kitCatalog`, which `checkProduct` takes with a repository's own
  demos and scenarios through `catalogFromKit`). `cos` reads products only from them (stage 92
  Part B): `cos client add --product`, the setting checks and `cos client product set` pass the
  registry the release's products, and `cos product copy` copies a menu from the kit of the release
  the client repository is on (a kit without menus is too old). `cos fleet upgrade` refuses, before it pauses anyone, a release that
  lacks a client's product or one of its additions. A **product repository** (stage 92 Part C)
  pins a platform version in `platform.json` and holds its catalogue, products, history and one
  host: `cos product check` checks its products against that version's `catalog.json` (npm and the
  release only); `cos product test` fetches the platform's source at the commit the version's
  manifest names (the manifest checked against `SHA256SUMS` and its attestation; git checks the
  commit; cached by commit in `~/.cache/composable-os/platform`) and runs the runner's products
  suite there on the repository's products (`COS_PRODUCT_REPOSITORY`,
  `apps/runner/vitest.products.config.ts`); `cos release build` runs `build-release.ts` there for
  its host with its catalogue, twice, hashes compared, and the manifest names the platform
  (`platform: { version, commit }`, which every release now carries). `--platform-source` gives
  a checkout instead. `@composable-os/products` (the framework, without `./built` and
  `./catalogue`) and `@composable-os/demo-data` are npm packages. A private repository's release
  carries no attestation: `cos fleet install` and `upgrade` (and any command that reads a release)
  take `--checksums-only`, which checks every file against `SHA256SUMS`, downloads with the token,
  and is refused unless `GITHUB_REPOSITORY` is the release's repository. The package's tests run it. A client runs a product by the client setting `COS_PRODUCT` (stage 81
  step 3; `currentProduct` in core reads it per request).
- **Archetypes** (stage 89, ADR 1140; the mechanism and staged built, held and scheduled not
  yet): shapes a pack's object adopts from `packages/sdk/src/archetypes/` (staged, held,
  scheduled), each a function returning part of a manifest (`defineArchetype`) that the object only
  adds to (`adopt`, which refuses by name a part named again), with what goes with the object
  (set-up objects, offered views and record tabs, settings) taken by `adoptAlongside`; no base
  table, no parent pack, nothing at run time. Staged (a pipeline, its stages, and the record's
  stage fields wired to the `stages` behaviour) is taken by every object with stages: a deal, a job and
  a Pipelines card, which leaves out the lost reason and the default pipeline (ADR 1920,
  `products/test/staged-objects.test.ts`). The object carries a mark (`archetype: { name, fields }`, its field map) through its
  definition to `schema.objects`. Every shipped object's expanded manifest is snapshot-tested
  (`products/test/__snapshots__/expanded-objects.json`), so an archetype change shows its effect on
  each object; `pnpm lint` fails while it is stale (`scripts/check-generated.mjs`). **Parties**
  (ADR 1141) are a core record, `core_party` (migration 1830), on any
  object that declares its roles (`parties: { roles }`): `party.add`, `party.remove` and
  `party.list` (`packages/core/src/operations/party.ts`), granted by the object as `record.*` is;
  merge, erase and the Trash carry them (`packages/core/src/records/parties.ts`). A pack's data
  step `parties.carry` turns a retired object's records into parties in the upgrade that hides it,
  counted by the dry run first: Deals' participants moved this way. Jobs declares agency, property
  manager, landlord and tenant.
- **`places.mine`** (stage 79 step 5; `packages/core/src/operations/places.ts`, the arranging in
  `packages/core/src/places.ts`): the caller's menu, the one answer the side menu, a place's tab
  strip, search, Settings → Your business and the fixed-role shell render. Places in the preset's
  order for the caller's role (`menus[role key]`; a pack role the preset gives no menu gets every
  place holding something it passes), each with tabs of parts (`screen`, `list`, `core`) carrying
  today's routes and the names they had before (`keywords`). A screen is the caller's by
  `screens.mine`'s check, a list by `record.list` on its object, a core page by the operation its
  page reads with (`CORE_PAGE_GATES`; People also by `person.find`, for a role that finds people
  by name), and a pack role is given no list (its small shell has no record pages, stage 79 step
  12); a dropped tab leaves no trace and an empty place is dropped. Today's page is built the
  same way (ADR 1410): a screen its pack suggests as a part of Today (`onToday`) joins the tab
  holding Today's page, the leading ones first, unless the preset mentions the screen; the page
  draws that tab's parts and names no pack. What the preset does not mention goes where it suggests (the preset's place of that
  key or the one it absorbs it into, else a place of that key after the preset's); core's pages
  suggest neutral keys too, so with no preset the menu is one place per suggested key (Today,
  Inbox, People, Organisations first; Payments, Reports, Settings last). It also returns
  `settings`, by place: each pack's settings and set-up lists where the preset files them, with
  whether the caller may change each, and core's own set-up pages (`CORE_SETTINGS`: general,
  routine email, agreements, kinds of note, duplicate rules, checklists, order rules, inbox
  categories) as entries of kind `core`, each gated by the operations its page reads and writes
  with and suggesting a neutral place (General, the first group, for the business as a whole);
  a pack's settings route to its place's page,
  `/settings/business/<place>`, which draws the pack's own settings page when it has one
  (`onSettings`, ADR 2132) and the host's form when not. Settings itself is listed only for an admin or a person who may
  change something there (U15). Two statements whatever is installed, as `screens.mine`;
  every pack role reaches it (`PACK_ROLE_CORE_READS`).
- **Settings** (stage 79 step 11, ADR 1000 decision 7; `apps/app/src/routes/_app/settings/`): three
  sections in order. Your business renders `places.mine`'s `settings` and nothing else, one group
  per place, each opening `/settings/business/<place>` with the packs' settings forms, core's
  set-up pages about it and the set-up lists; People and access (users and roles, approval
  policy, assignment rules, devices, connected apps, support access); Platform, for admins only,
  the machinery alone (Installed features, Automations and their settings, Trash, System status,
  integrations, agents, AI, the adjudicator, the audit log, storage, updates, plan). A person's own
  preferences (notifications, voice, the assistant's memory, routines, their own connections,
  theme) are in the account menu. Every settings page keeps its URL.
- **Shipped views and dashboards** ([ADR 0103](adr/0103-shipped-views-dashboards-and-relative-filters.md)):
  `view.list` adds active extensions' `views` (read-only, `vw_x_…`) and `dashboard.*` their
  `dashboards` (read-only, `dsh_x_…`). An extension dashboard marked `home` was the default Home
  until `/` became Today (stage 79 step 8); the admin no longer reads it.
  Filter values `{ $relative }` resolve in the pipeline per call. Boards group by a select or by a
  relation (a deal's stage, columns in stage order).

How stage 3b added authoring ([ADR 0041](adr/0041-extension-authoring-and-proposals.md)):

```
 MCP client ── extension.write ──► working copy (/extensions/<id>/, uncommitted)
            ── extension.check ──► evaluate + typecheck + contract + formulas + dry-run reconcile
            ── extension.propose ─► commit ─► check ─► diff + host-computed impact (+ build-role
                                    summary) ─► pending action `extension.apply` (risk extension)
 Approvals inbox ── approve ──► approval.approve re-runs extension.apply as the proposer
                                 └─► installExtension: DDL + state + audit + pending status, one batch
```

- `extension.apply` is `alwaysReview`: whatever the actor or preset, it is queued, so a version
  that widens permissions never auto-applies. Approving one needs an admin (`extensions:manage`).
  `extension.approve` / `extension.reject` are the same decision as the inbox, for one proposal.
- The review detail (diff, impact, check, AI summary) is stored by proposal in
  `core_extension_proposals` (migration 0030) and shown on the approval screen.
- Shipped extensions can be extended from another extension but not written in place;
  `extension.eject` copies one into the working copy, and its approved proposal turns it into a
  runtime extension that releases no longer update.
- **Authoring is the builder's alone** (stage 87 step 10, [ADR 1090](adr/1090-the-builder.md)):
  `extension.read`, `write`, `eject`, `propose` and the proposal operations are `mcp.expose:
  false` (`EXTENSION_AUTHORING_OPERATIONS`), so neither an MCP client nor the in-app Assistant (an
  MCP client of the same server) sees or calls them; the builder calls them through its own tool
  list and the operator through the app's own calls. The approval screen no longer has a proposal
  view, and the drawing above is how stage 3b worked. `extension.list` and `extension.check` stay
  on MCP.
- **Extensions through the builder** (stage 87 step 3): the builder's tools add `extension.read`,
  `write` and `check` and `build.extension`, which commits the working copy, checks the commit on
  the preview copy and records an `extension` change (kind Record) that installs there; a failed
  check is recorded as a failed change, so Publish stays disabled. A shipped id is refused on the
  builder's surface, and eject is not the builder's. Publish applies the change with
  `extension.apply` as the person publishing, origin surface `build`, which the gate never queues
  (the call from the Assistant or MCP still is); its reverse reinstalls the earlier commit or
  disables a new extension. A change that names an extension's objects is checked after it on the
  copy, not by the dry run on live.
- **The checks sandbox** (stage 87 step 4, [ADR 1092](adr/1092-the-checks-sandbox.md); stage 69
  step 8, ADR 1310 decision 26): `cos ext test` and the screen lint run in the fleet's checks
  function, a Lambda function built from the checks image (`apps/checks`, the platform's checkout
  with the test toolchain), in the sandbox subnets with no route out, one invocation per check run
  (the function exits after each, and empties `/tmp` before and after). The runner's `runChecks`
  reads an extension's files at its commit, and the names of its tools and automations from the
  manifest evaluated in the sandbox, and hands them to `CHECKS` (`checksFunction` in
  `@composable-os/sandbox`): the host invokes the function as an event with this process's door
  and a token for the run alone; the function reads the files from the door (`GET /checks`), runs
  the checks in a job process group killed at its five-minute deadline, and posts the answer there
  (`POST /checks`). The host gives up at the deadline and a minute's margin, ending the token.
  The tests run in Node vitest under `defineExtensionTestConfig` (no workerd), with none of the
  function's environment; an extension's code never runs in a host process (a proved pack's own
  tools and automations may, ADR 2600; its tests do not). `build.extension` and
  Publish run it, and its issues join the draft's checks. The release builds the image for
  linux/arm64, proves it as Lambda runs it, pushes it to GHCR and names it in the manifest
  (`checks`); the AWS engine copies it into the fleet's ECR repository and publishes the function
  (`COS_CHECKS_FUNCTION`, `COS_CHECKS_VERSION`). Without it, or in development without the local
  server (`COS_CHECKS_URL`), the tests did not run, and Build says so.
- **Code Mode** ([ADR 0042](adr/0042-code-mode.md)): the MCP `code` tool (operation `code.run`)
  runs a client model's script as throwaway code in the sandbox (`load()` on the Sandbox port; a
  Dynamic Worker before stage 68) as the connected user's `mcp` actor.
  - **Calls.** Each `ops.call` goes through the pipeline with that user's role, scopes and
    session, so gates, pending actions and simulated reads behave exactly as for tool calls.
  - **Limits.** It needs `records:write`. It runs one script per user at a time, held by a lease
    row in the client's schema (`core_code_mode_lease`, stage 68 step 4), and is rate limited per
    user (ADR 0043).

How stage 5 runs automations ([ADR 0130](adr/0130-automation-runtime.md), test mode
[ADR 0133](adr/0133-automation-test-mode.md)), on the jobs and the workflow engine since stage 68
([ADR 1311](adr/1311-the-host-on-node.md); a Queue, an outbox and Cloudflare Workflows before):

```
 operation batch: change + automation-event jobs (≤100 changes/message, origin-tagged)
   + NOTIFY cos_jobs ─► commit ─► worker: runDue (100 at once, 5 retries, then dead)
   ─► dispatchAutomationMessages
        TriggerSource per message kind (record, approval, integration)
        ─► rails: kill switch, depth ≤ 3, cycle, bulk, debounce, conditions, fan-out, rate limits
        ─► run row (INSERT … ON CONFLICT DO NOTHING on the instance id) ─► createBatch (engine)
 minute schedule (* * * * *, per client) ─► schedules in the automation timezone, daily
                                date-relative scan (and every minute, date-relative triggers in
                                minutes, ADR 0570; runs held back by the runs-per-minute rail,
                                ADR 0573), integration events (unconsumed core_integration_event
                                rows → webhook / syncEvent triggers, ADR 0173)
 AutomationWorkflow (workflow-slice jobs): start ─► advance:<n> (executor.runAutomation via
        SANDBOX.get, the Sandbox port) ─► sleep / wait ─► review pause (waitForEvent
        approval-<actionId>) ─► finish (counters, history)
```

- **Registry.** `extension.install` syncs `core_automations` from the manifest; the consumer and
  cron load enabled automations through `core_automations_trigger_idx`.
- **Only with** ([ADR 0812](adr/0812-an-automation-that-runs-only-with-another-pack.md)). An
  automation that declares `onlyWith: ["<extension>"]` installs with its extension whether or
  not those are installed; what it names of them is checked at its extension's next install or
  upgrade while they are installed (not when they are installed). While any is not installed and
  on, it starts no new run (trigger matching, cron, a manual start, a retry or replay, a run held
  back by a rail, which stays queued: `waitingFor` in `automations/registry.ts`, one read of
  `core_extensions` by id, only when an automation names one) and `automation.list` shows it
  `waiting` with `waitingFor`. Once they are on, an object of theirs it names that does not
  exist makes it `broken` with `unknownObjects` (`unknownOnlyWithObjects`, against the schema
  registry). Nothing is stored for either. A pack's **declared parts** (below, stage 78 step 5)
  widen this to anything a pack declares; an automation in a part that is off is not in the
  registry at all (marked removed, its on or off kept for when the part is on again).
- **Replay.** Each advance replays the extension's `run` with the journal of finished steps in the
  extension's tool worker; one new `step.do` runs per advance, sleeps and waits are the workflow
  engine's (stored wake times, a wake-up job each). Steps act as actor `automation` under the extension principal, with cascade
  tags on their origin.
- **Review pause.** A gated write becomes a pending action in one change set per run; the
  Workflow waits for the decision (approval resumes, rejection follows `onRejected`, expiry ends
  the run `expired`).
- **Test mode.** One executor call with `InvocationContext.simulate`: gates recorded, writes
  dry-run into an in-memory overlay, nothing written, no events. A proposed automation is tested
  at its proposed commit with `proposal { actionId, key }` (stage 7b; report not stored).
- **Operations.** `automation.list/get/test/enable/disable/runs/run/retry/replay/cancel/explain/
  killSwitch/settings/updateSettings` (`packages/core/src/operations/automation.ts`); cos-app
  reaches the runner's `AutomationHost` RPC for test, run, retry, replay and cancel.
- **History.** `core_automation_runs` and `core_automation_run_records`, purged by the daily cron
  (30 days, failed 90).
- **Run-as** ([ADR 0170](adr/0170-automation-run-as-bindings.md)). Automations that declare
  `connections` wait until a person binds each to a connection (`automation.bindConnection`,
  `core_automation_binding`, the consent). In a run, `codemode:<gatekeeper>` resolves the slot to the
  bound connection and calls it as the connection's owner; a pending outbound action pauses the run
  like a gated write. Disconnecting, expired credentials or `user.deactivate` revoke the bindings,
  pause the automations and notify the admins.

### 5. Integrations

All external access goes through **gatekeepers**: reviewed code in the repo that owns OAuth, exposes
a capability API per resource and journals actions. We first adopted Cloudflare OS's gatekeeper
interface and `gatekeeper-kit`, with gatekeepers as Workers; since stage 73 each is a module of the
connections process on our own interface ([ADR 1314](adr/1314-connections-on-aws-as-built.md)),
and the vendored interface, kit and the gatekeepers no product used (Slack, Slack posting, MCP,
ZoomInfo, web search, accounting, the booking system) are deleted (ADR 1310 decision 29). Extension
code never reaches the network directly.

A few calls are the host's own and not a connection's, each with a key only the host holds and a
fake for local work: the Turnstile check, Cloudflare Stream, the models, and the **address
lookup** ([ADR 1690](adr/1690-one-address-field-completed-by-a-lookup.md)). The address lookup is
Google Places asked by `address.suggest` and `address.pick` for the one address field, behind a
per-caller limit and a day limit per business, with `GOOGLE_MAPS_API_KEY` set as described in
[`address-lookup-runbook.md`](address-lookup-runbook.md). No extension code is given it.

Stage 6a ([ADR 0110](adr/0110-integration-host-per-connection.md) to
[ADR 0114](adr/0114-own-gatekeepers-pickers-and-host-modules.md)):

- **The connections process** (stage 73, [ADR 1310](adr/1310-one-target-aws.md) decision 17): on the
  Node host the integration host below was replaced, gatekeeper by gatekeeper, by one process per
  fleet (`COS_ROLE=connections`; `all` runs it inside itself in development) that alone holds
  `CONNECTIONS_KEY`. Web and worker bind `CONNECTIONS`, a local call over the Unix socket
  `COS_CONNECTIONS_SOCKET` (`apps/runner/src/connections/`), and `integrationRuntime` answers core's
  port through it. Each call takes the connection's Postgres advisory lock; the connection's state,
  credentials (AES-GCM, bound to the client, connection and name), action journal and inbound events
  are the client's `core_connection_*` tables (migration 1790); its wake-ups are `connection-wake`
  jobs on the queue of our own. Gatekeepers are modules of our own interface
  (`connections/gatekeeper.ts`): the fake provider, the inbound webhooks, payments, texts, email
  sending, inbound mail and the Google and Outlook calendars; step 9 deleted the old host and the
  gatekeepers no product used. Inbound mail arrives through Amazon SES receiving in
  Sydney: SES stores the raw message in the deployment's bucket (`inbound-mail/`) and notifies an
  SNS topic, whose signed post the process checks and stores as one event per bound mailbox; the
  event's job parses the message, hands it to `sync.ingest` as a synced mailbox's mail and keeps
  its body in the client's part of the bucket (`email-bodies/`). It is offered on a host of one
  business only. The calendars (step 8, `connections/modules/calendar.ts`) are our own small
  read-only gatekeepers: OAuth with PKCE, the tokens sealed under the account, a refused refresh
  marks the connection expired until its person reconnects; each is offered only where the host
  has its provider's app (`GOOGLE_CALENDAR_*`, `MICROSOFT_CALENDAR_*`; on a host of many clients
  the operator's one app, in the connections process's own settings, ADR 1600). Gmail, Drive, Docs, Sheets,
  Slides, Chat, BigQuery, Outlook mail, SharePoint and OneDrive went with the vendored Workers
  (decision 29). An inbound request passes through web
  unchanged; a verified event is stored with its id in one transaction with the `connection-event`
  job that delivers it (at least once, applied once by its id).
- **Integration host** (the Workers host, deleted in stage 73 step 9): one Durable Object per
  **connection** in `cos-runner` that held the gatekeeper account, one facet per bound resource,
  hook controllers and sync state. The connections process's `ConnectionHost` does the same over
  rows. The database (`core_integration_connection`) mirrors connections for the UI. Operations
  reach the connections process through the `IntegrationRuntime` port
  (`packages/core/src/integrations/runtime.ts`); a host with none answers that it has no
  connections process.
- **Connect flow**: `connection.create` → provider popup → `/gatekeeper/<vendor>/*` (passed by
  web to the connections process) → `/connect/handoff#ticket` →
  `connection.completeConnect`, which activates the account only for the user who started the flow
  and the popup's nonce.
- **Outbound actions**: a gatekeeper's `submitAction` is gated as risk `outbound` by action kind and
  mirrored into the approval queue; approval applies it through the gatekeeper, in order per
  resource.
- **Sync**: hook-driven, alarm-chunked mail and calendar sync per connection (90 days by default;
  the fake provider has both, Google and Outlook calendars only since stage 73 step 8),
  written by `sync.ingest` with an indexed external key, bodies in the client's part of the bucket
  (`email-bodies/`), sharing level per
  connection, private activities, suggested contacts and job-change suggestions. A 15-minute
  catch-up alarm backs up the hooks; it stops while the connection's credentials are expired and
  starts again on a reconnect.
- **Code**: `integration.call` (MCP), and `codemode:<gatekeeper>` host modules for extension tools and
  Code Mode. From the sandbox a module's call comes back through the door to the host process,
  which calls the connections process as the caller (stage 73 step 7). Only a gatekeeper the host
  offers the business (`availableVendors`) answers: another is refused at the call, and a runtime
  extension that declares its module fails `extension.check` and `extension.install`
  (`not_offered`). A shipped pack is not refused at install, since what is offered changes with a
  business's settings.
- **Routine mail** ([ADR 0590](adr/0590-routine-mail.md)): a shipped pack declares fixed member
  emails (`routineMail` in its manifest: kinds about its records, words with slots the host fills);
  its automations ask for one with `codemode:routine-mail` naming a kind and a record. The host
  (`packages/core/src/routine-mail/`) checks the caller is a shipped extension's automation run,
  chooses the recipients from the record (its customer Person, their live guardians, a paid
  order's own address), fills and checks every value, holds anything unusual for a person (a link
  in a name, over 20 a day to one address, an AI's unapproved change, a replay), and
  writes one `core_routine_mail` row per recipient; the connections process's `sendRoutineMessage` sends
  a row's own words through the automation's bound email-send connection, whose `email.routine`
  kind the gate applies without review under Balanced and Autonomous (Cautious and the deploy floor
  still hold it). Off for each pack until a human admin turns it on (until then its emails are
  ordinary sends). Default deny: every write the pipeline records also writes, in its batch, a
  mark per field (`core_value_mark`: who stands behind that value, with its hash; a Person's
  addresses one by one, and which is primary), a copy carrying its sources' marks; an email is
  routine only when every value its own words and calendar file show, every relation followed to
  them (an `each` slot's lines included), the record, and its own address have a person's (or a
  default's) mark for the value they have now, and approving a held email marks exactly what that
  email showed. A shipped pack's tool a person runs writes as the host except the values they gave
  it; a runtime extension's tool or automation, a run that used a model or read outside text, and a
  tool called by such a run write as an AI. The daily caps (20 per mailbox, 2,000 for the
  organisation) are counted where a row is claimed. Each kind has a human admin's switch (Settings → Your business →
  Routine email), with the log, kept 12 months by default. A routine email's one Reply-To is the
  business's own reply address a human admin sets there (stage 66 step 9, ADR 0618): the host's
  routine queue names it to the email-send gatekeeper, which gives the routine kind to no other.
- **Routine messages** ([ADR 0670](adr/0670-routine-messages-text-and-push-on-the-routine-mail-path.md),
  stage 30): routine mail grown to text and push. A kind may declare a text's words and a push's
  (a title and a line, opening a screen of the business's app), checked at declaration to fit with
  every slot at its longest (two segments with the business's name and "Reply STOP to stop"; 60 and
  140 characters), and say whether its email is essential, its purpose, whether it is urgent and its
  moment. Each recipient gets a row per channel, held for what its own words show; text and push
  are off per kind until a human admin switches them on, and a Person is reached through one seam
  (`routine-mail/reach.ts`: a textable number, a phone they are signed in to the app on). Quiet hours
  ([ADR 0676](adr/0676-quiet-hours-and-urgent-messages.md)) hold texts and pushes, never email,
  until the business's window ends; the runner's minute cron releases them or marks them
  `expired`. **Host kinds** (`core.<name>`) are declared in core and asked for by host code
  (`sendHostRoutineMessage`) with an occasion, their email sent through the host's email channel
  (the account menu's Notifications → Notification delivery) on the same routine queue.
- **Texts** ([ADR 0672](adr/0672-the-text-gatekeeper.md),
  [ADR 0673](adr/0673-which-number-is-textable.md), stage 30 step 3): a routine message's text
  goes through `gatekeeper-text`, on the business's own text provider account (one provider
  interface, a fake, the provider's keys only in the connections process's settings; a module of
  that process since stage 73 step 5). Only the host's own queues use it: its routine messages
  (`routine-mail`: `text.routine`, applied by the host's decision, or `text.send`, which a person
  reviews with the number partly masked) and its phone check (`phone-check`,
  `me.phone.startCheck` and `me.phone.check`); every caller's queue is refused. Verified receipts
  and replies are stored events whose `connection-event` jobs apply them. A number is textable when it is a Person's primary mobile in a
  country texts may go to and a person (or a default) stands behind it (`phones:<number>` marks,
  as addresses), or this Person checked it by code; never one an AI added, nor one another Person
  checked, nor one that replied STOP. `routine-mail/texts.ts` claims a text with its cost against
  the month's limit in one statement on `core_text_spend` (past it, `over_limit`; admins told once
  a day, and at 80% once a month) and within its number's five a day; the minute cron hands ready
  texts over (one pool of 500 pending at the gatekeeper; a full pool leaves them ready). Verified
  receipts settle a row `delivered` or `failed`; STOP and START, read at the gatekeeper, keep the
  number on the suppression list (`core_contact_suppression`: salted hashes, kept after erase).
- **Alerts on the phone** ([ADR 2080](adr/2080-alerts-to-the-businesss-own-app.md), stage 148): a
  routine message's push and a staff notice go through `gatekeeper-push`, a module of the connections
  process that calls Apple's and Google's push services with the business's own keys (one provider
  interface, a fake, the keys only in that process's settings). Only the host's queues use it (`push`,
  `staff-push`). `core_push_device` is one phone per device session, registered by the app itself
  (`me.phone.register`, `phone.register`) and deleted with the session. `routine-mail/pushes.ts` claims
  a push, asks the consent register again and sends it to each phone once under one key, at most 20 a
  day to a person. A text waits for its push
  ([ADR 2081](adr/2081-a-text-waits-for-the-alert.md)). An urgent push goes through quiet hours, and an
  admin ticks the ways each kind goes ([ADR 2082](adr/2082-the-ways-a-message-goes.md)). Staff pick
  their notices in Settings, Notifications ([ADR 2083](adr/2083-staff-notices-on-their-phone.md),
  `notifications/push.ts`). In the app (`templates/client/apps/mobile/src/alerts.ts`) the phone's own
  question comes after a first booking, never on opening, and a pressed alert opens the booking.
- **A person's texts as one history** ([ADR 1320](adr/1320-a-persons-texts-as-one-history.md),
  stage 98): every text to and from a person is a row of `core_text_message`, its own table and
  not an Activity, with what sent it (the person, staff, a campaign, a follow-up, a program) and
  an `external_key` that makes a second delivery of the same event a no-op. Routine texts are
  written when they settle; every reply is kept with its words and matched, among the people who
  hold that number now, to the one last texted at it, else the only one who holds it, else left
  unmatched for an admin (`text.unmatched`, `text.assign`) and deleted after 30 days
  (`UNMATCHED_TEXT_KEEP_DAYS`). A text's words are kept in the history only: the audit log and a
  reply's delivered event hold neither the words nor the number. `text.thread` reads one person's history (`texts:read`) and
  `text.send` sends one text a staff member wrote (`texts:send`), through `contactDecision`,
  quiet hours, 20 a day to a number and the month's limit, then the gatekeeper's `person-text`
  purpose; a text written in quiet hours is refused with the time it may go, or scheduled and
  sent by the minute's step. A shipped pack declares the blanks a text about one of its records
  may hold (`messageBlanks`, ADR 1471): `text.send` takes the record (`about`), reads it as the
  caller, fills each blank and refuses a text with a blank it cannot fill; `text.blanks` lists
  them for the writer. The host's own details are the names and `{booking link}`, the site and
  booking page of the routine email settings (ADR 1870). Admins and members hold both permissions; no other role can be given
  them and no AI caller has them. Screens draw a text only with the shared `Conversation`
  and write one only in the shared `MessageWriter` (`packages/ui`), joined to the host by the
  `web-conversation` block: the Inbox's Texts tab lists the people the business has texts with
  (`text.people`), `text.preview` answers one text for many before anything is sent, and saved
  messages are saved replies that fit the `text` channel (`text.saved.*`, migration 1891), a
  product's starters among them. A coach (a pack role that reads people's basics under a
  looks-after limit) reads the texts of the people they look after through `text.thread`, which
  holds that limit itself, and writes none.
- **Consent to be contacted** ([ADR 0675](adr/0675-consent-to-be-contacted.md), stage 30 step
  5): one register (`core_contact_choice`, append-only: the latest row per Person, channel and
  scope is in force), one suppression list, and one question every sender asks at the moment of
  sending, `contactDecision` (`packages/core/src/contact/`): the register for the kind and its
  purpose (`account`, `follow_up`, `news_and_offers`, which needs a recorded yes and never goes to
  a child), the suppression list, where it goes (an address, the textable number, a device), its
  moment and quiet hours. A refusal is final: the row is `stopped`, never held for a person.
  Routine messages ask it for each recipient and channel when a row is prepared and ask the
  register again when an email or a text is claimed; Journeys and the inbox use the same. A
  stoppable email (an optional kind's, a follow-up's) ends with the host's stop link
  (`stopLink`: an opaque random token, only its hash kept, naming one Person, channel and scope,
  no expiry, on the business's site) and, when
  routine, carries it as `List-Unsubscribe` with one-click, which the email gatekeeper takes from
  the host's routine mail only. The public `contact.stop` takes the token and can only turn that
  scope off; the client web app's `/stop` route shows one button and posts it. Members change
  their choices in My account's Contact preferences (`me.contact.*`); staff record a member's on
  request or from paper (`person.contact.record`, a person only), never lifting a stop.
  **Every other message to people asks too** ([ADR 0678](adr/0678-every-sender-asks-the-consent-register.md)),
  at the connections process's approval queue, whatever the preset. Which actions send to people,
  and to whom, the host decides by vendor and kind from the description the approver sees
  (`peopleSendOf` in `integrations/sends.ts`): email-send's and the fake outbox's sends (stage 73
  step 9 dropped the Gmail, Outlook, calendar-invitation and MCP cases with their gatekeepers); a
  machine's send whose recipients the host cannot all see is refused. email-send asks first (`contactCheck`), every send is
  checked as it is submitted (`contactAtSubmit`), and approving one that waited asks again
  (`contactBlockedMany`, the inbox's page at once). A person's own message asks only the
  suppression list (and reaches a child's own address one to one only); anyone else's declares
  `purpose: "follow_up"` or `"news_and_offers"` through email-send, is asked in full for each
  Person (matched by the mailbox an address reaches, `peopleAtAddresses`, migration 0916; a number
  by `peopleAtNumbers`), and each copy ends with that Person's own stop link, made by the host when
  it goes. An AI's one email to one person from a person's own mailbox always waits for that
  person, and is theirs once they approve it. Who cannot be contacted is dropped (only the count is
  said); nobody left is the one plain refusal `recipient_stopped`; each refusal is audited
  (`contact.refused`, for people only). The host's own essential mail (sign-in codes, an
  agreement's copy, an order's confirmation, the cooling-off summary, a phone check, staff notices)
  is exempt.
- **Gatekeepers we wrote**: `gatekeeper-email-send` (its transport is Amazon SES v2 in Sydney,
  `sesTransport`, signed with the box's role, since stage 71),
  `gatekeeper-webhook`, `gatekeeper-payments`, `gatekeeper-text` (texts, above),
  `gatekeeper-push` (alerts, above), `gatekeeper-doors` (linked doors; the host's queue `doors` only,
  ADR 2500) and
  `gatekeeper-email-send` (modules of the connections process since stage 73 steps 3 to 6, no
  longer Workers), `gatekeeper-google` and `gatekeeper-microsoft` (the calendars, ours since stage
  73 step 8, in place of the vendored Workers). The vendored inbound `gatekeeper-email` is a module
  too (step 6), on SES receiving.
  The **accounting contract** (stage 61, ADR 0880) and its fake books went with
  `gatekeeper-accounting` in stage 73 step 9 (decision 29) and came back for the trades product
  (ADR 1660): `packages/gatekeeper-accounting` is a library (the contract's types, input checks,
  `applyWrite`, the fake books, the conformance suite) and the connections process serves it
  (`modules/accounting.ts`, `accountingGatekeeper`). The fake books (`accounting-fake`) are the
  only system, offered with the fake provider, so a released host still has no books to choose.
  The **booking-system contract** (stage 65, ADR 0920)
  stays as `packages/booking-system`, a library and no longer a gatekeeper: the session's types and
  input checks, the **file source** (`file-source.ts`), which serves the contract from files a
  business exported (people with their memberships and passes; optionally the timetable) with
  column mapping and a dry run, `match.ts`'s matching-by-address rules and the conformance suite.
  Core's `outside.*` operations read through it. Its gatekeeper and fake went in step 9. No named
  connector is planned (the owner's decision of 2026-11-24, ADR 0920).
  The host's **copy** of a business's booking system is core's (`packages/core/src/outside/`,
  migration 1410, ADR 0922), never a pack's: settings (one row, a human admin's), each loaded
  `members` or `timetable` list with its export date and counts, and the outside people (kept only
  while a member, holding a live pass, booked, or staff-linked), memberships, classes, bookings and
  coaches, in no `rec_*` view. `outside/ingest.ts` reads any `BookingSystemSession` and plans one
  set-based batch that replaces the copy of a kind (about 34 statements for a members list of
  3,000 rows, 69 for 28 days of 15 classes); `outside/match.ts` links an outside person to exactly
  one live Person by folded address, never merged and changing nothing on the Person, sends
  ambiguous ones to To match, keeps nothing of an erased address or suppressed ref, and links
  people later from `person.create`, `person.update`, `person.restore` and `import.csv.commit`.
  `outside.status`, `outside.matches` and `outside.settings.get` read it with `bookingSystem:manage`; `outside.link` and `outside.unlink`
  are a person's with it, and `outside.settings.update` a human admin's. Erase, merge and purge
  reach it (`outside/erase.ts`, ADR 0926): the rows linked to an erased Person, rows linked to
  nobody on an address only they hold, and coaches on it with no staff account (never a row
  linked to another Person or a staff account) go in the erase's batch, in a few set-based statements whatever the copy holds, their names leave
  the copy's class titles, and the linked rows' refs and their unshared addresses go into
  `core_outside_suppressed` (keyed hashes with the salt's fingerprint, and a row per erase in
  `core_outside_suppressed_erase`, carried in the erase log), which
  every load, a coach included, and `outside.link` check, refusing a salt that changed; their
  refs are never free-text erase terms. A merge moves links to the survivor and reconciles To
  match; a purge drops a purged Person's links. `outside.lists.remove` (a person with
  `bookingSystem:manage`) removes a kind or both: the list stops counting at once, every read
  holds to the current lists (`onCurrentList`), and the rows of no current list go in passes of
  2,000 rows, at most 100 a call (`outside/remove.ts`), finished by the daily maintenance.
  A list reaches the copy from a file (`outside/file.ts`, ADR 0923): `outside.file.preview` (the
  dry run, writing nothing) and `outside.file.load` (a person with `bookingSystem:manage`, never an
  AI, MCP, Code Mode, an extension or an automation) decode the exported bytes by their content
  (UTF-8, UTF-16, Windows-1252; anything but delimited text refused), bound size, rows, columns and
  cells while parsing, map columns and value maps (saved per kind, holding no person), and read the
  file through the contract's file session into the same ingest, so step 10's rules hold every
  load. The load re-plans and refuses unless its keyed fingerprint (file, mapping, current lists,
  every planned row) is the dry run's; it is one batch (one transaction), 836 statements at the
  largest file, guarded by the copy's version (`core_outside_version`, `core_load_guard`) so an
  erase or link between its plan and its write fails it; every address is cleaned and checked by
  `normaliseCustomerEmail` before its row is kept; neither operation is ever queued for approval
  (`neverQueued`). The file is held only in the request, never stored. The minute cron
  (`runOutsideListsDue`) tells the list's age once each, 3 days before and when it stops counting
  (migration 1413).
  Inbound webhooks and sync events land in `core_integration_event`; cos-runner's cron turns them
  into `webhook` and `syncEvent` automation triggers (ADR 0173), dropping private activities.
- **Notification delivery** ([ADR 0172](adr/0172-notification-delivery.md)): cos-runner's minute
  cron reads new `core_notifications` rows behind a 30 s lag through a keyset cursor and sends each
  to the email channel (and Slack, dormant since stage 73 step 9) its recipient chose, escalates unread approval notices and sends the
  daily digest ([ADR 0206](adr/0206-daily-digest.md)): changes others made to my records (read once
  a tick through `core_audit_at_idx`), tasks due, approvals waiting and unread notices, as an
  in-app `digest` notification (on by default) and by email when asked for. Every send is claimed in `core_notification_delivery` first and goes through the
  connections process as a system outbound action on the admin-chosen org email-send
  connection, gated like any outbound action. Admin channel routes (Slack) are dormant: with no
  Slack gatekeeper there is nothing to post through.

### 6. Approval pipeline

Configurable per org ([ADR 0011](adr/0011-approval-pipeline.md)):

1. **Deterministic gate** (code): actor × risk class → `auto` / `deny` / `review`, never below the
   deploy-time floor.
2. **Policy adjudicator** (optional): a second LLM (the `review` model role) or Jev (the judge) judges the
   simulated change against the org's written policy → approve / deny / escalate.
3. **Human queue**: escalations, with the adjudicator's reasoning attached.

Only human admins can change the policy. Every decision is audited.

The human queue is built (stage 2, [ADR 0022](adr/0022-approval-queue-and-simulation.md),
[ADR 0032](adr/0032-mcp-sessions-and-approval-mechanics.md)); the policy adjudicator in stage 7b
([ADR 0204](adr/0204-policy-adjudicator.md)), described at the end of this section.
A `review` decision dry-runs the operation and records a **pending action** (diff preview,
simulated result, dependencies, the agent's reason) in a **change set**, then returns
`pending_approval`. A call the host makes as the system user from the system origin is never
queued, as nobody could approve it (ADR 0520 amendment of 2026-12-08): a host step (`hostStep`) or
bookkeeping applies, and any other such call the gate would send to review is refused
(`details.rule` `system_review`), audited and logged. The dry run causes no real effect (`approvals/dry-run.ts`, ADR 0022 amendment
of 2026-11-22, which lists exactly what is and is not covered): the handler's database handle runs
only single reads, every other runtime on its context answers only its read methods (anything else
queues the call as "runs on approval"), an operation it runs through `pipeline.invoke` is
simulated over its own overlay and joins the preview, and an extension tool that may write is not
run at all until it is approved (the inbox shows the tool and its inputs instead of a diff). A
read tool's sandbox can only read. The originating MCP session's reads (`get`, `list`, `search.global`,
`activity.listForRecord`) see its pending actions applied, with **provisional IDs** for creates;
everyone else reads real data. A person approves or rejects (`approval.approve` / `reject`):
approval re-runs each action through the pipeline as the original actor, binding provisional to
real ids, and fails an action cleanly if its record changed or was deleted meanwhile. Rejection
cascades to dependents; pending actions expire after `APPROVAL_EXPIRY_DAYS` (default 7).
People review in the **Approvals inbox** (`/approvals`: change sets with readable diffs, approve or
reject whole or per item, in the place holding Approvals: the gym's Today, as "Waiting for you"),
with a count on that place's menu entry and **pending-change badges** on record
headers and list rows (`approval.pendingForRecord`). An erase also scrubs pending actions that
mention the erased record (ADR 0032 amendment).

**Policy adjudicator** (stage 7b, [ADR 0031](adr/0031-policy-adjudicator.md),
[ADR 0204](adr/0204-policy-adjudicator.md)). Admins set its mode (`off` / `shadow` / `active`,
core_settings `adjudicator`), a confidence threshold and the **written policy**
(`core_written_policy`, versioned and hashed) under Settings → Platform → Policy adjudicator, all through
human-only `adjudicator.*` operations. The pipeline records on each pending action *why* it went to
review (`review_source`: the preset, the floor, `alwaysReview`, or a pending dependency) and, after
the review batch commits, calls the context's `onQueued` hook; cos-app's runs the adjudicator in
the background (`waitUntil`), so the caller gets `pending_approval` exactly as before, and the
10-minute cron sweeps up anything missed (cos-runner's queued actions included). With the mode off
that is one settings read and no writes. Its reviewer is Jev while the judge has a key (below,
[ADR 0233](adr/0233-jev-policy-reviewer.md)), else the LLM. The LLM reviewer asks the `review` role in JSON mode, with
the policy and instructions as the system message and the change as fenced, escaped data
(`reviewPendingItem`, through the `Reviewer` interface), validates the reply with zod (one repair round; invalid, empty or cut off →
`escalate`, confidence 0), and stores one verdict per action in `core_adjudication` with an
`adjudicator.verdict` audit row. In shadow mode that is all. In active mode a valid `approve` at or
above the threshold, for an action the preset (or a dependency) routed to review, whose risk is not
outbound, schema or extension and whose dependencies are applied, is applied through the approval
machinery as the original actor with `decided_by = adjudicator`; every other verdict, `deny`
included, stays pending for a person with the reason shown. Verdicts appear beside each item in the
Approvals inbox for people who may approve, and never in what `approval.*` or `audit.list` return
to the assistant, MCP clients, automations or extensions. `adjudicator.agreement` (Settings) reports
the agreement rate against people's decisions.

### MCP

`/mcp` on `cos-app` ([ADR 0021](adr/0021-mcp-surface.md), ADR 0032): `workers-oauth-provider`
wraps the Worker (OAuth 2.1, dynamic client registration, PKCE, one-hour access tokens and
30-day refresh tokens). Its store is `core_oauth_kv` in the client's schema (stage 68 step 4): the
library is handed an object with a key-value namespace's methods over that table, and the daily
maintenance sweeps its expired keys. `/oauth/consent` signs the user in through
the identity adapter and grants scopes `read`, `write` and (admins only) `admin`; effective
permission is role ∩ scopes. Each authorization is a **connected app** (`core_connected_app`),
which is also the MCP session; revoking it stops its tokens at once. `/mcp` is the MCP SDK's own
stateless Streamable HTTP handler (`createMcpHandler` from `@modelcontextprotocol/server`, stage 72
step 5; `mcp/transport.ts`) with an MCP SDK v2 server per request
(`apps/app/src/server/mcp/`): curated tools (operations flagged `mcp: { curated: true }`),
`describe_operations` / `call_operation` for every other MCP-exposed operation, the
`crm://schema` resource and server instructions. Calls run as actor `mcp` with origin
`{ surface: "mcp", clientId, clientName, sessionId }`, rate-limited per connected app. See
[`docs/mcp.md`](mcp.md).

### The builder (stage 87)

Build ([ADR 1090](adr/1090-the-builder.md), [spec](stages/87-the-builder.md)): a business's owner
and admins change its app's design by talking to the builder at `/build`, a full-screen page outside the
app's frame, reached from a Build link the frame draws for `extensions:manage`. A product may turn
Build off whole (`build: false`, [ADR 1420](adr/1420-a-product-may-turn-build-off.md); the gym
does): `productHasBuild()` (`packages/core/src/product.ts`) is read by the pipeline (every `build.*`
operation refused), the builder's chat and `/api/build/*` (404), the session (`build`, from which
the frame draws the link and `/build` is found or not) and the Assistant's instructions. Saved
views and dashboards (`view.*`, `dashboard.*`) are not Build's and are unaffected.

- **The chat.** `BuildChat` (`apps/app/src/server/build/chat.ts`), one per client, as rows in its
  schema (`core_build_message`, `core_build_turn`, `core_build_notice`, migration 1782; stage 72
  step 3, ADR 1313). One chat the admins share (each message says who wrote it), one turn at a
  time by the thread lock (`build`; a message sent meanwhile waits in the process running the turn,
  and another process refuses it with 409), model role `build`, agent-core's assembly and tool
  loop. The running turn is the web process's (`BUILDER`, `createBuilderHub`). `/api/build/turn`, `/api/build/chat`,
  `/chat/stream` and `/chat/stop` reach it; it checks `extensions:manage` itself.
- **Its tools.** An in-process MCP client of `createCrmMcpServer` in the builder's mode
  (`McpCaller.build`), actor `assistant`, origin surface `build`: every read, and the **builder
  tools** (operations declaring `build`: a label, plain words and a reverse,
  `packages/core/src/build/reverse.ts`; today the shared screens, `view.*` and `dashboard.*`, and
  never settings, records, journeys or automations). A builder tool's call is recorded through `build.change`
  instead of being applied; anything else is refused (`builderCall`, `NEVER_BUILDER_TOOLS`).
- **The draft** (`core_build_draft`, `core_build_change`, migration 1730): one per business, a list
  of changes in order, each with its input, its dry-run answer, words, label, who asked, what it
  uses (`depends_on`, from the ids earlier changes made) and its state. `build.change` dry-runs the
  whole list and then the new call in one simulation (`packages/core/src/build/draft.ts`, test
  mode's path, carrying each change's ids from its recorded run to this one) and records the
  change only if it would apply. The gate never queues a call on the `build` surface made by a
  person or a dry run (Publish is the review); the deploy floor and a deny still apply.
- **Publish and History** (`build.publish`, `build.history`, `build.goBack`,
  `core_build_version`): Publish takes the lock (`build.lock`), dry-runs the list again, replays it
  on live as the publisher with `origin: { surface: "build", change, askedBy }`, rewriting draft
  ids to live ones, reads each change's earlier value first and records its reverse. A change
  failing on live stops there: what applied is a version, the rest stays in the draft with the
  reason. Going back drafts the reverses of every later change, newest first. Erase redacts the
  build tables (`build/erase.ts`).
- **The preview copy and draft scope** (step 2,
  [ADR 1091](adr/1091-the-draft-scope-and-the-preview-copy.md)): a second schema per client (`d_<client id>`, a copy of
  the client's schema made inside Postgres in one unit holding the client's lock), reached by the operations as `ctx.buildPreview`
  (`apps/app/src/server/build/preview-port.ts`). `build.change` applies each change to it; Undo,
  `build.refresh` and Publish fill it again and replay the draft and its sample rows
  (`build.sample`); Publish and Discard throw it away. `build.preview` answers a ticket for the
  preview hostname, where the app runs in the client's draft scope (every store the draft's own,
  every gatekeeper refused and recorded). Build shows it in a frame (`BuildPreview`, with
  `PreviewBridge` inside the frame for outlines and renewed tickets).
- **Not yet** (later steps): extensions through the builder, starting a
  product, pointing, the monthly limit.

### 7. Identity

A deploy-time **identity adapter** ([ADR 0008](adr/0008-identity-adapters.md)): Better Auth, selected by env var.
Stage 71 deleted the Cloudflare Access adapter: on AWS nothing but CloudFront is in front of the
host, so no header Access sets could be trusted. The MCP OAuth 2.1 server sits on top and delegates
login to the active adapter. Identity is never runtime-pluggable.

**The desk origin** ([ADR 0649](adr/0649-signing-at-the-desk.md)). A request to the host's second
hostname (`DESK_HOSTNAME`, `desk.` before its name) is answered first, by its own handler, and
serves only the enrolled tablet's two pages and its calls, and the **hand-over page** (`/accept`,
[ADR 0753](adr/0753-acceptance-of-a-record.md)) and its four calls: no admin page, server
function, HTTP surface, MCP or sign-in. The staff origin answers the desk's paths as not found. The
tablet holds no sign-in, only an enrolled device's credential
([ADR 0780](adr/0780-the-enrolled-device.md)); the business's phone holds only the one hand-over's
cookie.

In `cos-app`, one TanStack Start request middleware resolves the **Principal** for every page
route, server route and server function call. Everything is private by default: only `/sign-in`,
`/api/health`, the adapter's own routes (`/api/auth/*`) and server functions in `*.public.ts` files
are reachable without one. The OAuth routes (`/oauth/*`, `/.well-known/oauth-*`) and `/mcp`
are handled before TanStack Start by the OAuth provider, which checks Bearer tokens itself. A request without a Principal is redirected to sign-in (pages) or gets
a 401 (APIs, private server functions). A `*.public.ts` server function answers a request with no
Principal as it would anyone. A server
function is judged by its file in the function middleware every server function runs
(`serverFnAccessMiddleware` in `start.ts`), over HTTP or in-process while a page renders: the
request middleware is never told which function a request names. A function whose file is not
known is refused. `pnpm --filter @composable-os/app test:built` calls every server function of a
production build with no session (CI's full suite runs it, nightly and before a release).

**Staff accounts and invites** ([ADR 0455](adr/0455-staff-invites-and-native-sign-in-by-tokens.md)).
Sign-up stays closed after the first user (`AUTH_ALLOW_SIGNUP=false`). A human admin invites a
person by address on Settings → People and access → Users and roles (`user.invite`, not on MCP), with the role, pack role and
grants the account will hold. They accept by signing in with a code the host emails to that
address (Better Auth's email OTP plugin, two of its routes served); the account is made in one
insert with what the invite says, and an invite never applies to an account that exists. The host sends staff mail itself, on the one connection chosen for the
host's mail (on a host of many clients, with none chosen, its built-in `no-reply@` mail, ADR 0991). A code goes only to a verified address; a staff member confirms their own (the first
admin's password sign-up leaves it unconfirmed) with a code sent to it (`user.confirmEmail`,
ADR 0457). A native app's or a command-line tool's browser sign-in (`/native/staff-sign-in`) shows
a confirm page and hands its code over only on the confirmed, same-origin POST. Deactivating an
account ends its cookie and device sessions.

### 8. AI

**Model roles** (`build`, `assistant.core`, `assistant.subagent`, `summarise`, `extract`,
`classify`, `embed`, `vision`, `review`, `transcribe`, `speak`, `dictation.cleanup`; the
assistant, speech and dictation roles from stage 17, [ADR 0351](adr/0351-assistant-model-roles.md)) map to a provider and model in the core **model role registry**
(`packages/core/src/ai/roles.ts`, [ADR 0009](adr/0009-model-roles.md),
[ADR 0150](adr/0150-model-role-registry-and-ai-sdk.md)). Code asks for a role, never a model.

```
 operation ── ctx.models.run("summarise", …) ──► registry: shipped (Bedrock) → AI_MODEL_ROLES → Settings → Platform → AI
                                                    │ capability check (tools, JSON, context, vision, embeddings)
                                                    ▼
                                AI SDK ── @ai-sdk/amazon-bedrock ── SigV4 (the box's role, or AWS_* keys) ──► Bedrock
                                            Australian profile (au.<model>, ap-southeast-2) when the model has one,
                                            else on demand in Sydney, else the US profile (us.<model>, us-east-1)
                                       └─ other providers ── the provider's own URL with the operator's AI_KEY_<P>
 every call's tokens ─► core_ai_usage (day, role, provider, model) ─► Settings → AI, priced from the catalogue
```

- **The registry** resolves each role through shipped defaults (every text role on Amazon
  Bedrock: Amazon Ergo for chat and agent work with a Nova fallback, Nova Pro for vision, Titan
  Text Embeddings V2 at 512 dimensions for `embed`; stage 71), deploy config (`AI_MODEL_ROLES`)
  and admin overrides (`core_settings.ai_settings`), rejecting models without the role's
  capabilities, with one fallback per role. cos-app passes the runner to operations as
  `ctx.models`; cos-runner uses the same registry for `codemode:ai` and proposal summaries.
- **Providers** (`packages/core/src/ai/roles.ts`, `client.ts`): `bedrock` needs no key, since
  the box's role may invoke it (`AI_BEDROCK=true`, or `AWS_ACCESS_KEY_ID` and
  `AWS_SECRET_ACCESS_KEY` off the box); `@composable-os/aws` signs each request. A catalogue
  entry names the inference profiles its model has; `bedrockRoute` picks the Australian profile
  first, then Sydney on demand, then the US profile, and never the APAC or Global profiles.
  OpenAI, Google AI Studio, OpenRouter, DeepSeek, Anthropic and OpenAI-compatible endpoints stay,
  called directly with a key the operator sets as a secret. A deployment can pick a **model
  role preset** (`create-composable-os --model-roles deepseek-flash`,
  [ADR 0192](adr/0192-deepseek-provider-and-model-role-presets.md)), stored as its
  `AI_MODEL_ROLES`.
- **Settings → Platform → AI** (`ai.*` operations, admins): per role provider, model, the
  Bedrock profile it is called through, fallback, capability badges, a Test button and a warning
  when `review` shares the assistant's model (ADR 0031). Provider keys are the operator's
  secrets, **never in the database and never set from Settings**
  ([ADR 0151](adr/0151-provider-keys-as-workers-secrets-or-byok.md), stage 71). Usage and spend
  per role come from the host's own count (`core_ai_usage`, priced from the catalogue; a model
  with no price is shown as unpriced).
- **The residency statement** (`residency.get`, admins; `packages/core/src/residency.ts`, stage 71
  step 6): what the host stores stays in Sydney, and every outside service that is on for the
  client is named with where it runs, what passes through it and why it is on. It is read from
  the client's resolved roles and the keys set: Bedrock's US profile with the roles that use it,
  each other provider with a key, AssemblyAI, the judge, Turnstile and Stream. The fleet-wide
  statement is in `docs/deploying-to-aws.md`, "Where data is".
- **Stage 17 additions** ([ADR 0351](adr/0351-assistant-model-roles.md)): `assistant.core` (the
  front agent) replaces `assistant`, whose old config maps to it; `assistant.subagent` is the
  default for agents, and an agent profile may name another role, never a model. Every role has
  settings for thinking, max output tokens and temperature. The registry carries prices for
  uncached input, cache writes, cached reads and output, and a published cache lifetime where
  known, for the compaction planner ([ADR 0341](adr/0341-compaction-cost-model-and-cache-lifetime-learner.md)).
  `transcribe` (AssemblyAI streaming) and `speak` (AssemblyAI-TTS-1) share one key,
  `AI_KEY_ASSEMBLYAI` (a Workers secret; voice is off until it is set). They are streaming
  sockets, with usage logged by us in
  `core_voice_usage` ([ADR 0349](adr/0349-voice-on-agents-voice.md)). `dictation.cleanup` runs with
  thinking off.
  Within a config layer, `assistant.subagent` and `dictation.cleanup` follow `assistant.core` unless
  set themselves, and `AI_MODEL_ROLES` still reads `assistant` as `assistant.core` with a
  deprecation warning (migration 0351 rewrote stored admin settings).
- **Allowance and the builder's limit** ([ADR 0211](adr/0211-plans-and-entitlements.md)):
  `platformAi` entitlements gate the models the fleet pays for (Bedrock); a provider keyed by the
  operator is never blocked. Usage is counted in `core_ai_usage` per day, role, provider and model
  (migration 1761), `billed` meaning Bedrock. The builder's role `build` is limited
  per client per calendar month (stage 87 step 7, `packages/core/src/build/monthly-limit.ts`):
  its rows in `core_ai_usage` priced at their model's rates (else the role's peak rates), against the operator's
  `COS_BUILD_MONTHLY_USD` registry setting or the host definition's `buildMonthlyUsd`;
  `build.usage` answers the month's use, and at the limit a builder turn is refused.
- **Summaries** (`summary.*`, [ADR 0153](adr/0153-ai-summaries.md)): record summaries (people,
  organisations, deals), meeting prep, one-liners for long emails and notes, and change-set
  summaries for approvers. Cached in `core_ai_summary` by a SHA-256 of their facts and the model,
  so any change makes them stale; generated only on request; labelled AI-generated. The daily
  digest ([ADR 0206](adr/0206-daily-digest.md)) opens with a one or two sentence AI overview (one
  `summarise` call per digest, in cos-runner's cron, labelled AI-generated; the plain digest
  without AI or on any error).
- **Semantic search** ([ADR 0154](adr/0154-embeddings-queue-and-vectorize.md), pgvector since stage 71,
  [ADR 0155](adr/0155-hybrid-search-similar-records-and-retrieval.md)):

```
 write ─► pipeline commit ─► stage 5 record events (jobs) ─► automation-event handler ─► embedRecordEvents
         (no embed role, erase, sync: core_embedding_queue rows in the batch ─► onCommitted ─► drain)
                                       10-minute cron (cos-app) ─► backfill + drain retries
 drain: text per record ─► SHA-256 unchanged? skip : embed role (Titan, one text a call) ─► core_vectors (the client's schema)
 search.hybrid: full text (all words, any word) + core_vectors nearest (cosine) ─► reciprocal rank fusion ─► Cmd-K, retrieval
 record.similar: the record's stored vector ─► core_vectors nearest ─► "Similar records"
```

  Private and metadata-only synced activities are never embedded; an erase deletes vectors and
  summaries. Changed records are embedded from stage 5's record events by the runner's
  `automation-event` job handler (a queue consumer before stage 68); the database queue is only the
  fallback (ADR 0154 amendment). Vectorize is not on the Node host: search there is full-text only
  until stage 71 moves search by meaning to pgvector.
- **Bindings are optional** ([ADR 0156](adr/0156-optional-ai-bindings-and-local-stand-ins.md)):
  `COS_AI=off` turns all of it off for a client or a fleet, on the server and on its screens
  ([ADR 1800](adr/1800-a-switch-that-turns-ai-off.md); a live fleet is off unless a client says on).
  Without Bedrock (`AI_BEDROCK`) or a keyed provider, AI features say AI is not configured and
  search is full-text only. `core_vectors` is in every client's schema where the database has the
  `vector` extension (migration 1760); the box's Postgres image includes it. Locally `AI_FAKE_MODEL=true` answers
  every role with deterministic stand-ins and keeps vectors in memory.
- **The in-app assistant** (stage 17, [spec](stages/17-assistant.md); ADRs
  [0340](adr/0340-one-assistant-thread-per-user.md) to [0351](adr/0351-assistant-model-roles.md);
  earlier [ADR 0030](adr/0030-in-app-assistant.md), [ADR 0200](adr/0200-in-app-assistant-build.md),
  [ADR 0201](adr/0201-assistant-reasoning-content.md)):

```
 Browser (sidebar · /assistant) ──WebSocket /api/assistant/socket (chat frames)──┐
                                                                                  ▼
 web process: the person's thread (thread.ts)   one writer: advisory lock cos-thread:<schema>:assistant:<user>
   rows: core_assistant_message (search), _turn, _meta, _turn_event; one core_assistant_thread row
   ├─ turn engine ─ context assembly ─ chatModels("assistant.core") ─ tools = in-process MCP client
   │     └─ approvals (tap · typed · spoken, Jev-checked) ─ change sets ─ adjudicator
   ├─ events ─► own sockets; every 50 ms ─► core_assistant_turn_event + NOTIFY cos_assistant
   │             └─► other web processes' sockets for the same person
   ├─ compaction planner (pure cost model, wake-up assistant-idle before cache expiry)
   ├─ memory writer (inline, Jev-gated) ──► core_memory
   ├─ voice: call socket ⇄ VoiceCalls (agent-voice) ⇄ AssemblyAI; one call per person per process
   └─ spawns ──► agent job: rows + slices on the queue (worker process)   (assistant.subagent)
                    └─ stages change sets; reports progress to the thread; never chats
 cos-runner: AutomationWorkflow ─ personal routine ─ gates (plain, Jev) ─ step "message me"
   ─► routine-delivery job (worker process) ─► the person's thread
 Connected assistants: thread ⇄ thread via core.agentMessage (Jev-adjudicated, logged)
```

  Each person has **one thread** that never resets, kept as rows in the client's schema with one
  writer at a time (stage 72 step 3, [ADR 1313](adr/1313-the-assistants-thread-on-node.md)); the
  docked sidebar and `/assistant` show the same thread (ADR 0340). What
  still holds from stage 7b: the assistant is an MCP client of the same server `/mcp` builds per
  request, connected in process, so its tools, descriptions and results are an external client's;
  it acts as actor `assistant` for the signed-in person with origin `{ surface: "assistant",
  sessionId }`, its pending actions group in the session's change set, and it keeps and replays
  reasoning content (ADR 0201). The database holds one `core_assistant_thread` row per user, written once
  per finished turn, and the people, organisations and hashed emails each turn referenced, so an
  erase finds the thread and scrubs it before it commits (ADR 0019 amendment,
  ADR 0320); since stage 72 step 7 it also scrubs the thread's turn rows, events and compaction
  note, the builder's chat (`core_build_message`, `core_build_turn`) and agents' job rows, and a
  client's export carries all of them. `EVAL_VIA=assistant` runs the eval sets through it.

  The context keeps a byte-stable cached prefix (instructions, tools, memory, a "where we left
  off" note, messages since the compaction) and puts pending memory lines, page context and
  display facts in the tail. **Compaction** is decided by a pure cost model between rails (never
  below 24k tokens, always before 80% of the window), with a cache lifetime published per model or
  learned from cache hits (ADR 0341). **Memory** lives in the database (`core_memory`), is read live each
  turn, is written inline by `memory.propose` and checked by Jev (`memory.write`,
  `memory.condition`), and never holds customer facts: those become a note the person approves
  (`activity.proposeNote`). With the judge off, every save is read back for the person to confirm.
  The thread keeps only when the block last folded; lines active since then ride in the tail
  until compaction calls `foldPendingLines()`, and conditional lines join the tail only on a
  matching record. Deleting a line's source message deletes it, an erase reaches it through
  `core_memory_refs`, and only the chat can write it, never an agent (ADR 0342). **Routines** are personal automations on the existing engine
  (`core_automations` with `scope = 'personal'`, plus `core_routine`) that message the thread. Their
  Workflow runs plain then Jev gates and queues ids on `cos-routine-delivery`, which cos-app consumes
  to post the message, since cos-runner cannot bind back to cos-app (ADR 0343). Since stage 68 the
  ids are a `routine-delivery` job in the client's schema, which the worker process runs into the
  thread (stage 72 step 3). Longer work runs as **agents**: a job's
  row, its working rows (`core_agent_job_work`, `core_agent_job_message`) and its slices on the
  client's queue, run by the worker process (`apps/app/src/server/assistant/job.ts`, stage 72 step
  4; the `AgentJob` Durable Object is gone), that stage changes for review and never block
  (ADR 0344). `agent.start` checks a **grant** in code against what its starter may do, the judge's
  `grant.leastPrivilege` checks it against the brief (off: the person confirms it first), and a job
  queues behind the limits in `core_agent_job`. It works in slices of 8 model steps, one at a time
  (a slice holds the job's lease; a watchdog wake-up past the lease runs it again if its process
  died), as actor `assistant`
  with session `job:<id>`, and a guard in the pipeline routes every write: an empty field, a note or
  a task applies at once, anything else goes into the job's change set, and something outside the
  grant comes back as its own card. Its report joins the thread, and it deletes its working rows,
  keeping only its work row and a reminder wake-up while changes wait. Approvals can be tapped, typed or spoken
  (`approval.decide`), with a Jev intent check on the person's own words and a second step for high
  risk that the server enforces, the two-step button or the exact phrase (ADR 0345). Rich messages are
  **A2UI** from a versioned catalogue (ADR 0346); plugins (ADR 0347) were withdrawn by ADR 1090;
  **connected assistants** in the same workspace exchange Jev-checked messages under a contract
  (ADR 0348); **voice** (ADR 0349, on Node since stage 72 step 6) is the web process's own: the
  call socket reaches the thread through stage 74's upgrade path, and `VoiceCalls` in
  `packages/agent-voice` relays the browser's audio to AssemblyAI and the reply's speech back, in
  the protocol the Agents SDK's `VoiceClient` speaks (that client is vendored in
  `agent-voice/src/vendor/`; the `agents` package is gone): a spoken message is a normal turn in the
  thread (`via: voice`), the browser reports played milliseconds and the thread stores what was
  heard (`playout`), and the model is shown only that. The general machinery lives in
  MIT-licensed `packages/agent-*`, which never import CRM code; the CRM binding is in
  `packages/core/src/assistant/` and `apps/app/src/server/assistant/` (ADR 0350).

  As built in wave 1 (W1, W10): `agent-core` holds the thread model (`ThreadMessage` with `seq`,
  `turn`, `role`, `via`, `parts`, `playout`, `deletedAt`), the asynchronous message store interface
  (stage 72 step 2; `PostgresMessageStore` in core keeps a thread as rows of `core_assistant_message`
  with Postgres search), context assembly (`assembleContext`, `prefixHash`), pending-line slots, the unread count,
  the turn loop (`runTurn`) and the channel seam. `AssistantThread`
  (`apps/app/src/server/assistant/thread.ts`, stage 72 step 3) keeps the thread as rows, stores
  each user message with its tail block so history replays byte for byte, and runs a turn in the
  web process that took the message, under the thread's advisory lock (`assistant/lock.ts`; a
  message while another process holds it gets 409, and a dead process's turn shows as
  interrupted). It streams the turn's events to the person's sockets in this process
  (`AssistantHub`, bound as `ASSISTANT`, kept apart per client by `keepScopedApart`; the socket
  comes through stage 74's upgrade path) and to the HTTP turn route, and every 50 ms writes them to
  `core_assistant_turn_event` with a `NOTIFY cos_assistant` naming only the process, the scope,
  the person and the last sequence number, so another web process forwards them to its sockets and
  a reload resumes from the table (`/thread/stream?after=N`). The reply, the turn's status and the
  next idle wake-up are stored, and the lock released, before `turn-end` is sent. The browser keeps one socket per tab (`ThreadProvider`): both views show the
  same items, and a reply that arrives while the chat is on screen on any device is already seen.
  `thread.search`, `thread.deleteMessage`, `thread.markSeen` and `thread.status` are operations
  over the `assistantThreads` port; `thread.open` and `thread.finishTurn` are the thread's own
  bookkeeping. `pnpm lint` runs `scripts/check-agent-imports.mjs` and its test.

  Compaction (W2) is in `apps/app/src/server/assistant/compaction.ts`, behind a few hook points in
  the thread, over agent-core's maths. The model is sent the messages after the last compaction;
  there is no other trim. Each response's usage becomes cache observations and per-user usage
  stats in one `core_assistant_meta` value, then the planner runs at the turn's end. It either
  compacts or sets the thread's one idle wake-up (`assistant-idle` on the client's queue, keyed by
  the person) just before the estimated cache expiry, and the worker's run of it asks the planner
  again. A compaction makes one summary call on `assistant.core`
  over the last turn's exact prefix and history, then commits the note and the seq it covers in
  one transaction. Messages are never touched, so everything stays searchable, and a turn arriving
  during the call runs on the old context and simply falls after the seq. The review data rides on
  `thread.finishTurn` into `core_ai_cache_observation`, `core_ai_compaction_decision` and
  `core_ai_cache_estimate` (migrations 0358 to 0360; observations and decisions kept 180 days by
  the daily cron); an idle alarm or a compaction writes through `ai.recordCacheReview`.
  `ai.cacheReport` exports it for `pnpm ai:replay-cache`. Settings → Platform → AI shows the lifetimes
  read-only and the admin rails (`ai.cacheSettings`, `ai.updateCacheRails`).
  In the app (ADR 0030 amendment) the panel is docked on the right of the shell on tablets and
  desktops, beside the page, and stays mounted across page changes; on phones it is a sheet.
- **Cards** ([ADR 0346](adr/0346-a2ui-catalogue-and-saved-producers.md)): rich messages are A2UI from
  the versioned catalogue in `agent-a2ui`, drawn by the app's component map
  (`apps/app/src/components/assistant/cards/`, charts through the dashboard widget renderers). A
  card is an `a2ui` message part stored with its text fallback, which is all the model reads. The
  model sends one with `show_card` (`a2ui.show`); a saved producer makes one with `a2ui.produce` and
  no model, on a stable `SANDBOX.get` worker that can only read, as the viewer. Invalid cards show
  their fallback. A button on a host card calls its operation as the viewer; a button on a model's or
  producer's card calls `a2ui.act`, which runs it as actor `assistant` so the gate applies. The
  approval card (`cards/approval.tsx`) asks a second tap for high-risk items (ADR 0345).

- **The judge** ([ADR 0230](adr/0230-jev-as-the-typed-judge.md),
  [ADR 0232](adr/0232-judge-defaults-and-user-decisions.md), [`docs/jev.md`](jev.md); stage 11,
  complete: the seam, every placement and the settings): a seam beside the
  registry, not a model role (`packages/core/src/judge/`, `ctx.judge` built by `judgeFor`).
  Code asks it typed questions (Choice, Noul, Score) at a named **placement** and gets
  probabilities; code holds the thresholds and decides. Its provider is **Jev**, pinned in code,
  called directly with the operator's `TYPESAFE_API_KEY` secret. Placements: does a proposed automation or extension do what the
  person asked (advice), the adjudicator's Jev reviewer (fails closed), each summary statement
  against its facts, model-written outbound messages (fails closed), job changes from signatures
  and the shape of a described widget. Without a key the judge is off and nothing changes.
  Each placement is on or off by layers: shipped default (on unless it sends record content;
  `approval.intent` is the exception, on when self-hosted and forced off on hosted),
  the `JUDGE_PLACEMENTS` deploy var, then human admins (`judge.update`). Built so far:
  `authoring.intent` asks five Choices per added or changed automation in `extension.check`
  (given a request) and `extension.propose`, adds `intent/*` warnings, stores the verdicts on
  the proposal row (`intent_check`); the assistant passes
  the person's own words (`personsWords`, set by their thread). Thresholds come from
  labelled sets (`pnpm eval:calibrate`, `evals/judge`), and tests and CI only replay committed
  recordings ([ADR 0231](adr/0231-judge-calibration-and-replay.md)). The automations eval graded
  intent with the same questions (withdrawn until the builder drives it, stage 87 step 3). `summary.generate` checks each statement of a new summary and
  removes what the facts do not say, storing the verdicts with the cached row (`checks`); a
  change-set summary the judge could not read is withheld, and a change-set summary describes only
  the change, never why: the approval screen shows the "Agent's reason" on its own
  ([ADR 0237](adr/0237-summary-statements-placement.md)).
  `submitOutbound` (cos-runner's integration queue) reads a message an AI actor wrote: a finding
  or no answer turns an automatic send into a review, with the findings on the pending action
  (`outbound_check`) for human approvers; the person's words reach it from `integration.call`
  and from Code Mode's gatekeeper calls ([ADR 0238](adr/0238-outbound-message-placement.md)).
  `sync.ingest` asks whether a known person's changed signature (from a mailbox that shares full
  content) means a different employer, and suggests a job change only then; if the judge fails,
  the old string compare decides ([ADR 0236](adr/0236-sync-job-change-placement.md)).
  `widget.describe` asks which shape the prompt wants before generation and sends a widget of a
  type that cannot show it back once ([ADR 0239](adr/0239-widget-shape-placement.md)). On a hosted
  deployment the placements that send record content stay off in code.
  `adjudicator.policy` ([ADR 0233](adr/0233-jev-policy-reviewer.md))
  is the adjudicator's default reviewer while the judge has a key: two Choices over the written
  policy's rules (which rule stops the change, which allows it), never the agent's reason, with
  the user the agent acts for (name and role) in its state; approve only where nothing stops it
  and a rule allows it; if Jev cannot answer, a person decides
  ([ADR 0235](adr/0235-adjudicator-acting-user-and-change-based-policy.md)). Its raw
  answer is on the verdict row. Settings → Platform → AI's Judge section ([ADR 0234](adr/0234-judge-settings-spend-and-key.md))
  holds the key (a Workers secret), a
  Test call, the placement switches, the reviewer, and spend per placement, counted in
  `core_judge_usage` by an upsert in the batch each placement already writes (`widget.shape` and
  `extension.check` store nothing, so their calls are in the Workers log only).

```
 placement ── ctx.judge.ask({ placement, state, questions }) ──► off? JudgeUnavailable("off")
                                                                    │ on: key TYPESAFE_API_KEY
                                                                    ▼
                    jevJudge (fetch) ─► api.typesafe.ai/v1/systemone (JEV_MODEL)
                                                                    │
 typed answers (validated) or JudgeUnavailable { reason } ◄────────┘  ─► code: thresholds, fail open or closed
```

### 9. Dashboards and views

A view spec rendered by our own shadcn/chart components. Widgets query with read-only SQL over the
`rec_*` views: the SQL is checked by a tokenizer validator (one SELECT/WITH,
`rec_*` views only, Postgres's functions on a list), takes bound params, and runs with row and time limits
([ADR 0020](adr/0020-query-sql-validator-and-csv-import.md); `validateReadOnlySql` in `@composable-os/core`,
used by `query.sql`). Computed widgets are extension code. Extensions never ship UI
([ADR 0010](adr/0010-dashboards-sql-views.md)).

How stage 4a built it:

- **View types** ([ADR 0056](adr/0056-view-spec-union-and-shared-views.md)): the view spec is a
  union (`table | board | calendar | gallery | dashboard`, `packages/core/src/views/spec.ts`).
  Saved views (`view.*`) store any object view and can be shared. List pages switch type with
  `vt`/`layout` search params; boards move cards through each object's update operation (stage
  rules apply), with `record.groups` for column counts and sums.
- **Dashboards** ([ADR 0057](adr/0057-dashboards-params-cache-and-click-through.md)):
  `core_dashboards` plus the code-defined Overview. A Home per user (`core_user_home`,
  `dashboard.home`, `dashboard.setHome`) is still in the host, and no screen uses it: `/` is Today
  (stage 79 step 8, ADR 1000). Widget SQL
  uses named params (`:date_from`, `:owner`, `:now`, …) rewritten to `?N` and run through
  `runReadOnlySql`; results are cached 60 s in the Workers Cache API by a hash of SQL, params,
  visibility scope and time zone; click-through templates resolve to list filters. Date presets
  and `:today` are the business's day, in the organisation's time zone (`localDay` in
  `time/local.ts`, [ADR 0871](adr/0871-day-windows-in-the-business-zone.md)). The statement runs
  in UTC: a widget that groups by month, week or day converts with `:zone` first.
- **Record tabs and panels, settings** ([ADR 0058](adr/0058-record-tabs-panels-and-extension-settings.md)):
  extensions declare `recordTabs`, `recordPanels` and typed `settings`; `view.recordViews` and
  `extensionSettings.*` serve them to the UI. Each record tab and record screen names a **tab key**
  (stage 79 step 9, ADR 1000, U26): `view.recordViews`'s `pageTabs` is the page's tabs, each one
  key holding core's own sections (`CORE_RECORD_SECTIONS` in `@composable-os/products`) and every
  installed pack's, the record screens the caller may open (`screens.mine`'s gate) among them,
  ordered and labelled by the client's product's menu (`currentProduct`). The admin's person,
  organisation and pack-record pages draw exactly those tabs (`useRecordTabs`,
  `apps/app/src/components/record/record-tabs.tsx`): the page gives core's sections by id, a
  pack's list or record screen is drawn there, a tab's URL value is its key, and a link from
  before named tabs (`?tab=timeline`, `?tab=x:<ext>.<name>`) opens the tab that holds it.
  A pack's object may lay its own page out (`recordPage`,
  [ADR 1880](adr/1880-a-pack-lays-out-its-own-record-page.md)): the order of its tabs, where the
  host's fields, timeline and changes go, the field beside its name and the screen its link back
  opens. A product's menu still orders and labels the tabs first.
- **Describe a widget** ([ADR 0059](adr/0059-describe-a-widget.md)): `widget.describe` asks the
  `build` role for a widget, validates
  and previews it; without AI it says so.

### 10. Hosted SaaS (stage 10)

Stage 10 built a control plane and a dispatch Worker (ADR 0210) to run a deployment for each
customer in a Workers for Platforms dispatch namespace. It was never deployed: ADR 1101 parked
it, and [stage 92](stages/92-products-in-their-own-repositories.md) step 8 deleted it, with the
deploy engine's dispatch namespace path and the deployment-to-control-plane channel (ADR 0250).
Clients are hosted on a fleet instead (stage 66, ADR 0611). What it decided that stays, used
without it:

- **Plans and entitlements** ([ADR 0211](adr/0211-plans-and-entitlements.md)): Free / Team /
  Business / Enterprise. One `core_entitlements` row; the deployment enforces users, records and
  platform AI (`PlanLimitError`). No row, no limits.
- **Support grants** ([ADR 0212](adr/0212-customer-approved-support-grants.md)): requested by
  staff, approved by the customer's admin in Settings → People and access → Support access, time-limited, a dedicated
  support user, audited on both sides; entry by an Ed25519-signed token (`/support/enter`).
- **AI the fleet pays for** ([ADR 0213](adr/0213-ai-usage-billing.md) and its amendment): the
  shared platform gateway it described is gone (stage 71); Bedrock is what the fleet pays for,
  counted per client in `core_ai_usage` and gated by `platformAi`.

## Repository layout

```
apps/
  app/                 TanStack Start + shadcn UI, server functions, /mcp; the Node host's entries
                       (node/, src/node/: roles web, worker, all)                → the host image (stage 70)
  runner/              extension runtime, automations and their workflows, called in process by the host
  marketing/           the Composable OS site, composableos.dev                  → Worker "cos-site"
  docs/                the technical docs, docs.composableos.dev, generated from the code (ADR 0930) → Worker "cos-docs"
  screens/             every block drawn with dummy data, for the docs site's pictures (ADR 0930) → not deployed
packages/
  core/                operations registry, risk classes, policy types, model role registry (ai/), the judge (judge/), schema reconciler
  db/                  the Postgres handle, baseline and migrations (incl. core_base_* views), typed core schema
  auth/                IdentityProvider interface; the better-auth adapter
  sdk/                 the extension contract (defineExtension, defineTool), formula language, test harness
  product/             HostDefinition and defineHost (a host's names), and defineClientProduct for a
                       client repository (the npm name @composable-os/product is kept, stage 81)
  extension-check/     the source checks of an extension (imports, type check), shared by cos-runner
                       and `cos ext check`; and the Node side of `cos ext check` / `cos ext test`
  ui/                  shared shadcn/ui components and the view-spec renderer
  config/              shared tsconfig, biome and vitest presets
  pdf/                 the PDF writer, no dependencies: a safe core (standard fonts, every text a hex
                       string, JPEG pictures), a table layout, the agreement, invoice, receipt and
                       job report renderers (ADRs 0645, 0737, 1670)
  agent-core/, agent-a2ui/, agent-voice/
                       the assistant's general machinery, MIT, no CRM imports (ADR 0350; agent-core is
                       real since stage 17 W1, the others are placeholders for later waves)
  release/             release bundles, manifest types, verification, the Cloudflare API deploy
                       engine, preflight and the update procedure (Node and Workers); the AWS
                       deployment contract's reader and its JSON Schema (stage 70)
  create-composable-os/ `cos` (published as @composable-os/cli): the client-repo commands (create, init,
                       deploy, upgrade, add, diff) and the installer: cos install, upgrade / rollback / status,
                       and cos ext check / test in a checkout; cos review (stage 105), the review
                       comments as an MCP client acting as an agent, and its Claude Code hooks
  gatekeeper-configurator-ui/ the configurator authoring API (vendored from cloudflare-os, see
                       UPSTREAMS.md)
  gatekeeper-<name>/   gatekeepers' provider code, each a module of the connections process
                       (docs/integrations.md): email (vendored types and configurator), email-send,
                       webhook, payments, text, google and microsoft calendars
  booking-system/      the booking-system contract, its file source and conformance suite
hosts/                 what is deployed (stage 81, ADR 1002): @composable-os/hosts, active.ts (COS_HOST)
  fixture/             the platform's own host (stage 92 Part D): active.ts's default, the build's
                       (BUILD_HOST), local dev's and the e2e suite's; never deployed
  crm/                 the CRM's host: host.ts (its names, defaultProduct crm); the CLI's install
                       default (DEFAULT_HOST) until stage 92 step 3
  composable/          the host of many clients a fleet is installed as (host.ts)
products/              what a kind of business runs (stage 81, ADR 1002): @composable-os/products
  catalogue.ts         the build's catalogue (stage 92): its products and demos; COS_PRODUCTS swaps it
  fixture/             the fixture product the platform's tests run (stage 92 Part D): product.ts,
                       setup.ts, demo/ and scenarios/; not sold, never deployed
  crm/                 the CRM product: product.ts (packs, menu, words) and scenarios/
  gym/                 the gym product: product.ts, setup.ts, demo/ (its dataset) and scenarios/
  src/                 Product, checkProduct, setup, kit.ts (products.json, catalog.json); built.ts the
                       catalogue as the host reads it; testing/ the scenario harness (stage 91 Part H)
  test/workerd/        each product's product test, run on cos-runner's test host
  test/catalogue.ts    the platform's catalogue and fixture-b, the fixture's variant, for suites that
                       need a second product (TEST_CATALOGUE in @composable-os/config/vitest)
  released.json        every pack, setup key and part each product has released (checkHistory)
skills/                agent skills for building on the platform (stage 21, ADR 0405) and in client repos (stage 24)
templates/client/      the client repo `cos create` writes (stage 24): apps/web, apps/mobile, product.ts
blocks/                the platform's blocks (stage 24, MIT): ui-* (web base layer), native-base, sign-in
packs/                 shipped extensions with their client parts (stage 24): <id>/index.ts and its
                       files (the extension), client/ (headless hooks), blocks/ (screens), and
                       docs/overview.md (its overview on the docs site, ADR 0930)
  deals/               (stage 4) Deals: pipelines, stages, deals, participants (ADR 0026, 0100)
  leads/               (stage 15) Leads: inbox, conversion to deals (ADR 0246)
  lifecycle/           (stage 15) opt-in lifecycle stage on people (ADR 0246)
docs/
  architecture.md      this file
  roadmap.md           stage order and status
  adr/                 one record per significant decision
  prds/                what people need from each feature, agreed before its screens (ADR 2910)
  stages/              per-stage agreed spec + acceptance criteria
  domains/             a brief per kind of business (trades, insurance, law): who uses it, its words,
                       objects and roles, journeys, and each need met by a pack, the platform, the
                       product or nothing yet
  spikes/              time-boxed experiments and their findings
  deploying.md         install, secrets, upgrades, a host of many clients
  deploying-to-aws.md  the deployment contract: what a fleet's AWS infrastructure gives `cos`
  guides/              cross-cutting guides, published on the docs site (ADR 0930)
  ui-rules.md          the rules every staff, customer and public screen follows
scripts/
  deploy.mjs           `pnpm run deploy`: refuses (the app and runner run on Node, stage 68; AWS in stage 70)
  dev-setup.mjs        local .dev.vars + this checkout's schema in the local Postgres (runs before `pnpm dev`)
  postgres.mjs         the local Postgres container for development and tests
  vendor-gatekeepers.mjs  re-copy the vendored cloudflare-os packages from an upstream checkout
  gatekeeper-worker-types.mjs  `wrangler types` for the gatekeeper Workers (`pnpm types`)
  release/             release build, manifest generator (golden test), changelog
  setup-ci-cloudflare.sh  wizard: the CI test account and its GitHub secrets
AGENTS.md              conventions every build session follows (CLAUDE.md points here)
CONTEXT.md             glossary
UPSTREAMS.md           vendored upstream code and the commit each copy tracks
```

## Prior art

- [`cloudflare/cloudflare-os`](https://github.com/cloudflare/cloudflare-os): gatekeepers and
  `gatekeeper-kit` (vendored until stage 73), approval queue with simulation, release bundles and
  deploy page.
- [`cloudflare/computer`](https://github.com/cloudflare/computer): the Workspace filesystem and
  git. Its `worker-javascript` backend ran extension code until ADR 0043.

## The platform: what stages 21 to 28 add

This section was written as the design for stages 21 to 28 ([`docs/roadmap.md`](roadmap.md)).
Stages 21 to 26 are built and most of 27 and 28 (`pnpm stage:status` says what is left); each part
names its stage and ADR. Each company's product
runs in its own Cloudflare account as one deployment. The host holds the data and the rules; packs
add kinds of record and behaviour; the company's customer-facing screens are its own code, written
by an agent with a person. Everything above stands, and the core objects become every product's
**base records** (ADR 0400).

```
            client repo (the company's own code)                 platform (releases)
 ┌──────────────────────────────────────────────────┐   ┌──────────────────────────────────────┐
 │ apps/web     TanStack Start   public + customer  │   │ packages  core, db, auth, sdk,        │
 │ apps/mobile  Expo             customer + staff   │   │           client, gatekeepers         │
 │ extensions/  the org's own objects and rules     │   │ packs     deals, leads, ticketing,    │
 │ blocks       copied in, then owned               │   │           content                     │
 │ product      packs on, platform version, names   │   │ blocks    registry (web + native)     │
 └───────────────┬──────────────────────────────────┘   │ skills    for agents building on it   │
                 │ typed client                          └───────────────────┬──────────────────┘
                 │ (service binding from apps/web, HTTPS from phones and TVs)│ verified release
                 ▼                                                           ▼
            the host: one Cloudflare account = one org = one deployment (Shape at a glance above),
            with an HTTP surface for client apps beside the UI, /mcp and the host modules
```

### Products

Stage 20 and stage 24; [ADR 0400](adr/0400-a-general-host-and-products.md).

A **product definition** names what one composition is: the packs that are on, the org's own
extensions, Worker and resource names, branding strings, and which core features show. The release
build and the deploy engine take a product, so the same platform release yields the CRM
for one install and Ghetto Movement for another. A deployment's Workers and resources are named for
its product (`crm-app`, `ghetto-app`). Nothing in the data model knows about products.

Stage 20 built the first of these, `hosts/crm/host.ts` (names, the shipped extensions it
includes, the update repository and the product's name in the UI); stage 24 moves a product's
definition into its client repo.

### Audiences and customers

Stage 22; [ADR 0402](adr/0402-staff-and-customers.md).

Every operation declares its audiences: `staff` (the default), `customer`, `public`,
`practitioner` (stage 43, [ADR 0581](adr/0581-the-practitioner-principal-accounts-and-sign-in.md)),
or `device` alone (stage 51, [ADR 0781](adr/0781-a-device-as-a-caller-the-device-audience-and-device-roles.md)).

- **Staff** are today's users, with roles.
- A **customer** is a Person with a sign-in. An object says which relation field is its customer;
  the visibility seam limits a customer to their own records. Customers never reach the admin, MCP,
  Code Mode, `query.sql`, dashboards or exports.
- **Public** callers have no account. Public operations are few, low risk and rate limited per
  client address ([ADR 0940](adr/0940-a-rate-limit-per-client-address-for-public-operations.md)).
- A **device** is the business's own enrolled tablet holding a device role, signed in as nobody.
  It calls only on the desk origin, and only its role's tools and `device.heartbeat`.
- A **practitioner** is an outside person the business invited (a physiotherapist, a dietitian),
  signed in to their own practitioner account. Until stage 43's care link and practitioner scope
  they reach nothing about anyone: the seam's scope for them is `none` on every object, and the
  one operation open to them is `practitioner.me`.

As built (stage 22; ADRs [0410](adr/0410-the-seams-first-door-as-built.md),
[0411](adr/0411-audiences-on-operations-as-built.md),
[0412](adr/0412-customer-scope-and-principals-as-built.md),
[0413](adr/0413-outside-handlers-have-no-raw-database.md),
[0414](adr/0414-pack-tools-run-as-the-customer.md)):

- **The visibility seam** (`packages/core/src/visibility/`). `visibleSource(ctx, object)` is the
  source every read of a record takes. Staff get the plain view. A customer gets a source holding
  only their rows and only the columns the object lists, and the public get none.
- **The note scope** (stage 56, ADR [0830](adr/0830-note-levels-kept-out-of-every-bulk-path.md);
  `visibility/notes.ts`). A note has a level: `staff`, `carers` or `sensitive`. Levels 2 and 3
  are not in `core_base_activities`, `rec_activity`, `rec_activity_link` or search (migration
  1230), so `query.sql`, dashboards, exports, embeddings and summaries never see them. Staff read
  them only through `visibleTable(ctx, "activity")`, which keeps the ones the caller may read:
  a person (never an AI actor) who wrote it, looks after its one Person (`core_person_carer`,
  ADR [0831](adr/0831-looks-after-a-person.md)), is an admin or holds `notes:clients` /
  `notes:sensitive` (ADR [0832](adr/0832-the-notes-permissions.md)). A read that returns a
  `carers` note's text writes an audit row naming its id (`ctx.auditRead`); a sensitive note is
  listed locked and read with `note.open`, every opening audited. Its changes are audited by
  field name and are no automation event.
  A note has a **kind** (`core_note_kind`, migration 1232, ADR
  [0833](adr/0833-note-kinds-and-templates.md)): it starts at its kind's level and is never below
  its kind's lowest (the operations, and triggers for every writer); a kind's template's sections
  make its body. Kinds are kept by `notes:manage` (an AI drafts wording only, waiting for a
  person), and composed by the `web-note-composer` and `native-note-composer` blocks over
  `@composable-os/client`'s notes entry.
- **The audience check** is the pipeline's first step. A caller outside an operation's audiences
  gets the answer an unknown operation gets. `packages/core/open-operations.json` lists what is
  open, and a test keeps it equal to the registry.
- **A call for a customer or the public** carries a principal and no staff user. It takes a
  short path of its own in the pipeline: no role, no approval queue, a write check at the seam
  before the batch commits, and an audit row with actor `customer` or `public`.
- **A call by an enrolled device** (ADR 0781) takes the same path, from the desk origin's handler
  only, which says `{ kind: "device" }` and passes the request. The pipeline's device check
  (`devices/caller.ts`) resolves the device from its credential (rotation, grace, clones and
  lapsing, ADR 0780), requires the `role` use and a device role an installed, active, shipped pack
  declares now (`loadDeviceRole`), and refuses, audited, any operation the role does not reach
  (`deviceRoleReaches`), before the input is looked at. Audited with actor `device` and the
  device's id; the seam gives it nothing, and its tools' own calls run as the extension.
- **A paired screen** (stage 83 step 4, ADR 1032; ADR 0781's note of 2026-12-09) is a device of
  use `screen` and holds no role. The same check lets it reach `device.heartbeat`,
  `screen.current`, `screen.select` and `screen.picture` (a live picture of the media library,
  whose `data:` copy the TV's page puts in a slide after its check: a slide's sandboxed frame
  loads nothing from the host itself; issue #851, ADR 1032's note of 2026-12-11), and a pack tool open to `device` only when that tool is
  the read of the **screen view** it shows (`core_device.showing_view`, migration 1630) and the
  call's input equals the arguments it shows (`showing_args`, compared as canonical JSON): the one
  place the device check looks at the input. Staff set what it shows (`screen.show`,
  `screens:control`); the screen may set a `selfSelect` view itself (`screen.select`), one whose
  read names no person (the contract check, `screenViewIssues`). A change announces the topic
  `screen.device=<id>`, which `screen.current` grants. Its settings (home view, quiet hours, the
  slides' interval) are `core_screen_settings` (migration 1631, `screen.configure`), given back by
  `screen.current`. The page that draws it is the one pack's `screenPage` (Signage's `signage-tv`,
  stage 83 step 5), which the app's `/screen` mounts with every declared view's block, found at
  build time (`virtual:cos-screen-views`).
- **Its handler has no raw database.** It reads and writes records through `ctx.records`. A core
  operation marked `hostInternal` keeps the database for account and session bookkeeping.
- **A call by a practitioner** (ADR 0581) takes the customer's path: no role, never queued, the
  risk floor, no raw database unless `hostInternal`, rate limited per account, audited with actor
  `practitioner` and the account's id. Any record change by one is refused at the seam.
- **Practitioner accounts** (`core_practitioner`, migration 0730) are made only by
  `practitioner.invite` (staff with `practitioners:manage`, a person at the web admin; never an
  AI, MCP, an automation, an extension or a device session) and ended by `practitioner.end`, which
  deletes their sessions in the same batch. A third Better Auth configuration signs them in by an
  emailed code at `/api/practitioner-auth/*` (on the host and over the client-app binding), with
  its own tables, cookie (`cos-practitioner.*`) and key (derived from `CUSTOMER_AUTH_SECRET`).
  One address may hold a staff, a customer and a practitioner account; a request carrying two
  kinds of session is refused, and a practitioner's session is never exchanged for app tokens.
- **Customer accounts** are `core_customer` and its sessions, apart from `core_user`. A second
  Better Auth configuration in `packages/auth` signs customers in by a one-time emailed code,
  with its own cookie and secret, and resolves a request to a customer or the public, never to
  staff. Who may sign up is a human admin's setting: invite only, also buyers (ADR 0458), or
  anyone; and, on top, anyone starting a subscription while a plan is on sale (ADR 0459).
- **Open operations:** `me.get`, `me.update`, `me.family`, `me.signOut`, `me.sessions.*`,
  `me.email.change`, `me.email.confirm`, `me.deleteAccount`, `me.attention` (stage 48, ADR 0711),
  `me.portal` (stage 48, ADR 0710), `my.list`, `my.get`, and for tools only `my.create`,
  `my.update`, and `my.delete` (the Trash, only for an object whose `customer.delete` says so: a
  logged set). A customer's family is `me.family.*`, and `signing.view` and `signing.sign` are the
  public page a parent signs on (stage 163).
- **A recent sign-in** (stage 48, [ADR 0712](adr/0712-changing-the-sign-in-address-and-a-recent-sign-in.md)):
  asking for or confirming an address change and deleting the account (its preview
  too) need a sign-in within 15 minutes, read
  from the calling session's own row (`customers/recent-sign-in.ts`); otherwise `sign_in_again`.
  A device session exchanged from a browser session starts at that sign-in.
- **Changing the sign-in address** (ADR 0712, `customers/email-change.ts`,
  `core_customer_email_change`, migration 0990): `me.email.change` emails a code to the new
  address as the host's sign-in mail, answering the same for any address and reserving its row
  under the limits before sending; `me.email.confirm` with the code (a closed change never
  changes again, so racing calls apply once), refused while another Person, account or the erased list holds the address,
  moves the account's address and the Person's primary email in one batch, ends the other
  sessions, and after the commit tells the old address and gives the payment provider the new one
  (`payments.customer.email`, the host's own call). Staff (`customer.changeEmail`,
  `.cancelEmailChange`, human admins) start or cancel one and never finish it.
- **A pack's tool called by a customer runs as that customer.** Its operation calls take the same
  outside path with the same principal. It may set an object's writable fields and the fields
  the tool lists in its manifest. A runtime extension can open nothing.
- **Deleting an account** first says what it will do (`me.deleteAccount` without `confirm`,
  ADR 0713): subscriptions the member pays end at their period's end (or with a cooling off
  under way), nothing refunded, and one the host cannot end so is listed for staff; unpaid
  orders are cancelled; open records of objects that declare a customer, part-paid orders and a
  child left without a guardian stay for staff. Confirmed with the preview's `expect`, it asks the
  provider first, then in one batch cancels the orders, disables the account, ends its sessions
  and creates an erase request with a due date for staff, who erase the person or decline with a
  reason; admins are told what was left (`customers/account-delete.ts`).
  (`core_erase_request`, migration 0402; due after `customer.settings` `eraseDueDays`, default
  30; `eraseRequest.list` / `eraseRequest.decline`, shown under Settings → Platform → Storage; the daily
  maintenance cron reminds admins once a day about an overdue one.)
- **Erase and merge:** `person.erase` deletes the person's customer account, its sessions,
  sign-in codes and address changes, invites for their addresses and their erase requests, and
  lists the account's address as erased. A former address (from the audit or an address change)
  is the person's only while no other identified Person holds it now (#302, ADR 0712). `person.merge` moves the account to the survivor, is refused while both
  people have an active one, and links a `needs_merge` account the merge resolves.
- **Limits:** a customer's calls per account and operation, and code requests per address asked
  for (`customers/limits.ts`, counted in the `web` process since stage 68); address changes per account and per mailbox,
  reserved by one conditional insert of their row. Every call to an operation open to the public,
  a customer's included (`public-limits.ts`, ADR 0940): per client address for floods only (600
  reads, 120 writes, 1,200 pictures a minute, keyed by an HMAC the adapter makes, an IPv6 address
  by its /64), and per caller on what is costly or guessable (`perCaller`: 10 a minute per account,
  a guest's order or personal link; at the door and inside a pack's tool); wrong promo codes per
  caller in `core_wrong_guess` (`guesses.ts`: reserved before the lookup, a 15-minute lock past 20,
  a host-wide ceiling). When a binding is missing or failing, calls go through and the admins are
  told. No address is stored: only keyed hashes.

The HTTP routes that mount customer sign-in and carry these calls are stage 23's.

### The HTTP surface and the typed client

Stage 23; [ADR 0403](adr/0403-http-surface-and-typed-client.md).

A fourth surface beside server functions, MCP tools and the host module. Client apps call
operations over HTTP through one generated package of types and TanStack Query option factories,
the same package in TanStack Start and in React Native. Calls go through `invoke()` like any other.
Writes carry idempotency keys.

As built (stage 23; ADRs [0415](adr/0415-the-http-surface-as-built.md),
[0416](adr/0416-idempotency-keys-as-built.md), [0417](adr/0417-the-api-contract-and-versions.md),
[0418](adr/0418-the-typed-client-as-built.md),
[0419](adr/0419-native-sessions-and-customer-sign-in.md)):

- **The surface** is `packages/core/src/http/`: `POST /api/v1/op/<name>` and
  `GET /api/v1/manifest`, over an invoker, framework-free. cos-app serves it from
  `src/server/http/api.ts`, before TanStack Start, and decides only who the caller is: a staff
  session is staff (the context the UI's server functions build, origin `client`), a customer
  session is that customer, anything else is the public, and both sessions at once are refused.
- **One answer for closed and missing:** the operation is looked up for the caller before the body
  is read, so a customer's session on a staff operation gets exactly what no session gets.
- **One envelope:** `{ "data": … }`, or `{ "error": { code, message, details } }` with a status
  from the code. The manifest lists only what the caller may call.
- **Idempotency keys:** every write needs one. The key row commits in the write's own batch
  (the pipeline's `inBatch` hook), a claim makes a second call with the same key wait for the
  first, and the daily cron purges keys after 24 hours.
  Erasing a person deletes the stored replies that name them. A key costs a write one round trip.
- Cross-origin calls only from `API_ALLOWED_ORIGINS`, and only for customers and the public: a
  staff cookie (Better Auth's, Access's, hosted support's) is used only from the host's own pages,
  on every route that reads one (`staffCookieAllowed`, `apps/app/src/server/staff-origin.ts`,
  ADR 0660); customers are limited per account and
  operation by `CUSTOMER_RATE_LIMIT`. Every call to a public operation is limited by the pipeline
  (ADR 0940), per client address for floods and per caller where it counts: the connection's
  `cf-connecting-ip` here, and over the client-app binding a forwarded `cf-connecting-ip`, else the
  visitor its Worker names (`cos-visitor-address`), else one shared bucket for the client app.
- **The contract** (`packages/core/src/http/contract.ts`) is the manifest per audience, committed
  as `packages/core/api/v1/<audience>.json`; a test fails while it and the registry differ. A
  version below the oldest served answers `upgrade_required`.
- **The typed client:** `@composable-os/client` is the runtime (no DOM, Node or Workers types).
  `cos client generate` (`packages/client-gen`) writes a product's `customer.ts` and `staff.ts`
  from its registry: core operations, its packs' tools and the org's own extensions. A pack may
  ship a headless entry over it (Deals: `packs/deals/client/index.ts`).
- **Native apps** sign in for tokens with no cookie (ADR 0455): `/api/v1/auth/customer/code` and
  `/customer/sign-in`, `/api/v1/auth/staff/code` and `/staff/sign-in`, and for staff whose sign-in
  is browser-based, `/native/staff-sign-in` in the system browser then `/api/v1/auth/staff/exchange`.
  They rotate tokens at `/api/v1/auth/refresh` and end their own session at `/api/v1/auth/sign-out`
  (`core_device_session`). `/api/v1/auth/token` still exchanges a cookie session. Customer sign-in, `/api/customer-auth/*`, is
  served by cos-app; codes go out through the email connection `customer.settings` names, sent by
  the host as the system user.

#### Live updates (stage 83 step 1; on Postgres, stage 74)

[ADR 1030](adr/1030-live-updates-screens-and-the-live-session.md) decides them;
[ADR 1031](adr/1031-live-updates-as-built.md) records how they were first built,
[ADR 1310](adr/1310-one-target-aws.md) (decisions 16, 37 and 38) moves them onto Postgres, and
[ADR 1312](adr/1312-live-updates-on-postgres-as-built.md) records how that was built. The
socket says "changed" and nothing else; every screen reads again through the same operation.

**Making a read live** (a shipped pack; the write-extension skill, Live screens): declare the live
field on the object the screen lists (`live: ["<field>"]`, an id-valued relation or user field),
mark the read tool `live: true`, and call `ctx.live.watch(object, field, value)` for each value its
answer covers. Nothing else: the read answers with a ticket, the screen's query layer hands it to
the tab's socket, and every write, in any process, announces its own topics in its own
transaction.

- **Topics.** An object declares its live fields (`live: ["person"]`, a relation to one record or
  a user field; `cos ext check` and install refuse a runtime extension's). A topic is
  `<object>.<field>=<value>` (`packages/core/src/live/topics.ts`): an id, never a field's content.
  Bookings declares its booking's `class` and its appointment's `staffMember`; Rostering its duty
  shift's `duty`.
- **Reads grant them.** An operation or a pack's read tool declaring `live: true` names what it
  read with `ctx.live.watch(object, field, value)`, refused unless the object declares the field.
  A tool's watches come back from its run with its answer and are checked by the tool's
  operation. The HTTP surface and the desk origin's device calls answer a live read with
  `live: { ticket, expiresAt }` beside `data` (additive, ADR 0417; the contract marks the
  operation `live: true`): the client, the caller and their session where known, the topics and
  an expiry 10 minutes away, HMAC-signed with a key derived by HKDF from the client's staff auth
  secret (`live/ticket.ts`), so it is useless for another client's sockets. Bookings' `day`,
  `classList`, `roster` and `staffMemberDay` and Rostering's `week` are live reads, so the Front
  desk, the Class list and the roster are live screens.
- **Announcing, in the write's transaction.** The pipeline works out a write's topics from its
  record changes, before and after values both, plus those it relays (`ctx.live.relay`: a screen's
  showing, `screen.device=<id>`), and puts one `NOTIFY cos_live, '<scope> <topic>'` per distinct
  topic in the write's own batch (`live/notice.ts`, through the client's `EventSink.announce`,
  `jobsEventSink`). The scope is the client's (`jobScopeOf`). Postgres delivers it only if the
  batch commits, so a refused write, a read, a simulated call, a test-mode call and a rolled-back
  batch send nothing; restricted changes give no topic. Every process commits through the same
  pipeline, so a write in the web, the worker (an automation's step) or a sandboxed tool's calls
  announces itself; nothing relays it. The NOTIFY adds well under a millisecond to a write on a
  local Postgres (`packages/core/test/live-notices.test.ts` measures it).
- **The sockets.** The web process holds them (`apps/app/src/server/live/sockets.ts`, bound as
  `LIVE_SOCKETS`, kept apart per client by `keepLiveSocketsApart`): `GET /api/v1/live` (any origin
  the surface allows) and the desk origin's `GET /live`. An upgrade request goes through the
  host's ordinary entries with its socket on offer (`src/node/upgrade.ts`, `ws`), so the client,
  the path and the origin are decided as for any request. A socket's first message is a ticket
  (closed after 5 seconds without one); it answers `ping`, numbers each socket's topics in memory
  in the order its tickets name them, and on a notice sends `{"changed":[n,…]}` to the sockets of
  that scope holding the topic, coalesced over 250 ms. Before each message it reads whether the
  caller still stands (`liveCallerStands`: the device not revoked, the account active, a native or
  customer session not signed out), once per caller, and that the topic's ticket has not lapsed,
  and closes the socket if not. Notices are heard on the process's one listening connection
  (`@composable-os/db/notices`), shared with the worker's jobs; when it is cut, every socket is
  closed and its app reads again. A restart closes every socket the same way.
- **The client.** `@composable-os/client`'s `createLive` keeps one socket per host, sends each
  watched query's ticket, numbers topics as the sockets do, reads again what changed, reconnects
  with jittered backoff (1, 2, 4 … 30 seconds) and reads everything again, and polls a screen
  marked live every 15 seconds while the socket has been down 30. `createClient(specs, { live })`
  hands a live read's ticket to it; `createUseLiveQuery` is the React Query helper for the web and
  React Native. The staff admin's pack screens (`lib/staff-client.ts`, `lib/live.ts`) hand a
  live read's ticket to the tab's hub and watch the query once it has one: at most one refetch a
  second per query after a short random delay, none in a hidden tab until it is shown, and a read
  every 30 seconds while the socket is down, with nothing shown about it.

### Behaviours

Stages 25 to 28; [ADR 0404](adr/0404-behaviours-are-the-vocabulary.md).

The rules products share, declared in a manifest and enforced by the host in the write's own batch.
`stages`, `states`, `capacity`, `sellable` and `publishable` exist (the last with its public
half, and the media library beside it, since stage 28). `allowance` exists since stage 32b;
`recurring`, capacity claimants and declared uniqueness since stage 31 (below); `staffed` since
stage 45, `occupies` since stage 49, `stock` since stage 37 and `discount` since stage 34
(below). Behaviours stack:
an event is publishable, sellable and has a capacity.

`stages` and `states` are two declarations on one **transition engine**
([ADR 0425](adr/0425-one-transition-engine-for-stages-and-states.md),
`packages/core/src/records/transitions.ts`). For a write to a record with a lifecycle the engine
decides whether the move is allowed, which fields it requires and who may make it, and puts the
history row in the write's batch. `stages` is data: pipelines and stages are records an admin
edits, with every rule of ADR 0100. `states` is declared in code: a select field, an initial
state, and moves that each say who may make them (`staff`, `customer`, `host`), the fields they
require and whether they are final. A `host` move is made only by platform code calling the
engine from its own handler (`updateRecordAsHost`); every caller of an operation is staff, so no
person, MCP client, extension or import can make one. A stage move is for staff and the host;
a customer never makes one. Both forms write `core_transition_history`
(migration 0420), read as `rec_stage_history` and `rec_state_history`. An object has one
lifecycle. A move is made from a current read or not at all
([ADR 0437](adr/0437-a-move-is-made-from-a-current-read.md)): the history close is conditioned on
the record still holding the position the write was judged from, so of two writes racing to move
one record, one commits and the other fails as a conflict. `record.update { from }` makes the
move the point of the write (checking a ticket in).

A signed-in customer moves a record as `customer`, whether their own handler writes or the host
writes for them at the seam, and the public move nothing
([ADR 0426](adr/0426-who-moves-a-record-and-what-follows-a-move.md)). Platform code can register
a hook on an object's moves (`onRecordMove`): it runs in the batch of the write that makes the
move, which is how `capacity` and `sellable` act when an order is paid. Extensions cannot.

**Journey signals** (stage 53, [ADR 0802](adr/0802-journey-signals-declared-by-shipped-packs-recorded-in-the-write.md),
`packages/core/src/journeys/signals.ts`, migration 1175). A shipped pack declares in its manifest
the moments about a Person a journey can start or stop on (`journeySignals`): a record of one of its
objects created, or entering one of its states (optionally only from some), and the relation field
naming its Person, by default the object's customer field; the check refuses one no declared move
or create can make. Memberships declares `started`, `joined`, `ended`, `trialEnded` and
`passStarted`; Bookings `booked` and `attended`; Ticketing `ticketBought` and
`checkedIn`. The reconciler puts each object's signals on its registry definition; the pipeline,
beside the value marks, reads every write's recorded changes and queues in that write's batch one
upsert into `core_person_signal` (one row per Person and signal: the last time, the record that
made it, the write's standing as its marks say it, and whether the operation was a bulk one, a
`bulk-write` operation at any size included), so
every actor and every path records it (the host's own moves through the transition engine
included) and an approval's dry run records nothing. One statement a batch, its rows in one JSON
parameter. The rows are in no `rec_*` view; erase and the Trash's purge delete a Person's, and
merge keeps the later of each; a signal no longer declared, or a dropped object, loses its rows. A
runtime extension may not declare them.
A signal also starts automations (ADR 1370 as amended 2026-12-22): a trigger of type `signal`,
optionally only some signals, runs once for each signal a write recorded, with the Person as its
record and the signal's id and record on the event; it is filed under `person`, which the
automation must read. `journey.signals` lists what the installed packs declare. A
signal may count only some choices of a field (`only`) or leave a record out while a field is true
(`unless`), and the host says one of its own, `chat.started`, when somebody who hasn't joined first
writes (`packages/core/src/journeys/host-signals.ts`, ADR 2472). Forms declares `enquired`. Pipelines moves
a card this way and names no other pack: Bookings adds `appointmentBooked` for it. A quote and an
invoice declare theirs in the host's field registry (`packages/core/src/fields/invoice.ts`:
`quote.sent`, `quote.accepted`, `quote.declined`, `quote.withdrawn`,
`quote.expired`, `invoice.paid`), and the event names the record a
revised one takes the place of.

**Measures** (stage 82 step 1, [ADR 1020](adr/1020-rules-automations-a-business-edits-and-pipelines.md),
`packages/sdk/src/measures.ts`, `packages/core/src/journeys/measures.ts`, migration 1610). A
shipped pack offers the figures about a Person a business's rules are built from (`measures`),
each one of six shapes the host owns the query for, never SQL: `daysSince` (signals, with a
baseline signal for never), `countIn` and `usualRate` (a counted signal of its own), `state` (the
Person's latest record of an object, or with `yes` whether any record is in those states, `within`
a date's next N days), `figure` (one of the host's numbers: `failedInRow`, `trialDaysLeft`,
`daysInState`, `usesLeft`) and `answer`. The check refuses a measure naming a signal, object, state
or comparison the pack does not have, and a runtime extension's. What they read is kept in the
write's batch: a signal declared `counted` also upserts the Person's tally for the business's day
it is about (its declared `day`, a date of the record or one relation on: Bookings' `attended` is
its class's start, so a late tick or an import counts on the class's day; else the invocation's
clock, which a carried clock sets)
(`core_person_tally`, beside the signal row, one statement however many records, its bulk share
marked), and its `leaves` states take one off that same day (with no declared day, the latest
day with a count); a failed payment's event
adds one to `core_subscription.failed_in_row` and a paid invoice sets it to 0, only while the
event is unapplied; a choice question a form marks a `fact` writes the submitter's latest answer
(`core_person_answer`) in the submission's batch, only filling a missing one from an unconfirmed
address. Merge adds tallies and keeps the later answer; erase and the Trash's purge delete both; a
signal no longer counted, or a dropped object, loses its tallies. Bookings, Memberships, Forms and
Ticketing declare measures; `cos ext check` lists them. Rules (step 2) read them.

**Windows, staff-only rules and requested moves**
([ADR 0503](adr/0503-time-windows-and-staff-only-on-the-transition-engine.md),
`packages/core/src/records/windows.ts`). A move may declare a `window` and a `staffOnly` flag, and
`states.create` the same for every create: a customer makes the move only from one moment until
another, each worked out from a datetime of the record or of the record a relation points to
(`klass.startsAt`), less whole local days in a zone and then minutes, by the host's clock in the
write; while the flag (a boolean, named the same way) is true, only staff and the host may.
Staff and the host are not bound. `states.requests` names moves a caller asks for by name
(`cancel`), resolved by the host to the first listed state it may enter now (`cancelled` in
time, `late_cancelled` after); `resolveStateRequest` is the dry run a tool shows first, through
the tool-only operation `state.resolve`. Since step 3 ([ADR 0505](adr/0505-window-numbers-through-two-relations-and-settings.md))
a path may pass through two relations, every field on the way the declaring extension's (a field
it adds to another pack's object counts, as Leads' fields on `deals.deal`), a number may
be `{ field, setting }` (the field, else the extension's setting), read in the write; and
`staffOnly` may list several booleans, a boolean formula among them.
Since stage 153 ([ADR 2130](adr/2130-a-window-reads-a-clock-time-and-the-plan-someone-holds.md)) an
end may name a time of day (`atMinute`), and a number what the person holds (`held`: a plan's own
days, `allowance.holds.windows`, read by `allowance/held.ts`), the longest window winning.
An object's `limits` ([ADR 2131](adr/2131-limits-on-how-much-one-person-books.md),
`records/limits.ts`) refuse a customer's record past the most at once, the most in a day, two at the
same time or two in a row, counted in the write's own batch (`core_limit_guard`); staff are not
bound. `capacity.entry` answers both for a screen, `capacity.clashes` who a moved class puts in two.
An object's `repeats` ([ADR 2260](adr/2260-a-class-every-week-is-a-record-the-host-books-from.md),
`repeats/`, `operations/repeats.ts`) is a place taken at one weekday and local time every week: the
minute cron (`runRepeatsDue`) makes each week's claimant as booking opens for its person, in the
order the repeats were set, judged as their own write. A move may name a boolean setting that turns
it off for customers (`customerIf`, [ADR 2262](adr/2262-a-customer-changes-a-booking-to-another-time.md)).
`states.create.in` lists states a record may be created in, with who may (a booking created
`waiting` by a member, `pending` only by the host), not judged as moves from `initial`.

**Capacity claimants** ([ADR 0501](adr/0501-a-record-s-states-claim-its-place.md),
`packages/core/src/capacity/claimants.ts`). An object declares `claims: { on, held, confirmed }`:
its records' states hold, take and give back one place on the record `on` points to, which
declares a capacity. The transition engine queues the claim, confirm or release in each move's
batch (`for: { type: <object>, id }`), refused by the database past the places as an order's
line is (migration 0440). A claimant holding a place keeps its `on` and stays out of Trash.
Orders claim through their own move hook, unchanged.

**Waitlists** ([ADR 0520](adr/0520-a-waitlist-on-a-claimant.md),
`packages/core/src/capacity/waitlist.ts`, `operations/waitlist.ts`). A claimant may declare
`claims.waitlist: { state, promote, until, promotedAt?, passedOverAt?, passedOverReason? }`. A
record in `state` holds nothing; it is made only while the claimed record is full (a
`core_write_guard` of kind `full` in its batch, migration 0610) and before `until` (a moment named
as a window's end). A place given back before `until` while anyone waits is handed to the
waitlist by two conditional statements in the same batch (the counter's `held` and a claim
`for_type 'waitlist'`), so a direct claim finds the record full. `runWaitlistDue`, the runner's
minute step, promotes the first waiter (by creation) as the host, one batch each
(`waitlist.promote`: from `state` or not at all, a waitlist hold given back and the waiter's own
claim made, whatever the move spends spent), passes over a waiter whose spend is refused
(`waitlist.passOver`) and gives back holds nobody took or that the cut-off reached
(`waitlist.release`). Those three refuse any origin but `system`, and are host steps
(`hostStep`): from it the gate never queues them. The last waiter leaving gives the holds back in
its batch; an erase hands on the places it gives back; a waiter cannot change its record, and may
take a free place itself where its object declares that customer move (never a hold). `waitlist.position` reads a waiter's place (a customer's own only).
With `claims.waitlist.offers` (ADRs [2250](adr/2250-a-free-place-is-given-asked-about-or-anyones.md) to
[2253](adr/2253-a-place-that-comes-late-can-be-given-back-free.md), `capacity/waitlist-offers.ts`,
`operations/waitlist-offers.ts`) a business chooses `next` (the above), `ask` or `all`. An ask is a
waiter with an `answerBy`, its place kept by the waitlist's hold, never more asks than holds
(`waitlist.ask`, host only; `waitlist.offer` by staff; `waitlist.answer` by the waiter; no ask in quiet
hours or past `until`). `all` keeps no place: `waitlist.tell` notes who is told, and a waiter moves
themselves in. `watch` is an object of the pack for somebody who only wants to be told. `order`
(`waitlist.moveUp`), `most` (`list_full`) and `drop` (a set time to cancel for free, which the cancel's
windows read as `orLater`) are the rest of a business's choices.

**Kept places** ([ADR 2333](adr/2333-places-a-class-keeps-back.md),
`packages/core/src/capacity/keeps.ts`, `operations/capacity-keeps.ts`). `capacity.keeps` says how many
of a record's places are not given out now: `each` (so many for each person giving it, with a number
of their own for younger children) and `staff` (only staff give them out, until a moment). The host
holds them on the counter (`for_type 'kept'`), settled in the batch of every write that changes them
and by the minute cron (`runKeepsDue`); what comes free goes to the waitlist. `capacity.kept` says
the most a record takes now and by how many it is over.

**`gives`** ([ADR 2141](adr/2141-a-link-only-people-booked-are-given.md),
`packages/sdk/src/gives.ts`, `packages/core/src/visibility/gives.ts`). A value kept on the record a
claimant points to (a class's online link) that its customer is given only while their record is in a
`live` state and between `opens` and `closes`, by the host's clock. `my.given` alone answers it. The
contract check refuses a value any outside read opens, and `capacity.get` tells anyone the two times,
never the value. Beside it, `claims.unless`
([ADR 2142](adr/2142-a-booking-that-holds-no-place.md)) names a tick box that has a record hold no
place, settled when it is made and allowed only where the claimed record says so.

**Whether a person may book** ([ADRs 2060](adr/2060-one-place-that-says-whether-a-person-may-book.md)
to 2063, `packages/core/src/person-stops/`). An object whose records book a Person declares
`personRules: { person, enter, at, zone?, what?, cancel?, anyway? }` (a shipped pack's only). Before
such a record is made, promoted or given to another Person, the engine asks `personMay`: the live
holds (`core_person_stop`), the reasons the host works out (money owed, off until
`person_stop_owing_days` is set) and the limit on that one person (`core_person_limit`). It refuses with
`person_on_hold` or `person_limited` and one sentence, before the agreements and the object's own
windows, and the batch guards what it read. A person on the staff passes with `anyway: { reason }`,
kept on the record. `person.hold.*` and `person.limit.*` need `people:hold` and a person;
`person.may` answers other staff, packs and an AI without why; `me.may` answers a customer. The
runner's minute step sends the emails of a hold, and nothing else waits for it.

**Warnings** ([ADRs 2400](adr/2400-a-warning-is-a-record-and-the-steps-are-the-businesss.md) to 2402,
`packages/core/src/warnings/`). `warning.give` writes a `core_warning` and does what staff chose: a hold
of the kind `suspended`, the end of a membership, or neither. `warning.preview` says first what that
does, and which of the business's steps comes next. `personRules` also names how the object's bookings
are lost (`lose`) and made again (`again`), and an object with `houseRules` is what a warning can be
about. `warning.takeBack` undoes the hold, the paused payments and the fee. While any suspension that
stops payments stands, `warnings/payments.ts` keeps what the person holds paused, and `warning.sweep`
checks it each hour, one person to a save. A set fee is a waiting charge.
Suspending, ending and taking back are for an owner unless the setting lets managers (`isManager`). Leaving
a plan whose payments a suspension stopped ends it at once (`subscriptions/leaving.ts`). The private note
and photo go to staff with `people:hold` alone; `me.warnings` gives a customer, or a child's parent, the
message and the answers.

**What a late cancel or a no-show costs** ([ADRs 2240](adr/2240-what-a-late-cancel-or-a-no-show-costs.md)
to 2242, `packages/core/src/misses/`). An object with `states` and `personRules` may declare `cancelRule`
(a shipped pack's only): its late and missed states, where each goes when the visit comes back, and one to
four steps, each from a window's moment and naming the pack's settings for what a cancel then costs.
`rule.ts` is the one reading of it, for `misses.preview`, for the write (which keeps the fee that was
quoted, and refuses a customer once a step says so) and for the settling. The minute cron's
`runMissesDue` settles a late cancel when what was booked starts and a no-show 30 minutes after it ends,
one batch each, once: a free one, `addPendingCharge` with the miss as its occasion, credit, or nothing with
its reason; then a hold of kind `missed` when it is one too many. Counts are read from the bookings, so
there is no table. `misses.letOff` (a person, from a pack's tool) takes the fee, the visit and the count
back in one batch. Only the host writes the fields of `cancelRuleFields()`.

**Health answers that hold** ([ADRs 2370](adr/2370-a-yes-on-a-health-form-opens-a-check.md) to 2374,
`packages/core/src/health/`; stage 177, migration 2570; off until a human admin turns it on). What a
yes does sits beside the question (`core_health_question`). When a form with such a yes is accepted, the
same batch opens a check (`core_health_check`) with the rule copied onto it. An open check is one more
reason in `personMay`: the engine, the door, checkout and the waitlists ask nothing new. Only the
person and a child's parent hear why; everyone else gets the words of any hold, and "Book anyway" does
not pass it. A letter is a private member file whose readers are the holders of `agreements:health`,
and every opening is audited. `health.decide` closes a check, and starts what waited: a subscription
begun by a held person has a far trial end, which the decision brings to now, with a cron behind it
(`subscriptions/health-wait.ts`). `person.erase` keeps only what a decision was read from, without the
name, until its `keep_until` date.

**Timed moves** ([ADR 0550](adr/0550-timed-moves-and-a-cancel-that-races-a-booking.md),
`packages/core/src/operations/timed-moves.ts`). `states.after: [{ from, to, at, minutesAfter?,
ifAnyIn? }]`: once `at` (a datetime of the record or one relation away) plus `minutesAfter` has
passed, the minute cron's `runTimedMovesDue` moves each record still in `from` to `to` as the host,
one batch each, through `state.after` (system origin only, a host step), within a 14-day look-back;
`ifAnyIn` requires another record on the same related record in one of those states. Bookings'
no-shows. `ifFree: { of, in? }` ([ADR 2450](adr/2450-told-when-there-is-one-to-be-had.md)) makes the
move due while the thing a relation names has one left on its counter, with no look-back and `at`
optional: "Tell me when it's back". The cascade (`states.follows`) guards the parent's counter at commit, and a create judged
against `create.closed` guards that the record it reads has not moved (migration 0670), so a class
cancel and a booking racing it never leave a booking on a cancelled class. Widened
([ADR 0841](adr/0841-cascades-widened.md)): a follower may name a parent in an extension it
requires (the host checks the parent's states at install and on every upgrade of either), a child
that draws no places may follow a pool, the counter guard is queued only for a follower claiming
places on the parent, any follower made under the move fails it at commit, and one move moves at
most 80 records a call, across every following object, every parent the call moves and the
followers' own cascades (`FOLLOWERS_MAX`, sized from the reads a follower costs against the 1,000
queries a Worker invocation may make; the minute cron's timed moves share one budget a tick), a follower is not restored from
the Trash onto a parent that moved it, and a runtime extension cannot follow another's record. A window may sit on a move
staff alone make when it binds staff, and a spender's `movedFrom.state` is entered only inside the
new record's create ([ADR 0551](adr/0551-staff-bound-windows-and-a-move-only-by-its-new-record.md)).
A tool may declare `personApproves`: anyone but a person is queued for one, whatever the preset, and
such a tool may be named in a move's `tools` ([ADR 0552](adr/0552-a-tool-a-person-approves.md)). A move may
be due `minutesBefore` its moment instead, never more than `lateBy` minutes late, with conditions
(`when`, `unless`, `ifFewer`, `sinceBefore`), and `within` keeps the moment inside another time, such as
check-in's opening; `state.ahead` says what will be moved and when
([ADR 2330](adr/2330-a-move-made-before-a-moment.md)).

**Declared uniqueness** ([ADR 0502](adr/0502-declared-uniqueness.md),
`packages/core/src/records/unique.ts`). `unique: [{ fields, states? }]` is a partial unique index
the reconciler builds on the extension's table: no two live records in those states share the
fields (one active booking per Person per class), whoever writes and however many at once. A
read before the write gives the clear message and the dry run's answer, and a restore whose
values were taken while it was in the Trash is refused in words. `fold: true`
([ADR 0864](adr/0864-uniqueness-that-folds-case-and-spaces.md)) keeps the rule's text fields
trimmed and in upper case on every write, so case and outer spaces never make a second (an
equipment tag).

**The Trash and a guarded state** ([ADR 0863](adr/0863-a-state-only-tools-leave-keeps-its-record-out-of-the-trash.md),
`packages/core/src/records/trash-states.ts`). A state that is not final and that only the host
leaves (`by: ["host"]`, with or without `tools`) is guarded: a record in it is put in the Trash by
a record write only from inside one of those tools, or by a person holding one of their
permissions (`personMayCall`, the pipeline's own check), never by an AI, an automation or other
code, whatever the preset. A record in a guarded state may hold the record a relation names
(`states.holds`): an open fault keeps its item out of the Trash but for whoever may triage it. The
Trash is tied to the state it was judged in (the `unmoved` guard). The host's own removals (a
series' records) are not held. A field may be `lockedIn` some states
([ADR 0865](adr/0865-a-field-locked-in-some-states-and-a-write-while-in-one.md)): only its
extension's tools and the host change it there; `record.update { while }` writes only while the
record is still in a state, and `{ unchangedSince }` only if nobody has written the record since the
caller read it (its `updatedAt`): for a screen that saves a whole document.

**`recurring`** ([ADR 0500](adr/0500-recurring-a-weekly-rule-in-local-time.md),
`packages/core/src/recurring/`, `packages/core/src/time/local.ts`). A series (a timetable line)
declares a rule in local wall-clock time and the fields it fills on the records it makes:
`recurring: { generates, link, rule, into, copy, cancel, ended?, closures?, horizonDays? }`. The
rule is weekly, or with `rule.unit` every N weeks, months or years (`every`, `day`, `month`; a day
the month lacks is its last), fixed on the calendar from `from`, and a length may be in days
(`lengthDays`) ([ADR 0860](adr/0860-the-interval-rule-in-recurring.md)). The
minute cron (`runRecurringDue` → `recurring.generate`, as the host) makes each due series'
records up to its horizon (56 days by default): a series is due when written, and daily at 00:05
in its zone. `core_recurrence_occurrence` (migration 0560) keys each record on the series and
its local date in the batch that creates it, so nothing is made twice. 06:00 stays 06:00 across a
clock change; a time in a change's gap moves forward by the gap, one that happens twice is the
first. A copied field staff change on one record (a coach swapped) is that record's own field
exception (`core_recurrence_exception`, migration 0810, with who and when; [ADR
0620](adr/0620-field-level-exceptions-in-recurring.md)): the series never writes it again and
still writes the rest; set back by hand to the series' value, or `recurring.follow`, it follows
again (`recurring.exceptions` reads them). A record whose time or state staff change is detached
whole and left alone, as are those detached before ADR 0620. A change to the series reaches its
future records at once, field by field, in its batch, and moving or cancelling records with places
taken needs `recurring.change` with the count confirmed (its `preview` says what would move or be
cancelled and writes nothing; a weekday swapped for another moves each week's record to the new
day with its bookings, amended 2026-12-22; `recurring.split` gives some weekdays a series of
their own, and their records go to it with what follows them). A hand edit and a series change guard
each other per occurrence (migration 0810's `core_recurrence_guard`), so racing they cannot
overwrite each other, while edits of different records of one series do not contend. Closures cancel the records
they cover and nothing is made in them (`recurring.close` with the count when they cover booked
records). Runs and changes are planned from a read and guarded at commit (`core_write_guard`: the
series' version, each planned record's places), so a race fails as a conflict instead of leaving
stale or orphaned records. A tick makes at most 100 records, 25 per series run, sized from the
1000 queries a Worker invocation may make (ADR 0500). `horizonAtLeast` keeps the horizon at least the longest
booking window; a series in Trash is handled as ended. The wall-clock helper is shared with
subscriptions' `paidUpMoment` and stage 32b's allowances.

**Getting in** ([ADRs 2290](adr/2290-a-visit-is-one-record.md) to 2293, `packages/core/src/door/`;
stage 169). `mayComeIn` answers whether a Person may come in at a location now, for `me.getIn` (their
phone), `visit.arrive` (the check-in tablet) and `visit.checkIn` (staff): `personMay`'s holds, the
plans and passes they hold and when each gets in there (`core_door_plan`), what they have booked
around now, the opening and staffed hours, what the location needs first (stage 157), their age, the documents at the points `door` and
`door_alone`, and money owed. The first reason is said, with its step. A visit is a `core_visit` row,
one for a Person in three hours, written by the host's own check-ins and by a move into the state an
object names in `personRules.came`. One with money of its own still to pay (`came.paid`, a room
booking) opens nothing by itself. The door code (`core_door.code_enc`) is encrypted with the
person-code keys and opened by `door.code.get` and `me.getIn.code` only. The app's nightly step
deletes `core_door_event` rows older than 90 days and reminds admins to change the code.

**Linked doors** ([ADRs 2500](adr/2500-doors-through-one-gatekeeper.md) to 2504; stage 190) are a third way
in. `door/list.ts` asks `mayComeIn` at each moment its answer could change in the next 72 hours
(`door/moments.ts`) and keeps the stretches with a yes as a person's entry (`core_door_entry`), for people
with a card or code (`core_door_key`). The runner's minute step `doors` reads what changed since the last
minute (`door/changed.ts`), works those people out again, sends only entries that differ through
`gatekeeper-doors`, and takes what the doors say happened (`core_linked_door_event`, once each, in order):
an opening is a visit, and more than one person for one entry is `host.doorEntries` on Today.
`me.door.open`, `door.open` and a code held up to the tablet are judged as they are pressed. All of them are
a person's: none is on MCP or open to an automation or a pack. No real lock company has a module yet.

**Guests** ([ADRs 2410](adr/2410-one-rule-says-who-may-bring-a-guest.md) to 2413, `packages/core/src/guests/`;
stage 181). A member brings a Person to a class, a room they booked, or for a visit: one `core_guest_visit`
row, with who brings them, what it costs and what they gave, hashed. An object is open to guests by declaring
`guests` (Bookings' `booking`: a place of their own; `roombooking`: inside the member's). `guests/rule.ts` judges for
`me.guests.*` (the member), `guest.bring` (staff), `guest.visit.*` (the friend's link, `/guest/<id>`) and, through
`mayComeIn`, every door. Guests are booked under one advisory lock and counted again in the write.
`guests/follow.ts` gives a guest's place back with the member's; the app's minute step (`runGuestsDue`) follows what the
host itself took away and settles a visit two hours after it ends, when a price goes to the member's next
payment (`owing/`). Who is the same Person is `customers/same-person.ts`, shared with once-each offers.

**Rewards** ([ADRs 2490](adr/2490-a-friend-is-tied-to-the-first-link-they-use.md) to 2493,
`packages/core/src/rewards/`; stage 189). The choices are one setting, `rewards`. A friend uses a member's link
(`/friend/<code>`, `friend.*`, open to anybody, the same answer for all) and is tied to them in `core_referral`,
under a lock and a unique index, so one friend has one live or given referral. The app's minute step (`runRewardsDue`)
moves one thing on at a time through `reward.step`: a referral that joined, stayed or left; a reward
(`core_reward`) to carry out; a milestone reached (`core_milestone`), found by counting visits. Money off is an
amount below zero through `addCharge` (`owing/`); free time moves the next payment by `changeSubscription` (`rewards/moving.ts` lets go of it before the plan changes) and is
done when the provider's event says so. Community's `shoutOut` automation asks `reward.shoutOut` for a name it
may post: the visibility seam says who. `perksFor` judges a perk each time it is listed or its code is asked for.

**`keepsHours` and opening hours** ([ADR 2050](adr/2050-opening-hours-and-special-days.md),
[ADR 2051](adr/2051-a-thing-that-keeps-hours.md), `packages/core/src/opening/`; stage 145). A
location has weekly opening hours, weekly staffed hours and special days in core tables, and an
object that declares `keepsHours: { field }` (Bookings' `room`) is open the same as the location,
only while it is staffed, or at its own hours. `openingHours.now` answers what is open and staffed
and when each next changes, to staff, customers and the public. Public holidays ship as data
([ADR 2052](adr/2052-public-holidays-ship-as-data.md)). A special day that stops classes is a
closure of the `recurring` behaviour above
([ADR 2053](adr/2053-a-closure-and-a-special-day-are-one-thing.md)).

**`staffed`** ([ADR 0621](adr/0621-the-staffed-behaviour-and-the-time-claim.md),
[ADR 0622](adr/0622-warnings-in-a-writes-answer.md), `packages/core/src/staffing/`; stage 45
step 2). A record that declares `staffed: { who, starts, ends, zone?, kind, live, … }` is a
**shift**: a time, a kind of work, and at most one staff account (a `user` field, or a relation
whose record's user field holds it: a class's coach profile). Every live, covered shift whose
person has an account holds a **time claim** in `core_staff_time` (migration 0811), and the
database refuses two overlapping claims of one account (`conflict`, `rule: "double_booked"`), for
every writer and under races. The claims are derived by triggers the reconciler builds on the
staffed object's own table and on the account holder's table (`staffing/sql.ts`), so every
statement that writes a shift writes its claim: create, edit, move, cancel, the Trash, a restore,
erase, merge, imports, a series' generation and changes; the checks hold for `INSERT OR REPLACE`,
upserts, `UPDATE OR REPLACE` and id updates. A read before the write names the other shift; the
series' generation makes a clashing date uncovered (kept as a field exception) rather than fail; a
series change that would double-book on any date is refused naming the dates; a reconcile over
shifts that clash and have not ended is refused (`staffed_conflict`; past clashes are skipped and reported, and admins are told of a refused shipped upgrade). A live shift must end after it starts, and a coach profile on shifts not yet ended cannot go to the Trash. Writes answer **warnings** they are
made with (`unavailable`, `not_qualified`, `uncovered` within 14 days; `outside_hours` and
`client_busy` for a shift booked at free times, below), which the audit row
records; `staffing.check` (tool-only) is the same answer first. Qualifications and unavailability
are core tables in no `rec_*` view (`core_staff_qualification`, `core_staff_away`). **Certificates**
(stage 186, [ADR 2460](adr/2460-certificates-staff-hold-and-work-that-needs-them.md),
`staffing/certificates.ts`; `core_certificate`, `core_certificate_need`, `core_staff_certificate`,
migration 2660) are what the business asks for by kind of work or role and what each account holds. A
shift whose person holds no checked one covering it answers a `certificate` warning, or is refused
(`rule: "certificate"`) where the rostering pack's `staffing.settings.certificateRule` is `block`; a take
needs them either way. The tool-only `staffing.certificates.*` hold every rule, `staffing.due` sends the
reminders, and `file.serve` gives a certificate's file to its holder and rosterers only. Bookings' class
declares it. **Claim margins** (stage 49 step 1, [ADR 0760](adr/0760-claim-margins-and-a-required-account-on-staffed.md)):
`claimBefore` and `claimAfter` (`kind.field` minutes, a service's buffer) widen the claim and are
kept on it (`margin_before`, `margin_after`, migration 1091); triggers on the kind's table follow a
change of its minutes for shifts not yet ended, a margin counts only while it lies ahead (the
buffer before until the shift starts, after until it has passed: history is never widened), and readers of a shift's
own time (the feed, leaving, the away notice) take them off. Classes declare none.
`account: "required"` refuses a live shift not yet ended whose profile holds no account, at write
and by triggers on the shift's and the profile's tables (`rule: "staffed_account"`); nobody on it
stays allowed. `private: true` ([ADR 0761](adr/0761-a-shift-that-names-a-client-kept-off-the-roster-and-the-feed.md))
marks a shift whose title may name a client (an appointment): the roster shows it as its kind to
anyone but its person and rosterers, clash answers name it by its kind, and it is never offered.
**Times that follow** (stage 39 step 2, [ADR 0751](adr/0751-times-that-follow.md)): `timesFrom`
names a required relation to another of the extension's objects (a crew place's visit) whose
`starts`, `ends`, `zone` and `kind` fields, under the same names, the host copies onto the shift,
whose own copies are read-only and written by nobody else. Triggers on the record's table copy them
onto every shift naming it in the same statement, and on the shift's table copy them back on any
other write, so the claims follow and `core_staff_time` refuses a move that would double-book
anyone, whole; the record code reads each following shift first, naming the person, with each
shift's roster rules, warnings and notices (a move that also cancels them writes their times after
its cascade). At most 25 follow one record, refused when the 26th is made; a shift naming no record
is refused by its trigger. Not with a series making the shift, nor a chain of them.

**`occupies`** ([ADR 0765](adr/0765-occupies-the-claim-on-a-thing.md), `packages/core/src/occupies/`;
stage 49 step 2). The time claim's twin for things: a record that declares
`occupies: { thing, starts, ends, live, before?, after?, only? }` takes the thing its relation
names (a room; one record or many) for its time, with margins in minutes before and after (a field
of the record, or of what a relation names: a service's buffer). Every live occupant holds a claim
per claimed thing in `core_thing_time` (migration 1095), and the database refuses two overlapping
claims on one thing, whatever objects hold them (`conflict`, `rule: "room_taken"`, naming no other
record), for every writer, statement shape and race. Only things whose `only` flag is set are
claimed (Bookings' room "One booking at a time", off by default: a shared floor is never claimed).
Triggers the reconciler builds on the occupant's table, the thing's table (its flag) and the
margins' table derive the claims; a claim that has ended and clashes only with other ended ones
is left out (history never refuses). A live record in a claimed room needs a start and an end
the database can read (the contract requires both; an unreadable time is refused), and the
overlap check reads one claim (claims on one thing never overlap, indexed by thing and start). Marking a room exclusive over a clash to come is refused; a
reconcile over records that clash and have not ended is refused (`occupies_conflict`, past ones
skipped and reported); a series' date whose room is taken is made with no room (a field exception)
and the rosterers are told. Bookings' class and appointment declare it (the appointment since
stage 49 step 5), and stage 57's venues reuse it.

**The room calendar** ([ADR 0844](adr/0844-the-room-calendar-and-provisional-and-title-on-occupies.md),
`packages/core/src/occupancy/`, `operations/rooms.ts`; stage 57 step 1). Two display-only keys on
`occupies`: `provisional` (live states shown as provisional: a hold) and `title` (a text or select
field of the record, or `relation.field` of one of the extension's own records: an appointment's
service; the object's label otherwise). Neither changes the claim. `rooms.week { from, to, roomIds? }`
(local dates, at most 62 days) and `rooms.check { roomId, starts, ends }` are tool-only staff reads
of `core_thing_time`: each claim's room, object and label, record id, title, own times, times taken
with margins, and provisional, never a name or money; a caller holding a pack's fixed role gets only
the room and the times it is taken. One read of the claims, then one per occupying object; a free
answer is a guide and the database still decides.

**Offers, takes and the roster's notices** ([ADR 0623](adr/0623-offers-and-takes-the-race-and-the-cut-off.md),
[ADR 0624](adr/0624-the-rosters-notices-uncovered-shifts-and-leaving.md), stage 45 step 3). The
host's tool-only staffing operations (`packages/core/src/operations/staffing.ts`) write who may do
which kind of work (`staffing.qualify`), unavailability (`staffing.away`, `staffing.back`,
`staffing.awayList`: the person's own and rosterers'), and offers (`core_staff_offer`, migration
0812): `staffing.offer` (the shift's person, or a rosterer for anyone's and an uncovered one; the
eligible are told: qualified, free, not away), `staffing.take`, `staffing.withdraw`,
`staffing.offers`; and a rosterer's `staffing.assign` and `staffing.uncovered`. An offer leaves
`open` once: a trigger refuses every later move, so of twenty takes at once one commits and the
rest are told who took it (an operation's `explainFailure` reads again after a failed batch). A
take writes the person through the record operations, so it is a field exception of its series
and its time claim moves, in the take's batch. Offers close an hour before the shift (the cut-off)
and lapse there (the minute cron's `staffing.due`, which also sends the rosterers the daily list of
uncovered shifts; offers lapse in order of their shift's start, kept on the offer). Every write of
a shift, by any path, cancels its open offer (by the shift, at commit) when it goes to someone else
or ends, and so does a coach profile given another account; a take refuses an offer whose shift
changed hands. Each write tells the people put on or taken off it, the person whose shift moved or
was cancelled, and the rosterers when it is left uncovered (`staffing/changes.ts`), gathered over
the call and sent before it commits (the handler context's `beforeCommit`): one notice per person
per call, a summary for a change of a series or an import. A series' generation tells nobody per
record. A take, an offer, a withdrawal and saying someone is away are a
person's own act (the calling tool must be `humanOnly`); `assign` and `qualify` are applied by a
person (`personApproves`). `user.deactivate` takes a leaver off every future shift and pattern,
confirmed by count, cancels their offers and tells the rosterers (`staffing/leaving.ts`). Who may
roster is decided in one place (`staffing/rosterers.ts`, stage 45 step 4,
[ADR 0626](adr/0626-the-rostering-pack-and-bookings-additions.md)): admins, and accounts granted the
restricted permission a shipped pack declares as its `staffing.rosters` (Rostering's
`rostering:manage`). The same declaration names the pack's number settings the host reads (the
offer cut-off, the uncovered window; 60 minutes and 14 days otherwise). The operations act for the
tool's verified caller (`ctx.extension.tool.calledBy`, never the input or the extension's own
account). `staffing.week` is the roster read across every staffed object: times, kinds, places,
who is on each and its open offer, and for a rosterer its warnings; never a booking, a place count
or a Person. `staffing.fit` (tool-only, [ADR 1780](adr/1780-times-a-crew-can-all-make.md)) answers,
for some accounts or the people on a record's following shifts, their shifts in a window and
whether everyone is working at each candidate time; the reasons go only to a person who rosters,
and a role limited to its own records asks only by a record it reaches. A leave note reaches only a person, never an assistant or the audit log. Where a pack
declares who rosters, a caller's write of who works a shift (a shift's person, a pattern's person,
a coach profile's account), by any path, is a rosterer's (`assertRosterWrite`); an AI's such change
(a restore from the Trash or of a version included), or its call of a restricted tool, is approved
only by someone who could make it.

**Open hours** (stage 49 step 3, [ADR 0762](adr/0762-open-hours-and-free-times.md),
`packages/core/src/staffing/hours.ts`, `operations/staffing-hours.ts`, migration 1090): when
someone takes appointments, in `core_staff_hours` beside `core_staff_away` and in no `rec_*` view:
weekly entries in local time (overnight when the end is at or before the start) and one-off extra
hours, each for every kind of work or for some kinds only (a service). Read by wall clock on the
fly (`openRanges`, `openCovers`), merged where they touch; "not open" is time off, never an entry.
Set, changed and removed by the person or a rosterer through the tool-only `staffing.hours.set`,
`.clear` and `.list`; an AI's change waits for a person; at most 50 entries a person;
`user.deactivate` removes a leaver's.

**A customer's one to one** (stage 152, ADRs
[2120](adr/2120-lengths-uses-and-paying-at-the-business.md) to
[2123](adr/2123-one-to-ones-in-bookings.md)): `staffed.open.length.choice` lets a shift name another
length of its kind; `allowance.spends.units` has it spend more than one use, kept on the record
(`core_allowance_use.units`, migration 2320); `allowance.spends.owed` books it to be paid on the
day where the business's field allows; `states.moves.customerWindow` gives a customer's own move its
window; and the tool-only `allowance.options` says what would pay for a record not made yet, judged as
its create would be. Bookings' tools (`packs/bookings/one-to-ones.ts`, `one-to-ones-setup.ts`) compose
these for members, a coach's own day and the set-up screen, which a product files under a place's
settings (`menu.settings.<place>.screens`).

**What a one to one adds** (stage 174, ADRs [2340](adr/2340-what-cancelling-a-one-to-one-costs.md) to
[2347](adr/2347-a-review-every-few-weeks.md); no migration): a `cancelRule` step may cost a `share` of the
price or a set `amount`, the visit going back, paid as the booking was (the next payment, the card's
refund once approved, or what is owed at the business), and `misses.terms` says each step before booking;
`staffed.open.held` keeps a time every week for one client; `staffing.free` judges one start (`at`) and says
`why` it isn't free, to people and the pack's automations only; `states.create.requiresOne` refuses a
session for two that names one. Bookings composes them in `one-to-ones-weekly.ts` (booked hourly by an
automation), `-cover.ts` (stand-ins), `-asks.ts` (your coach) and `-reviews.ts`.

**A room a customer books** (stage 158, ADRs [2180](adr/2180-a-room-shared-by-the-place.md) to
[2183](adr/2183-rooms-members-book-in-bookings.md)): `occupies.people` lets a room be shared by the place
(`core_thing_share`, migration 2380, whose trigger counts who is there at each moment and keeps shares and
whole claims apart); `occupies.open` says how customers book it, read by the tool-only `rooms.free` and
`rooms.passes` and held on the write (`packages/core/src/occupies/open.ts`); `allowance.holds.spendsOn[].apart`
counts a plan's room bookings apart from its classes. Bookings' tools (`packs/bookings/rooms.ts`,
`rooms-staff.ts`, `rooms-setup.ts`) compose these for members, the desk's day of rooms and the set-up
screen, which asks Memberships which plans include a room where that pack is installed (`usesIfInstalled`).

**Free times and the customer's check** (stage 49 step 4, ADRs
[0762](adr/0762-open-hours-and-free-times.md) and
[0763](adr/0763-the-customers-check-on-a-free-time.md), `packages/core/src/staffing/free.ts`,
`operations/staffing-free.ts`; no migration). A staffed object booked at free times declares
`staffed.open: { length, step?, rooms?, client?, closedBy?, customer? }` (the kind's length, step
and rooms as `kind.field` paths, the record's client, a closures object). `freeTimes` works out,
at read time, the start times of one kind: on the step from the organisation's local midnight,
where a qualified, active provider's open hours for the kind cover the whole shift, their time off
does not touch it, its claim with the kind's margins overlaps none of theirs (what the batch has
queued counted), the first of the kind's rooms is free (an unclaimed room always is), no closure
covers its dates, the client has no live shift of the object over it, and for a customer or the
public the create rules' window and staff-only flag allow it. Bounded to 31 days and 20 providers,
in a fixed number of reads (the same for 31 days of 20 busy coaches as for one); answered by the tool-only
`staffing.free`, open through a shipped pack's tool to staff, customers and the public (a
customer's client is themselves or a live dependant; the public names nobody), never saying why a
time is not free. **The customer's check** (`staffed.open.customer`): a customer's or the public's
create or move of such a shift, by every door (the transition engine's place, and
`assertCreateRules` for a record the host makes for them), must be on a time `freeTimes` answers
for its provider, with the kind's length and exactly one of its free rooms, or none when it needs
none (`conflict`, `rule: "not_free_time"`); the triggers still decide a race, and the client's own
bookings are guarded at commit (`core_client_guard`, migration 1092). Staff writes are made with
`outside_hours` and `client_busy` warnings instead. A customer's write of such a shift names its
provider without being a rosterer's, and is answered with no staff warnings and tells the roster
nobody.

**Time entries** (stage 58 step 1, [ADR 0850](adr/0850-time-entries-the-hosts-clock-overlaps-refused-and-worked-on.md),
`packages/core/src/staffing/time.ts`, `operations/staffing-time.ts`, migration 1270): the one
record of time worked, `core_time_entry`, in no `rec_*` view: an account, a start and a finish in
unix seconds (null while open), break minutes, its local date, and what it was against: one of the
person's own live shifts (read from its time claim), a live record of an object that declares
`workedOn` (SDK, `packages/sdk/src/worked-on.ts`, shipped packs and the org's own extensions
only), or nothing. Triggers refuse two overlapping entries of one account for every statement
shape (as the claim's do), and a partial unique index one open entry per person. The tool-only
`staffing.time.clockIn`, `clockOut` (the host's clock), `enter`, `edit`, `withdraw` and `mine` are
a person's own act on their own entries (`humanOnly`, a person, never an AI), working once the
pack's `staffing.settings.recordsTime` is on. The minute cron (`staffing.due`) marks an entry left
open past its shift's end and `finishMissingHours` (14 hours with no shift) finish missing and
tells its person. Pay from approved entries (step 3) builds on it.

**Differences and approval** (stage 58 step 2, [ADR 0851](adr/0851-differences-from-the-roster-and-approval-of-time.md),
`staffing/time.ts` (`hostApproves`, `differencesOf`), `staffing/sets.ts` (`timeBasesOf`,
`notWorkedOf`), `operations/staffing-time-approve.ts`, migration 1273): the host works out each
entry's difference from its shift (whole minutes early or late at each end, against the shift's
own time), unrostered time (a job, other work, a shift gone since), entries over 12 hours and the
past shifts of people counted by time with nothing recorded (**not recorded**), set-based. An
entry the person finishes or enters that matches their own live shift within the tolerance
(Rostering's `staffing.settings.matchMinutes`, 5, 0 to 30) is approved by the host
(`approved_by = 'host'`); the rest wait, and an entry held (`held`: an approver's entry for
someone, a missing finish entered afterwards, sent back or reopened by an approver) is never
approved by the host. The tool-only `staffing.time.waiting` and `differences`
(an approver reads everyone's, a person their own), `approve` (up to 100, as is or changed, the
recorded times kept beside), `reject` (with why), `reopen` (with why, while the period is open) and
`enterFor` (an approver's entry for someone: it always waits) are a person's at the screen; the
approvers are the rosterers, never deciding their own entries. Once a local day from 07:00 the
minute cron (`staffing.due`, `dailyWaiting` in `staffing/due.ts`, stage 58 step 5) tells each
approver in one notice how many entries wait and whose, never their own, never a time or note.
Rostering's tools over these operations and leave's (stage 58 step 5) and its `recordsTime`,
`matchMinutes`, `enterDays` and `finishMissingHours` settings are the pack's; every one is
`humanOnly` but the list of leave types and an AI's draft of a type (`personApproves`).

**The Jobs seam** (stage 58 step 7, ADRs 0850 and 0851's notes of 2026-12-04,
`packages/sdk/src/worked-on.ts`, `staffing/time.ts` (`partOfPath`, `recordTime`),
`operations/staffing-time.ts`, `operations/staffing-time-approve.ts`): `workedOn` on an object on
stages is live while the record's stage is of type open (`live: ["open"]`), never won or lost. A
crew place's `partOf` may be a path of up to three relations (`"visit.job"`, each `personApproves`,
by the mine reach's rules); the host follows it when it reads, never copying it onto an entry. The
clocking operations are called from Rostering's tools, or from a shipped pack declaring `workedOn`,
which records against its own pack's records (or other work) only. Where no pack declares the
roster's rules, time is recorded against `workedOn` records only (no setting), and a holder of the
object's `readers` permission approves, rejects and reopens it (and reads only those entries
waiting); where Rostering is installed, its rosterers approve and `readers` only reads. The
tool-only `staffing.time.forRecord` gives a holder of `readers`, through the declaring pack's tool,
the entries against a record and the crew places whose path leads to it now (person, date,
minutes, state; no note or approver) and the total of approved minutes, in one statement whatever
the number of crew places.

**Pay periods** (stage 45 step 6, [ADR 0627](adr/0627-pay-periods-the-basis-the-totals-the-lock-and-the-export.md),
`packages/core/src/staffing/pay.ts`, `operations/staffing-pay.ts`, migration 0813): who is counted
(`core_staff_pay_basis`, by time or by class from a date), the not-worked mark
(`core_staff_not_worked`) and each locked version of a period (`core_pay_period`, `core_pay_line`),
all core tables in no `rec_*` view, with no rates or money. The period is the pack's setting
(`staffing.settings.payPeriod*`); a period's lines are every live shift of a counted person whose
local start date is in it, in whole minutes (instants, so a clock change counts the real time) plus
the kind's set-up and pack-down minutes (`staffed.payBefore`, `payAfter`), with the evidence a
`staffed.evidence` object gives (the class list's ticks). The lock writes the lines in one batch
guarded on what they were read from; after it, triggers on each staffed table (built by the
reconciler beside the time claim's), the holder's, the marks and the basis refuse any change that
would alter the period, for every statement shape. Who handles pay is the pack's `staffing.pays`
(Rostering's restricted `rostering:pay`): admins and by grant, a person only, never an AI; reads
of totals and exports are audited without their figures. Each staff member also reads **their own**
totals for a period (`staffing.myPay` and `staffing.myPay.periods`, Rostering's team tools
`myPay` and `myPayPeriods`; the owner's decision of 2026-11-24): the same lines, read for the
verified caller only (`periodLines` narrowed to one account, or the locked lines of that account),
through the pack that declares the pay periods, a person only, never an AI, with no one else's
lines, who took a class's list or why a shift was not worked; audited as which period.

**Pay from recorded hours** (stage 58 step 3, [ADR 0852](adr/0852-pay-counts-approved-recorded-hours.md),
`staffing/pay.ts`, `operations/staffing-pay.ts`, migration 1272): from the declaring pack's
`staffing.settings.recordedFrom` date (empty: the roster, exactly as before; settable only after the
last locked period ends), a by-time person's shift with approved entries is counted from them
(minutes less breaks, `source: entry`), one with none from the roster and flagged `notRecorded`, and
an approved entry with no shift of theirs is a line of its own (a `workedOn` record's title and
kind, or "Other work"). The entries are read once by local date and the period's instants. Each
line keeps its rostered, recorded and break minutes, entries and approvers (`core_pay_line`'s added
columns, read as roster lines on versions locked before); every approved leave day is a leave line
(`core_pay_leave_line` at the lock). The lock is refused while an entry is open or waiting
(`time_waiting`) or a leave request undecided (`leave_waiting`), fingerprints the entries, leave and
settings, and triggers then refuse every change to an entry, leave request, day or the ledger's
entry for one dated in the period. The export gains columns at each line's end and a leave section
once the business pays from recorded hours or has a leave type, else is byte for byte as before.

**Leave** (stage 58 step 4, [ADR 0853](adr/0853-leave-types-requests-the-balance-ledger-and-approved-leave-as-unavailability.md),
`packages/core/src/staffing/leave.ts`, `operations/staffing-leave.ts`, migration 1271): leave types
the business sets (`core_leave_type`: hours or days, keeps a balance or not, below zero warned or
refused, paid as a label; none ship), requests (`core_leave_request`: whole local days, or part of
one day, with their range as instants) and their days (`core_leave_day`: the amount asked, proposed
by the host from the person's rostered minutes that day or one day each, and approved), and the
balance ledger (`core_leave_balance_entry`, insert only: the balance is its sum, entries a pay
holder sets or adjusts and the host's own at approval and cancellation; nothing accrues), all core
tables in no `rec_*` view, integers in the type's unit, no money. Triggers keep it: a request moves
out of `requested` once (two approvals at once apply once), what it asks never changes, an approved
one is never deleted, its days change only while it waits, and a type that refuses a balance below
zero has the approving entry refused by the database. Approval is one batch: the days' amounts, the
request, the balance entry, stage 45's `core_staff_away` row (kind `leave`, `leave_request` naming
it, so the `unavailable` warning, eligibility and the notice hold unchanged), and the person taken
off each covered shift that has not started, by the record write `staffing.assign` makes, each
offered to everyone eligible as `staffing.offer` makes (each take-off guarded on the person still
holding the shift at commit; eligibility read set-based for all of them, `eligibleForShifts`, and
every offer notice one statement; at most 40 shifts an approval, 670 queries at that size with 400
people told); the rosterers
get the list of what was offered and what nobody could be. Cancelling approved leave removes the row
and reverses the entry, and puts nobody back; the request's trigger moves it to `cancelled` only
once both are done, so a stale cancel fails whole. `staffing.back` refuses a request's row;
`staffing.away` makes no new kind `leave` once a type exists; `user.deactivate` cancels a leaver's
waiting requests and marks an entry they left open finish missing. Approvers are the rosterers, never for their own request (an admin may when nobody
else can); types and balances are a pay holder's. Every leave tool is a person's at the screen,
never an assistant's or MCP's (saving a type: a person applies it); notes, reasons, amounts and
balances never reach the audit log, a notice or an error. Refused into a locked pay period; the
lock's own triggers over leave, and leave in the pay period's lines and export, are step 3's.

The roster's screens (step 7,
[ADR 0629](adr/0629-the-rosters-screens-role-clients-with-grants-and-the-roster-import.md)) are
Rostering's blocks over its headless entry, and ask the host what a screen needs through more
tool-only operations: `staffing.me` (whether the reader rosters or handles pay, so no block decides
it), `staffing.candidates` (who could be put on a shift, from the write's own dry run),
`staffing.people`, `staffing.patterns` and `staffing.setPattern` (a pattern's person from a date),
`staffing.follow` (back to the pattern) and `staffing.planCheck` (`cos rostering import`'s dry
run, the same clash check the writes and the reconcile make). `staffing.week` answers each day's
hours in the zone, so a clock-change week is drawn from the host's times.

**The staff calendar feed** (stage 45 step 5, [ADR 0628](adr/0628-the-staff-calendar-feed-and-the-shared-calendar-writer.md),
`packages/core/src/staffing/feed.ts`, `operations/staffing-feed.ts`,
`apps/app/src/server/http/staffing-feed.ts`, migration 0814): `GET /api/v1/staffing/feed/<token>.ics`,
served by cos-app before the HTTP surface (a calendar app cannot sign in). The
token (32 random bytes) is the credential: made by the person's own `staffing.feed.rotate` (Rostering's
`feedRotate`, `humanOnly`), shown once, kept only as its SHA-256 in `core_staff_feed` with the tool that
made it. A fetch answers while the account is active and may still call that tool, reading the
account's time claims from 14 days back to 120 days ahead (bounded, never the history); every other
token gets the surface's own 404. Deactivation and a role, pack role or grant change that takes the
tool away delete the row in their batch. Limited per address and per token; private, unindexed,
no Referer. The file is written by `packages/calendar-file` (its code in `packages/sdk/src/calendar-file.ts`, which the
typed client uses too), the zero-dependency iCalendar writer the
email gatekeeper's calendar file (ADR 0571) shares. A tool may declare `redactResult`: answer keys
never kept in the audit log, an approval or a stored idempotent reply.

**The customer calendar feed** (stage 62 step 1, [ADR 0890](adr/0890-the-customer-calendar-feed-and-the-shared-feed-module.md),
[ADR 0891](adr/0891-calendar-entry-packs-declare-what-a-customer-feed-shows.md),
`packages/core/src/customers/calendar-feed.ts`, `operations/me-calendar-feed.ts`,
`apps/app/src/server/http/customer-feed.ts`, migration 1350): `GET /api/v1/me/feed/<token>.ics`, the
staff feed's machine shared as one **feed module** (`packages/core/src/feeds/token.ts` for the token,
hash, lookup and window; `apps/app/src/server/http/calendar-feed.ts` for the limits, headers, the one
404 and the writer call), with its own token table (`core_customer_feed`) and bindings
(`CUSTOMER_FEED_RATE_LIMIT`, `CUSTOMER_FEED_ADDRESS_RATE_LIMIT`). Made only by the customer
(`me.calendarFeed.rotate`, `actors: ["human"]`, the address once, `redactResult`); revoked by them,
by staff (`customer.revokeCalendarFeed`), and in the batch of `customer.disable`,
`me.deleteAccount`, an erase or a merge that deletes the account. A fetch checks the account is
active and linked, then reads as that customer through the visibility seam every object a shipped,
active pack declares a **`calendarEntry`** on (start, end, title, place as paths, the live states;
checked by the SDK within a pack and by the host into another pack's objects: every field on the
way one the customer reads, and past the first field a title's or place's only what the related
object makes public or signedIn), their own records and a live dependant's (`ownReadSource`), in the
window, one statement per declaring object. Since step 2, Bookings declares it on
`bookings.booking` and Ticketing on `ticketing.ticket`, and the organisation's names setting
(`calendarNames` on `customer.settings.*`, `customers/settings.ts`, default on) is read on every
fetch: off, every title is "Booking at" the business.

**The customer's calendar** (stage 142, [ADR 2020](adr/2020-one-calendar-for-everything-booked.md),
`packages/core/src/customers/calendar.ts`, `operations/me-calendar.ts`): `me.calendar` answers the same
declared entries to the customer themselves, from one day to another (at most 62), with the feed's query
(`customers/calendar-entries.ts`), so the seam decides whose they are. It reads two more paths, `zone` and
`who`, and gives each state the word its pack declares (`says`), so it also holds waitlisted, unpaid and
past entries. Each names its kind and id, and its pack's account section. The logic of the month, the list
and the kept copy for no signal is `packages/client/src/calendar.ts`; the screens are the base blocks
`native-calendar` (the app gives it a page for each kind of entry, `openers`) and `web-calendar`. The host
lists the base sections `calendar` and `calendarLink` while an active shipped pack declares an entry.

**Checklists** (stage 45 step 4b, [ADR 0650](adr/0650-checklists-templates-runs-ticks-and-a-done-run-kept-unchanged.md),
`packages/core/src/checklists/`, `operations/checklist.ts`, migration 0815): a platform piece any
pack composes. Templates (`core_checklist`, `core_checklist_step`) are read by every staff account
and written with `checklists:write` (a grantable core permission; an AI's save waits for a person
who holds it); Settings → Your business → Checklists is their admin screen. A `checklist` field names an active
template; an object declares `checklists: { template, who, opens, closes, live, oversees?,
requiredFor?, onMissed? }` (shipped packs and
the org's own only), as Rostering's duty shift does through `duty.checklist`. Each live record with a
template gets one **run** (`core_checklist_run`), its steps copied as they were, made by the minute
cron's `checklist.due` a day before it opens (or by the first tick); the cron keeps an open run's
person and times with its record and closes it after its end and 2 hours' grace, as missed (the
rosterers told in one person-only notice) or cancelled. Ticks (`core_checklist_tick`) keep who
ticked and for whom: the record's person, or someone who rosters on their behalf with why. A done
run never changes: triggers refuse every change of it, its ticks and its corrections
(`core_checklist_note`) for every statement shape, and no host step writes what they refuse. The
tool-only operations (`checklist.forRecord`, `.tick`, `.complete`, `.correct`, `.runs`) answer only the
run's person and people who roster, at the screen, never an AI; the tables are in no `rec_*` view.
`staffing.week` gives everyone a shift's checklist name and its state only to its person and
rosterers. Notes and reasons are redacted from the audit log and never answered by a write.
**Who oversees** ([ADR 0861](adr/0861-who-oversees-a-checklist-and-a-move-that-needs-its-checklist-done.md),
`checklists/overseers.ts`): a declaration may name `oversees`, a restricted, grantable permission of
its pack; its holders and the admins then stand where "people who roster" stand above, for that
object's runs (reads, ticks for someone, corrections, `checklist.runs`, which checklist a record
carries, ending a started record, approvals, the missed notice). Without it, those who roster.
`requiredFor` names states the transition engine refuses until the record's run is done
(`assertChecklistDoneFor`, every writer and path, `checklist_not_done`); `onMissed` names the state
the cron moves a live record to, as the host, in the batch that closes its run missed.
**Checklists on their own** ([ADR 0651](adr/0651-checklists-on-their-own-a-schedule-a-run-a-day-and-who-may-do-it.md),
`checklists/days.ts`, `operations/checklist-days.ts`, migrations 0816 and 0817): a template may carry a
schedule (weekdays, a due time, who may do it: staff, a role or pack role, or a grant). Each due day
gets one run in the same table (`object_type` `checklist.day`, `record_id` `<template>:<date>`),
made by the same cron for the business's local day (`localDay`) and closed as missed when the day
ends (the managers, holders of `checklists:write`, told); it copies who may do it, which triggers
check on every tick and finish, on someone's behalf only by a manager; a tick only inside its day,
and missed only after it, by nobody (0817). A day's run is found by the date in its record. The tool-only
`checklist.today`, `.day`, `.dayTick`, `.dayDone` and `.days` serve the Daily checklists pack
(`packs/dailychecks`), whose tools are open to every staff account, pack roles included
(`anyStaff`), or held to `checklists:write` (`corePermission`, ADR 0652). Rostering's checklist
operations never see a day run.

**Journeys** (stage 53 step 3, [ADR 0800](adr/0800-journeys-as-a-host-primitive.md),
`packages/core/src/journeys/`, `operations/journey.ts`, migration 1170): messages the host sends on
its own to one Person at a time because of what they did or stopped doing, as a host primitive, not
automations and not a pack. A journey (`core_journey`, kind `service` or `promotional`, status
`draft`, `live`, `paused` or `archived`) has a working copy: one JSON document with its entry rule,
conditions, exits, re-entry rule, `includeBulk`, reply-to and steps (send, wait, branch, task,
end), written with `journeys:manage` (the assistant may draft it). A person with `journeys:publish`
publishes it as a version (`core_journey_version`) of the copy at the rev the editor showed
(`journey.preview` renders every message for a sample Person); an AI's publish is a request only a
person who holds the permission approves, never the adjudicator, reading every message's words in
the request; triggers refuse any change of a version and any version not made
from the reviewed copy. The words follow routine mail's rules (no typed link, address or phone
number; links only through `{site:/path}`; `{unsubscribe}` in every body); the reply-to is an
address a human admin allowed (`journey.settings.update`). Entries (`core_journey_entry`, one live
per Person per journey) are added by hand with `journey.enter` (up to 500, a `bulk-write`, minors
kept off promotional journeys; an AI's approved only by someone who holds `journeys:manage`) and
keep the standing of their cause; archiving is a person's; the step log keeps no words.
The four starter journeys are seeded as drafts. Nothing sends yet: the tick, the daily scan, exits
and the send decision through stage 30's routine messages are step 4. The tables are in no `rec_*`
view; erase and the Trash's purge delete a Person's entries and log.

**Birthday** (stage 53 step 7, [ADR 0803](adr/0803-a-birthday-as-day-and-month-on-person.md),
`packages/core/src/journeys/birthday.ts`, migration 1171): `core_person.birth_day` and
`birth_month`, day and month only, both or neither, in no `rec_*` view. Staff set it with
`person.setBirthday`, the member with `me.birthday.set` (and read it with `me.birthday.get`), both
customer operations `hostInternal` on the caller's own row; each change is recorded under
`birthday`, so its audit diff and value mark follow, and an AI may not change one the member gave.
A merge keeps the survivor's unless it has none; erase deletes it with the row. The birthday entry
rule (`birthdayPeople`) reads the People whose birthday is today in the business's zone (29
February kept on the 28th in other years) through one indexed statement per page of 500, for step
4's daily scan. My account's Your details blocks show it where the client holds `me.birthday.*`.

**Date of birth and ages** (stage 144, ADRs [2040](adr/2040-a-date-of-birth-and-who-is-a-child.md)
and [2041](adr/2041-ages-checked-wherever-someone-books-or-buys.md), `packages/core/src/ages/`,
migration 2240): `core_person_birth_date` holds a Person's full date, in no `rec_*` view. Staff read
and set it with `person.birthDate.*` (a person only) and lists with `person.ages` (today's whole
years); a customer gives it once with `me.birthDate.set`, for themselves or a dependant. It sets the
birthday's day and month. `core_person_child` says who is a child, by the date against the setting
`age_signing` (18, or 16), else by a live family link; `personFacts`, `visibility/guardians.ts` and
the agreement triggers all read it. An object declares `ages` (class type, one to one, plan, pass
type) and a record someone is on declares `agesOf`; `enforceAgesEntry` (beside `enforceEntry`) and
`enforceAgesPurchase` (beside `enforcePurchase`) check them for every caller, a class on its own day
and in its own zone. The setting `age_join_from` is the youngest age where a thing gives none. A
person on the staff may let one person past with `anyway` (`records/anyway.ts`), kept on the record.
`ages.adult` and `agesOf.adult` (stage 167, ADRs [2270](adr/2270-an-adult-with-a-child.md) and
[2271](adr/2271-the-adults-place-is-made-with-the-childs.md), `ages/adults.ts`) want an adult with
somebody under an age: `enforceAgesEntry` asks for one, counts the children each brings under the
limits' guard, and makes the adult's own record in the same batch where they need a place. The
business's settings are `adult_under`, `adult_most` and `adult_place`; `ages.adults` tells a screen
what is asked and who can come. `ages.tick` holds words to tick first
([ADR 2272](adr/2272-words-to-tick-and-people-who-watch.md)).

**Who can have it, proof and offers on memberships** (stage 170, ADRs
[2300](adr/2300-one-rule-for-who-can-have-something.md) to [2303](adr/2303-once-each-is-by-person.md),
migration 2500). An object declares `whoCan` (its fields that hold who it is for) and `joined` (having
one means someone has been here). `packages/core/src/who-can/` answers from `PersonFacts`, asked right
after ages where an order, a subscription or a pass starts; `person.whoFits` answers for a list. Proof
(`core_proof_kind`, `core_person_proof`, `packages/core/src/proof/`) is decided by a person with
`proof:check` and has a last day. `core_same_people` says which records are one person, for every rule
that counts. A membership's offer is a row beside its subscription (`core_subscription_deal`,
`subscriptions/deals.ts`): the host works out the price and asks the provider for it, and a daily sweep
works out again the ones that stand on a family, proof or a plan, after telling the payer
(`core_offer_mail`).

**When a pass starts, and make-ups** (stage 182, ADRs [2420](adr/2420-when-a-pass-starts.md) to
[2424](adr/2424-a-holder-that-pays-close-to-the-time.md), migration 2620). A holder with
`allowance.holds.starts` waits, with an empty `from`, until the first booking, the first visit or staff begin its
days (`packages/core/src/allowance/starts.ts`; at a door, `allowance/visits.ts`). A spender with
`allowance.spends.makeUp` gives a make-up, another holder of the same extension, in place of the use when
someone cancels in time (`allowance/make-ups.ts`); `allowance.makeUp` says beforehand what a cancel would give. A
refusal for something a pass does not cover names what on sale would (`allowance/covers.ts`).

**Needs** (stage 157, ADRs [2170](adr/2170-a-thing-says-what-it-needs-and-a-pack-says-what-can-be-needed.md)
and [2171](adr/2171-needs-are-asked-where-ages-are.md), `packages/core/src/needs/`). An object declares
`needs`, a document naming levels or skills somebody has first; another pack's object declares `needed` and
says which of its records mean a person has it. The host asks at the two moments ages are asked and right
after them (`enforceNeedsEntry`, `enforceNeedsPurchase`; `records/entry-asked.ts` decides whether a write
asks about somebody at all), and at the door (`door/needs.ts`, kept in `core_settings` by location, ADR
[2173](adr/2173-the-door-asks-for-the-same-needs.md)). `needs.choices` lists what can be needed and
`needs.check` says what some records need and who has it. What is needed is held out of the Trash
(`records/document-rules.ts`). `needs.via` asks for what a parent record needs too, as a ticket type does of
its event, and `needed.called` is something a pack asks for itself (ADR
[2350](adr/2350-what-an-event-needs-its-tickets-need.md)).

A free first one (stage 187, [ADR 2470](adr/2470-a-free-first-one-booked-by-the-host.md),
`packages/core/src/free-first/`): an object that is booked may declare `freeFirst`, and a visitor then books
one through `intake.firstOpen` and `intake.firstBook`, behind the intake door's checks. The host decides who has
had theirs, by person, under one lock. Something free on sale (`sellable.onceEvery`, `order.takeFree`,
[ADR 2471](adr/2471-something-free-taken-by-its-holder.md)) is taken by its signed-in holder with no order, and what
comes with a plan ([ADR 2474](adr/2474-what-comes-with-a-plan.md)) is given in the batch that starts the
membership; both are marked free, which keeps them out of what counts as joining.

`sellable.moves` ([ADR 0560](adr/0560-a-paid-line-moves-a-record-that-exists.md),
`packages/core/src/orders/moves.ts` and `refund-due.ts`) is a paid line that moves a record that
already exists: `order.startHeld` (a tool's only) makes the record in its `held` state (a drop-in
booking holding its place) and its order in one batch, as the host, after judging the caller's
input with the record's own create rules and guards, priced from a declared path or the
extension's setting; a guest's record (`guest`) has no Person until the verified payment matches
their address, and unpaid guest holds are capped per record (`holdCap`, migration 0690's guard) and
per address; the order's
move hook moves it to `paid` or `expired`; a record leaving `held` another way cancels its unpaid
order; entering a `refund` state with its order paid writes a refund owed
(`core_sellable_refund_due`, migration 0690), which the minute cron asks the payments gatekeeper
for, as `payments.refund`, approved only by a person with `orders:refund` (a rejected or expired
approval is reported to staff, never dropped).

Paying in the phone app (stage 171, ADRs [2310](adr/2310-the-app-sells-what-is-used-in-person.md) to
[2312](adr/2312-a-card-somebody-already-has-with-the-business.md), `packages/core/src/orders/in-app.ts`):
`sellable.usedIn` says what is used in person, and `order.startInApp`, `order.payInApp`,
`order.chargeSavedCard` and `subscription.startInApp` refuse the rest, one that says nothing included. A
room booking and a one to one are held by `order.startHeld` as a drop-in is, for the pack's own minutes
(`moves.hold`). At most one payment is open for an order: opening another, giving the order up
(`order.letGo`) and the minute's expiry each close what is open at the provider first, and one found paid
is waited for, 30 minutes at most. The card behind a member's own subscription can be charged once, for
the amount they were shown. The app's `native-pay` block and `createPayInAppHooks`
(`packages/client/src/pay-in-app.ts`) open the provider's page in the phone's browser sheet, then ask
`order.inAppState` how it went.

`sellable` ([ADR 0435](adr/0435-sellable-what-may-be-bought-and-what-a-paid-line-grants.md),
`packages/sdk/src/sellable.ts`, `packages/core/src/orders/sellable.ts` and `grants.ts`) is what
makes an object's records something an order line may point at: its price field and currency,
and optionally a sale window, a most per order and a deposit, all read from the record by the
host when the order starts (a line outside them is refused, and no order exists). It may also
declare what a paid line grants: one record of another of the extension's objects per unit,
which the order's move hook creates as the host when the order is first paid (`paid`, or
`part_paid` for a deposit), in that batch, with fields set from the line, the item and the order
and an unguessable code, and moves to its declared void state when the order is refunded in full
or cancelled after a deposit. `core_order_grant` (migration 0450) records each grant and keeps
codes unique. `sellable.finance` ([ADR 0792](adr/0792-sellable-finance-categories-and-how-a-sale-is-earned.md),
stage 52) only labels the object's sales for the finance reports: a category (a stable key and a
label) and how its money is earned (`at_sale`, `over_period` for a plan's paid period, `per_use`
for a grant that holds uses, `at_date` on a date field or a path to one). The field registry
carries it with its defaults filled (`other`, `at_sale`). Memberships, Ticketing, Courses and
Bookings declare it.

**The public scope** ([ADR 0438](adr/0438-the-public-scope.md),
`packages/core/src/visibility/public.ts`). An object may declare what the public may read:
`public: { read, when? }`, fields of the records meeting a condition on a state of the record or
of one record it points to. The seam limits rows and columns in the source itself, as for
customers; a record that does not meet it is not found. A customer reads it too, on an object
with no customer of its own. The public reach it only through a pack's tool, which calls the
tool-only `public.list` and `public.get`. `capacity.get` and `order.start` answer outsiders only
for records their scope shows them. On a publishable object the public's source is the object's
live view, so the public reads only published versions (below). `when` may list up to three
conditions that all hold, and a condition may be `via` alone: the record that relation points to
is one the public reads, a row of its object's public source meeting its own `when`, one step and
no chains (stage 37 step 5, [ADR 0689](adr/0689-the-shop-pack-and-public-reads-through-a-public-record.md)).
The Shop's variant is public while it is active and its item is published.

**The signed-in scope** ([ADR 0447](adr/0447-the-signed-in-scope.md)). `signedIn: { read, when? }`
has the public scope's shape and is read by every signed-in customer, never the public. Beside a
`customer` declaration it shares records (`WHERE <customer> = :me OR <when>`, fields only the
customer reads of their own empty on a shared row); alone it opens records to read. `my.list` and
`my.get` read it. A customer changes only their own records (`ownedSource`), and a relation their
write sets must point at a record they can see. `my.update` takes `from`.

**Private records** ([ADR 2030](adr/2030-records-only-their-customer-and-their-coach-read.md),
`packages/core/src/visibility/private.ts`). `customer.private` keeps some or all of an object's
records out of its `rec_x_*` view and in a second one, `own_x_*`, which `query.sql` refuses and only
the seam reads. So lists, search, dashboards, exports, automations and jobs never have them. Their
customer reads them, and a staff account that looks after that customer now, by the `team` of a live
record of the same pack, asked at every read (`looks-after.ts`); an admin has no other way in, and only a person reads them,
never an assistant or MCP client working for that account (`StaffPrincipal.person`).
Only their customer writes them, through the pack's tools; with `teamWrites`
([ADR 2320](adr/2320-a-private-record-their-coach-may-write.md)) the staff who look after them do too, never
held for approval, and with `adults` none is made for a child. A private file on an object whose every
record is private is opened by the record's readers alone and deleted with it. The audit log keeps their changes with no
values and shows them to no staff. Erasing the person deletes them. Merging two people moves them;
where a uniqueness rule allows one, the survivor's stays (`records/relations.ts`). With `customer.carers`
([ADR 2360](adr/2360-a-private-record-sent-to-someone-who-may-answer.md)) a record is sent to somebody:
`named` user fields narrow its staff reader to the account they name, and `write` lists what that person may
change (a reply). Their change is audited with no values and raises nothing else (`pipeline.ts`). A private
file on a record that is always private is opened by whoever reads the record (`photos/store.ts`). With
`customer.adults` none is made for someone under 18, by the host's one answer to who is a child; a pack's
tool, or a shipped pack's automation, asks `record.adultMayKeep` before it offers one
(`operations/record-private.ts`).

**Through their own records** ([ADR 0439](adr/0439-what-a-customer-reads-through-their-own-records.md),
`packages/core/src/visibility/via.ts`). `customerVia: { from, field, read }` on an object: a
customer reads the fields in `read` of the records one of their own records of `from` (an object
of the same extension that declares a customer) points to through `field`, whatever their state
(a ticket's event after it ended): `WHERE id IN (SELECT <field> FROM rec_<from> WHERE <customer> =
:me)`. Beside `public` or `signedIn` the customer reads both, a column only one lists empty on the
other's records. `my.list` and `my.get` read it. Buying reads `buyableSource`, the scope without
it: reading is not buying. **`readWith`** (ADR 0402 amended 2026-12-22, issue #909): a field one
extension adds to another's object (`fields`) names that object's `signedIn` or `customerVia` it
is read with, and the registry (`buildRegistry`, `packages/core/src/extensions/schema.ts`) adds it
to that declaration's `read`, so it is read on exactly the records the declaration opens. A
`signedIn` may have an empty `read`, a record's identity alone, for such fields to join (Bookings'
weekly class, which Programs' session number joins). A runtime extension cannot declare it
(`outside_audience`). The seam also adds `currency` (the deployment's) beside a sellable
object's records, and `me.get` returns the account's verified sign-in address (`signInEmail`).

**What people make for each other** ([ADR 2090](adr/2090-records-people-make-for-each-other.md),
`packages/core/src/visibility/circle.ts`). `circle: { role, … }` on an extension's objects makes
them one circle: a `post`, its `reply` objects, and the `report`, `block`, `pause`, `group` and
`member` records that decide who reads it. A customer reads another's post only while they take part
(a live plan or pass where the business asks for one, and no child by `isMinor`), the business has
it on or the post is its own, it is for everyone or a group they are in, neither blocked the other,
they did not report it, and its open reports are under the business's number. A reply follows its
post. The maker's column is empty for everyone else; the host copies a first name and last initial.
Taking part needs reads, so `readyCircle` works it out first, and a source built without it holds
the caller's own records only. `circle.standing` and `circle.replies` answer a pack's tools. The
Community pack is the one circle so far. A post may have a time it shows `from`, and photo fields a
business can switch off ([ADR 2161](adr/2161-one-feed-read-where-it-is-kept.md)).

**People shown to each other** ([ADR 2160](adr/2160-people-choose-to-be-shown-to-each-other.md),
`packages/core/src/visibility/shown.ts`). A circle's `pause` part names in `shows` where a person says
yes to being seen: class lists, challenge boards, shout-outs. Each starts off and only the person sets
it (`records/authored.ts`). `circle.going` joins it with who holds a place on a record whose object
names a `capacity.going`, while it is still to end: how many said yes, and five of them by picture and
short name, to someone who holds a place or could book. `circle.pictures` gives the makers' pictures beside posts.
Never a child, nor anybody to one, and never someone blocked. `photo.open` opens a picture only
where its person is shown to the caller.

A group may chat ([ADR 2190](adr/2190-a-groups-people-chat.md)): its `message` records follow a post's
rules, and only their writer empties one. A child is never a member: their parent is, for them
([ADR 2191](adr/2191-a-childs-place-in-a-chat-is-their-parents.md)). `circle.tell` alerts whoever may
read a message, asking for each person what their own app would ask
([ADR 2192](adr/2192-alerts-for-a-chat.md)).

**A person's own chats** ([ADR 2193](adr/2193-a-persons-chat-with-the-business-is-in-the-inbox.md),
[ADR 2194](adr/2194-a-private-chat-lasts-while-they-look-after-you.md), `packages/core/src/chat/`,
migration 2390). `core_conversation.kind` is `inbox`, `app` (a person's one chat with the business,
answered in the inbox) or `direct` (private, with one staff account). A `direct` chat's messages are
`private_to` that account and linked to nothing, held by two triggers, so views, search, embeddings
and summaries leave them out. Only the `chat.*` operations read one: a person only, never MCP, and
only while the account looks after the person now. `chat.open` lets an admin read one for a day, for a
reason both people see.

**Counting what people did** ([ADR 2440](adr/2440-counting-what-people-did.md),
`packages/core/src/visibility/tally.ts`). A record that says its person did something declares
`counted` (an attended booking, a done session, a test's result); one that puts a person in something
with dates and a target declares `tally` (a place in a challenge). Neither names the other, and the
host joins them in one read each time: no count is stored. `tally.mine` tells a customer their own,
`tally.board` tells those in it who said yes ([ADR 2441](adr/2441-who-is-on-a-challenges-board.md)),
and `tally.list` tells staff everybody's, each from a pack's tool only. Days run in the business's
time zone.

**For a dependant** ([ADR 0540](adr/0540-the-family-link.md), `packages/core/src/visibility/guardians.ts`,
`core_person_link`, migration 0650). Staff with `people:link`, a person only (`person.link.add`,
`person.link.end`), link a guardian (a parent) to a dependant (a child). On an object whose
`customer` declares `guardians: { write?, madeBy? }` a customer's scope is `WHERE <customer> = :me
OR <customer> IN (<the live dependants of :me>)`, read in the statement, so every read through
`visibleSource` (and `customerVia` from such an object) sees it; with `write`, `ownedSource` does
too, and `my.create` takes `forPersonId` (a live dependant, or not found as a Person that does not
exist). A write for a dependant carries a guard in its own batch (`core_person_link_guard`): a link
ended before it commits fails it. `madeBy` is set by the host to who made the record. `me.family`
answers the caller's own links. The database refuses a two-way link. A merge re-points links
(ending one that would be a duplicate or two-way) and, when either Person has a live link, waits
for a person's approval from any other actor; an erase deletes them and says which children have
no guardian left.

**Parents and children** (stage 163, ADRs [2230](adr/2230-a-parent-adds-their-own-child.md) to
[2234](adr/2234-turning-18-ends-a-parents-access.md), `packages/core/src/family/`, migration 2430,
breaking). A parent adds a child, takes them off and gives them a sign-in with `me.family.*`; what
staff must look at first is a `core_family_request`, answered with `family.*`. `family/held-by.ts`
decides whose a purchase may be, and the batch carries the link's guard. `family/signed.ts` is the one
check that a parent has signed (`core_guardian_signing`, off by default), after ages and before
agreements. A link gives nothing from the dependant's 18th birthday unless `kept_at` is set: the seam
and the write guard read the day itself (`core_person_link_open`), so no job has to run on time. The
minute step (`family/sweep.ts`) tells families before a child is too old for a plan or turns 18, sets
up what `core_age_step` says was told, and sends the emails in `core_family_mail`. The settings are
`family_parents_add`, `family_parent_signs`, `family_too_old`, `family_tell_weeks` and
`family_sign_in_from`, in `ages/settings.ts`.

**A person's code** ([ADR 0783](adr/0783-a-persons-code-the-rotating-app-code-cards-and-the-pin.md),
`packages/core/src/people-codes/`, migration 1135). What identifies a Person at a check-in tablet
(stage 51): `core_person_code` holds **app codes** (a TOTP secret, sealed with AES-GCM, tied by a
foreign key to one sign-in, `core_device_session` or `core_customer_session`, so it ends with it;
one per live dependant on a guardian's sign-in) and **cards** (the HMAC of a fixed code, issued and
revoked by staff with `people:cards`, `actors: ["human"]`). `core_person_pin` holds a PIN's PBKDF2
hash. The keys are derived from `BETTER_AUTH_SECRET` by HKDF and reach handlers as
`ctx.personCodes` (on a customer's call, `hostInternal` core operations only). `me.code` answers
the caller's code and their dependants' (a native app also gets the secret, to make it offline),
`me.pin.set`/`clear` their PIN. `identifyPerson` is host code for a device tool, not an operation:
an app code's current or previous 30-second step, a live card, or exactly one Person by name key
and PIN; every miss answers `not_found`; per-device lock-outs (`core_identify_lockout`) and ten
wrong PINs a day per Person are written at once. Erase deletes codes, cards and PIN; merge moves
cards and keeps the survivor's PIN. `people:cards` is the one core permission a fixed-role account
may be granted (`FIXED_ROLE_CORE_GRANTS`, ADR 0600 amended).

**Time zones** ([ADR 0460](adr/0460-time-zones-on-records.md)). A `timezone` field type (an IANA
name the runtime knows; the deployment's zone when left empty on create), and date-relative
triggers that count days in a record's own zone (`zoneField`), scanned hourly by cos-runner's cron.
The organisation's own zone (`org_timezone`, UTC when none was chosen) is read alone by
`settings.timezone` (`{ timezone, chosen }`), open to every staff account, a pack role's included,
and to customers ([ADR 0402](adr/0402-staff-and-customers.md), amended 2026-12-22): the business's
day for whoever asks (the Programs pack's tools count "today" in it for staff, coaches, members and
the wall screens). `settings.get` stays staff only. `settings.memberApp` (`{ mode, offered }`) is
the other setting customers read: whether the member's phone app is light or dark
([ADR 2011](adr/2011-light-or-dark-is-the-gyms-choice.md)).
A `country` field type and the checked `region` and `postcode` formats of a text field
([ADR 0023, note of 2026-12-01](adr/0023-extension-contract.md)): codes and formats are checked in
the host (`packages/core/src/fields/places.ts`), the business's country fills an empty country on
create, and the admin picks zones, countries and states with the shared place pickers
(`packages/ui/src/components/place-inputs.tsx`).

**The document field** ([ADR 0445](adr/0445-the-document-field.md),
`packages/sdk/src/document.ts`). A field type whose value is one JSON document checked against a
schema the field declares (objects, lists, text, numbers, choices, refs, tagged unions, named
definitions), in the field type's own validation, so for every actor, the import and the dry run;
a fault is refused with its path, a size limit is checked first, refs must name live records.
Declared paths are read-only columns of the `rec_*` view. `private` object nodes are removed at the
seam from what customers and the public read, and `holders` nodes (or keys) from what they read
without access to the record (stage 42, ADR 0477).
A field's `rules` ([ADR 1340](adr/1340-rules-on-a-documents-content-and-refs-that-refuse-a-delete.md),
`packages/sdk/src/document-rules.ts`, `packages/core/src/records/document-rules.ts`) are checks of
its content the host runs itself: each over every value of one of the schema's definitions, a key
that must be absent or a list that must not be empty, on every create and update that writes the
document or the field its `when` names, or only at `record.publish` and `record.schedulePublish`
(which check every rule). A refusal is `invalid_input` with `reason: "document_rule"`, the rule and
the path. A `ref` with `refuseDelete` keeps the record it names out of the Trash while a live
working copy names it, or a published version still in use does: a live record's current version,
or one a live record its object's `publishable.pinnedBy` declares still runs (ADR 1340 amended
2026-12-22; Programs' assignments). `record.delete` names the records, by a text search of the
documents and versions then confirmed against the schema; an object's `replacedBy` relation names what takes a deleted
record's place, and `record.restoreVersion` writes it where a version names the deleted record.

**Rich text and slugs** ([ADR 0440](adr/0440-rich-text-is-data.md),
[ADR 0442](adr/0442-what-the-public-reads-of-content.md), `packages/sdk/src/rich-text.ts`,
`packages/core/src/records/slug.ts`). `richText` is a document field with the platform's one
schema, `RICH_TEXT_SCHEMA`: blocks (paragraph, heading, list, quote, image, divider, embed,
callout, button) of inline runs (text with bold, italic, code and a link; a line break). Text nodes
are `noMarkup` (no tag, comment or character reference) and links are checked by scheme
(`href: "web" | "link"`), so no HTML or script is stored by any actor. A picture names a `media`
record, which stage 28's step 4 adds. `slug` is a field type: unique among an object's live records
by a partial unique index the reconciler makes on its own table, made from the title when left
empty, its old value kept in `core_slug_redirect` when a published record's slug changes.

**The question schema** (stage 29, step 1, `packages/sdk/src/questions.ts`). A form's questions are
a document field with the platform's one schema, `QUESTIONS_SCHEMA`: `{ items }`, at most 60, told
apart by `kind` (text, email, phone, number, choice, date, rating, yesNo, consent, heading,
paragraph), unique by `key`. Labels are `noMarkup` and a paragraph is rich text's inline runs.
`checkQuestions` adds what the schema cannot say: camelCase keys, a `showIf` that names an earlier
choice or yes/no with no `showIf` of its own and one of its values, a `map` to the Person (name,
email, phone, each from the matching kind) or to a field the destination's intake lists, each
filled once, none on an anonymous form, and no required marketing consent. `checkAnswers` checks
`{ [key]: value }` against one version (types, required when shown, lengths, at most 3 links in a
text, 20 KB in all, nothing for a hidden or unknown question) and gives the answers document a
submission stores (`ANSWERS_SCHEMA`, private: no customer or public read). Its faults carry the
question's key and a fault code, never the value. The record operations run `checkQuestions` on
every create and update of an object declaring `intake` as a form, and `intake.submit` runs
`checkAnswers` (below).

**The public-write door** (stage 29, step 2, [ADR 0720](adr/0720-the-intake-door-one-public-write.md)
to [0722](adr/0722-abuse-checks-turnstile-honeypot-fill-time-caps.md) and
[0725](adr/0725-anonymous-submissions.md), `packages/sdk/src/intake.ts`,
`packages/core/src/intake/`). The one reviewed way the public creates a record that is not a
purchase. A shipped pack declares `intake` in a role per object: a `form` (publishable, its
questions in its published content, who may answer, the states it is open in, and optionally
anonymous, a destination, dates, a daily cap and who is told), its `submission` (the form, the
version answered, the answers, the Person, the certainty, a spam state; never readable outside the
org) and a `destination` another pack offers (its Person, the fields a form may fill, a source set
to `website`). Two core operations, `toolOnly` and `hostInternal`, open to staff, customers and the
public and reached only from the form's own pack's tool: `intake.open` (the form as the caller may
answer it, and for the public a shown-time token) and `intake.submit`. The door finds a form only
while it is published, open, within its dates and open to the caller (else not found), verifies a
visitor's Turnstile token with cos-runner's env-only `TURNSTILE_SECRET_KEY` (none set: no public
answers, admins told), answers success and stores nothing for a filled honeypot or a form sent
under 3 seconds after it was shown, caps 200 an hour per deployment and the form's own per 24
hours ("try later", admins told once), checks the answers against the version, keeps a sixth from
one mailbox to one form in 24 hours as spam, and then writes in one batch, as the host's change:
the submitter's Person by the shared address matcher (`personForAddress`, also `resolveBuyer`'s;
certainty `account`, `staff` or `address`; only empty fields filled), the submission, a destination
record (named after the form where nothing names it; a job is the first, `jobs.job`,
[ADR 1860](adr/1860-a-booking-form-makes-a-job.md)) and the notice to staff. Only the door creates a submission, and its form, version, answers,
certainty, via and rating are the host's alone on every path; who may answer, anonymity and the
destination are read from the published version, as the questions are. An anonymous form keeps no Person, and the call forgets the
customer (`ctx.anonymise`): no account or session in its audit row, marks or events. No client
address, user agent or fingerprint is stored. A form object with `publishable.slug` is
also opened by its address (`intake.open { slug }`, step 3), or an old address of it that a slug
change kept as a redirect, and a form that does not take the caller's answers is not found by it,
naming the address and never the id. A form may name a number
setting of its pack, one a person approves, as the deployment's hourly cap (`hourlyCap`); a
submission may name a boolean the host sets when a `marketing` consent line was answered yes
(`marketing`), host-only as its other evidence. The Forms pack (`packs/forms`, step 3,
[ADR 0726](adr/0726-the-forms-pack-forms-submissions-and-who-reads-them.md)) is the first to
declare it: a form with no public scope (the public reads it only through `intake.open`), a
submission inbox (new, in hand, done, spam) read only by staff accounts, with no pack role reaching
either.

**Personal links and the receipt** (stage 29, step 5, [ADR 0723](adr/0723-personal-links-used-once.md)
and [ADR 0724](adr/0724-the-receipt-and-the-form-link-slot.md), `packages/core/src/intake/links.ts`,
migration 1010). A personal link is a host row (`core_intake_link`: one Person, one form, optionally
the record it is about, an expiry, when it was used) with one token per email that carries it, of
which only the SHA-256 is kept (`core_intake_link_token`): 32 random bytes, no signing key, as the
stop link's. Only routine mail's **form-link slot** (`{ formLink: { object, setting, days, once } }`,
a `links` form) makes one, for the record's own Person: never to a child's own address (their
guardians get it), not again about the same record, not within the slot's `once` days (kept by the
insert trigger), and none for an email the register stops. Preparing plans it; the link and the
email's token are made only when `claimRoutineMail` sends the email on its own (still routine after
the caps, under a policy that sends routine email without review), and the token goes only into
the words handed to the gatekeeper, never a row, an approval or a pending action; an email with a
link that would wait for a person is kept failed, and a link whose email did not go is withdrawn.
The link is on the business's site (`/form?t=`), so the email gatekeeper's rule holds unchanged.
`intake.open` and `intake.submit` take the token (`link`, from anyone holding it: no Turnstile
token or shown time) or, for a signed-in customer whose link (or whose live dependant's) it is,
its id (`linkId`, from "Needs your attention", kind `form_to_fill`, through Forms' customer-only
tools). A child's link fills none of the child's fields.
The answers are the link's Person's (certainty `link`), to that form only, tied to the record in the
submission's host-only `about` and `aboutObject`; the answers' batch uses the link by its id and
migration 1010's trigger fails it when it is already used or expired, so of two racing answers one
commits. Every refusal is one answer; opening a link uses nothing; `link` is redacted from the audit
log. Erase deletes links with their Person (the cascade); merge moves them to the survivor. A
routine kind declaring `receipt: true` (about an intake submission, the form's fields and the
business's name from Settings → Your business → Messages only) goes to whoever sent the answers: their sign-in
address, whoever answered the link (`used_by`: the token's recipient or the signed-in customer),
or the address they typed, which may carry the public's mark (the amendment to ADR 0590); never for
staff's answers, spam or an anonymous form; the fourth in a day to one mailbox is kept
`over_limit`, and receipts have the organisation's daily cap of their own (`receiptDailyCap`,
200), outside the routine email cap. Forms declares
`forms.receipt`; Bookings declares `bookings.feedback` with the slot and its automation.

**The form page and the form blocks** (stage 29, step 4, [ADR 0728](adr/0728-the-form-page-and-the-form-blocks.md),
`packs/forms/client` (the page is `page.ts`), `apps/app/src/server/http/form-page.ts`). The Forms
pack's page draws a form as plain HTML on the server, with every question kind, and posts to its
own address, so it works with no JavaScript: `/f/<slug>` for a link or a QR code, and `/form?t=`
where a personal link's email opens. Its calls are the typed client's (`x.forms.form`,
`x.forms.submit`) over the client-app binding's door, in-process: a customer by their verified
cookie or the public, never staff, each send with the page's Idempotency-Key. cos-app serves both
paths on its own address and over the `ClientApp` binding, and the
client template's `formPageRoute` forwards them from the business's site with the customer's cookie
and the form's fields only, and every call names the visitor's address (ADR 0940). A send is
taken only from the page's own origin (`Sec-Fetch-Site: same-origin`, else its own or a `null`
Origin), and a redraw keeps the first shown time. Every page is never cached or framed, sends no
referrer and sets no cookie; a personal link's loads nothing from anywhere else (no Turnstile: the host skips it for a
link), takes the token out of the address bar once loaded, and opening it uses nothing. The spam
checks travel with the send: the honeypot field, the host's shown-time token, and a public form's
Turnstile widget (cos-app's optional `TURNSTILE_SITE_KEY`). The blocks, `forms-form` (web) and
`forms-native-form` (native), render every question kind from the same headless entry, by address,
by a link's token, or by a signed-in member's link id from Needs your attention (`linkedForm`,
`submitLinked`); the app passes its own Turnstile widget, where its pictures are served from
(`mediaUrl`) and, for a form whose `nextStep` is on, what to draw under the thank-you (`next`:
another pack's block with that pack's hooks, so Forms depends on none). `media.serve` gives the
public a form's picture only while the form is published and open to anyone. Page and blocks check the answers first
with the SDK's `checkAnswers` (exported alone as `@composable-os/sdk/questions`) and show the
host's answer.

**`publishable`** ([ADR 0446](adr/0446-publishable-without-its-public-half.md),
[ADR 0441](adr/0441-publishable-states-schedules-and-versions.md),
`packages/core/src/operations/record-versions.ts`, `packages/core/src/records/publish.ts`).
`publishable: { content, slug?, date? }`: the record is the working copy; `record.publish`
(`records:publish`, admins by default; an AI actor's call is always queued for a person holding
`records:publish`, `alwaysReview`, ADR 0480, and refused on approval if the working copy changed
since) snapshots the content
fields as the next version in `core_publish_version` (migration 0470; who approved and, for a
request, who asked and how, migration 0520) and makes it current;
`record.schedulePublish` takes the snapshot now and the minute cron (cos-runner,
`record.publishDue` through the pipeline) makes it current at the set time
(`core_publish_schedule`, migration 0460); `record.unpublish` leaves no version current and keeps
them all; `record.versions`, `record.version`, `record.compareVersions` and
`record.restoreVersion` read, compare and restore. Records get read-only `publishedVersion`,
`publishedAt`, `publishState` (draft, scheduled, published, unpublished: read from the versions
and the schedule, never stored) and `publishAt`. `record.createMany` writes up to 50 records of
one object in one batch, at 4 statements a record for an object with states (ADR 0448).
`publishIn` ([ADR 0810](adr/0810-publishable-with-an-author.md)) names the states a record may
be published in: a publish (or a scheduled one coming due) outside them is refused or dropped,
and a write that moves the record out of them unpublishes it in its own batch; a publish whose
record moved out after it was read fails at commit (a guard in its batch, `moved_meanwhile`).

**Publishable with an author** ([ADR 0810](adr/0810-publishable-with-an-author.md),
`packages/core/src/records/authored.ts`). A publishable object may declare a `customer`, its
**author** (a review's writer), and `public` beside it: the author reads and writes their working
copy through the customer scope; the public, and anyone reading as the public (`content.list`),
read only the published version. Such an object has no slug, so it is listed only (`content.get`
is not found), and its `public.read` never lists the author. The author's fields
(`customer.write` but the state field) are refused to every staff-side caller (people, the
assistant, MCP, automations, the extension's own code) in the record code every write goes
through (`prepareValues`: record.create, record.update, record.createMany, import, restoring a
version) and
shown read-only in `schema.objects`; the author (through the seam) and platform code writing as
the host pass. Whose it is (the customer field) is refused to them too; the seam sets it, a
person merge moves it. Once the record is in a final state (a withdrawn review) the author's
fields are not written again, by the author either. `public.read` lists no field the author
writes but as content. Staff still publish, unpublish and move its states.

**What the public reads of content** ([ADR 0442](adr/0442-what-the-public-reads-of-content.md),
[ADR 0443](adr/0443-preview-links.md), `packages/core/src/operations/content.ts`). A publishable
object that declares `public` gets a live view (`pub_x_<ext>_<object>`): one row per live record
with a current version, its content columns that version's values, its other own columns the
record's (its slug, a state `when` tests). The public scope's source is that view, so a draft, an
unpublished record and a deleted one are not in it. `content.get { object, slug }` (a record, or a
`redirect` for an old slug; an object without a slug is listed only, ADR 0810), `content.list` and
`content.preview` (with a preview link's token,
the working copy's declared fields) are open to the public, read as the public whoever calls, and
give one not-found for everything they do not show. Their answers are cached in the Worker's cache
keyed by the object's generation (`core_content_generation`), which every committed change to a
record of the object bumps in its own batch (`content/cache.ts`).

**Search over published words** (stage 38, [ADR 0700](adr/0700-the-published-text-index-and-content-search.md),
`packages/core/src/content/published-text.ts`). The published-text index (`core_published_text`
and its FTS5 table, migration 0970) holds each current version's words, one row per section of a
rich text field (split at its headings, each with its anchor: `headingAnchors` in
`@composable-os/sdk/rich-text`, which both content renderers use for the heading's `id` and
`nativeID`), for the content fields the public reads of objects the public reads. It is written in
the publish batch (`publishWrites`: two statements whatever the length, the sections as one JSON
parameter) and cleared in the unpublish one; erase remakes it from a scrubbed version; the minute
cron's `content.reindex` catches it up when a declaration changes and fills it for what was
published before it. `content.search { object, q, cursor? }` (public, customer and staff, read as
the public, cached by the generation) matches every word as a prefix, keeps the best section of
each record, reads the records through the public's seam, and answers slug, title, section
(field, heading, anchor) and a snippet as plain and matching segments.

**Staff read** (stage 38, [ADR 0701](adr/0701-staff-read-of-published-versions-and-its-reach-for-pack-roles.md),
`packages/core/src/visibility/staff-read.ts`). A publishable object may declare `staffRead: true`:
every staff account then reads its current published version, never the working copy, through
`content.staffGet { object, id | slug }` and `content.staffList` (the live view's content fields and
slug, with the version and when it was published; a draft or an unpublished record is not found),
and a staff caller's `content.search` on it matches every text content field (the index holds them
beside what the public reads; a public search still matches only the public's fields). Every pack
role reaches the three (`PACK_ROLE_STAFF_READS`), allowed only on a `staffRead` object, so a cleaner
reads published procedures and nothing else new. The public and customers never reach them.

**Read and understood** (stage 38, [ADR 0702](adr/0702-acknowledgements-read-again-and-a-confirmation-nobody-changes.md),
`packages/core/src/records/acknowledge.ts`, `packages/core/src/operations/ack.ts`). A publishable
object may declare `acknowledge: { who, manage }`: `who` a "must read" document field
(`MUST_READ_SCHEMA`: everyone, or staff roles, pack roles and granted pack permissions), `manage`
a restricted, grantable pack permission. Each version keeps its publisher's choice, read again or
small fix (`read_again`, migration 0971; the first always asks; `record.publish` and
`record.schedulePublish` take `readAgain`, an AI's request carries a suggestion and
`approval.approve`/`approval.decide` take the approver's choice). `ack.confirm` writes a row of
`core_publish_ack` (the person's own, the current version only, once; triggers refuse anything
else and every update and delete); `ack.mine` lists what is to read and what was confirmed; both
reach every pack role (`PACK_ROLE_OWN`). `ack.status` and `ack.overview` are for a person who is an
admin or holds the object's `manage` grant, called by the person or through a person-only tool of
the shipped pack that owns the object (ADR 0706). Who must read, and the fields `managed` names, are
a person's to change, and once a record is published a manager's. The confirmations are in no
`rec_*` view. The declaration's `owner` and `notices` (ADR 0706,
`packages/core/src/records/acknowledge-notices.ts`) are the pack's words for notices the host
sends, each the person's only (`human_only`, never in an AI's list or the digest): a version
that asks tells exactly who must read it, in the publish batch; `ack.due`, the minute cron's host
step once a local day and bounded (at most 300 notices a run, carried on at the next tick), asks
anyone never told, reminds who still has one to read, tells each owner who manages (else the
admins) weekly who has not, and welcomes new accounts, each keyed so it is sent once. Titles are the
published version's.

**The Knowledge pack** (stage 38 step 5, [ADR 0706](adr/0706-the-knowledge-pack.md),
`packs/knowledge`). Procedures (`knowledge.procedure`: publishable, `staffRead`, acknowledged,
never public; its review period `managed`, its next review a formula over `publishedAt`, which a
date-relative automation reminds the owner on) in sections, and help pages
(`knowledge.helppage`, public as published) in help topics. Its tools compose `ack.*`,
`public.list` and the record writes; it adds no rule. A formula of a publishable object's own
fields may read `publishedAt` and `publishedVersion`, and a date-relative trigger may name a date
formula. Its blocks (step 6, [ADR 0708](adr/0708-the-knowledge-packs-blocks-and-screens.md)): the
help centre for a site and an app (search through `content.search` asked for help pages, the
topics with their pages, a page), and for staff the procedures with the reader and its confirm
(the version on screen, drawn only when the host's list says it is the person's to confirm), To
read, and Read status (web only); rich text through Content's renderers, which `cos add` brings
whatever packs are listed because they call no operation. Its admin screens are Procedures, To
read (every staff account, pack roles included), the reader as a record screen on a procedure,
and Read status (`readStatus`). `publishable.staffNames` gives a staff reader the id, title and declared order of a
related record of the same pack with each published record (`names`: a procedure's section), and
`content.staffGet` says whether the caller is served its pictures (`pictures`), so a coach's
screens ask for nothing the host refuses.

**The Levels pack** (stage 147, [ADR 2070](adr/2070-levels-and-skills-are-one-list.md),
`packs/levels`). Sets of levels in order, or of one skill (`levels.set`, `levels.level`,
`levels.skill`), and what each person reached (`levels.standing`, `levels.done`), made or undone and
never rewritten. It requires no pack; its part `classes`, on beside Bookings, counts attended marks
live. Its screens use three things the platform gained for it: a screen on another pack's record
(ADR 2071), a condition on what a guardian reads (`guardians.when`, ADR 2072) and a set-up list that
opens its own screen (ADR 2073). `x.levels.holds` answers whether a person has a level or skill
today. Beside Ticketing its part `gradings` makes an event a grading (stage 175, ADR
[2352](adr/2352-a-grading-is-an-event-the-levels-pack-knows.md)): `levels.grading` for the event,
`levels.invitation`, which an invited-only event needs, and `levels.result`, a pass or not yet, whose pass
gives the level through the one function Move up uses. People are told by routine mail two minutes after, if
it still stands.

**A certificate** (stage 175, ADR [2351](adr/2351-a-certificate-is-read-from-its-record.md)). An object
declares `certificate` (`packages/sdk/src/certificate.ts`), and `record.certificate` reads what it says from
the record and the Person each time, through the visibility seam. The app draws it as a PDF
(`packages/pdf/src/certificate.ts`, `/api/v1/certificates/<object>/<id>.pdf`). Nothing is stored.

**The Equipment pack** (stage 59 step 3, [ADR 0862](adr/0862-the-equipment-pack.md),
`packs/equipment`). Items (`equipment.item`: a tag `unique` and folded among items in or out
of service, a supplier Organisation, cost and warranty) and the faults staff report on them
(`equipment.fault`, one open fault per report key, none on a retired item). An item is in service,
out of service or retired, and each move is one only the pack's tools make (ADR 0513): `takeOut`
and `reportFault` for anyone with `equipment:report` (a coach or cleaner by grant), an AI's call
waiting for a person (`personApproves`); `putBack` a manager's own act (`equipment:manage`,
restricted, `humanOnly`); `retire` a manager's. A fault is triaged by a manager through `triage`,
each close with why; `reportFaultOnly` reports without taking anything out, which the assistant
may do. Why an item is out and a fault's severity and words are read-only but to the tools
(`correctOutReason`, `correctFault` for a manager), and the Trash is held to the moves (ADR 0863).
The register is one `query.sql` statement whatever its size. It adds no rule. Step 5 opens it to
signed-in members (reviewed, ADR 0402): every signed-in member reads the items listed for them
(`signedIn`: name, category, place, state, since; `listForMembers` changed after the item is added
only by a manager's `setListed`), so the Out of order list is `my.list` of the listed items out of
service; a member reports a fault on a listed item with `reportFaultAsMember` (over `my.create`,
the host setting the reporter, one open report per member per item by its key) and reads their
own reports (`customer` on the fault); the pack's automation tells the keeper, or the admins. A
read-only field a customer's tool lists in its `customerFields` is that extension's own to set when
the tool makes the record through the seam (never on a change), a read-only customer field is the
seam's, and a customer declaration's `read` may name the record's own `createdAt` and `updatedAt`.

**The Jobs pack** (stage 39 step 5, [ADR 0756](adr/0756-the-jobs-pack.md), `packs/jobs`). A job
(`jobs.job`) on `stages` (seeded Trades and Projects pipelines), whose Accepted, Signed off and
Invoiced stages need host facts (`acceptedAt`, `signedOffAt`, `invoicedAt`, ADR 0750; the office
records an acceptance with `recordAcceptance`, `humanOnly`); sites; visit types (with a checklist);
visits (`states` whose every move is a tool's); crew places (`jobs.assignment`: `staffed` with
`timesFrom: "visit"`, ADR 0751, `private`, following the visit's cancel, one live place a person a
visit); lines (estimate, variation, material, labour) whose words and numbers are read-only and
written only when a line is made (`editLine` replaces a draft), approved, voided and billed only by
tools or the host, a variation's lines following it; variations decided by the office on the
customer's word (`humanOnly`); rates. The `jobs.crew` role reaches jobs, visits and crew places
through `mine` (ADR 0755) and reads sites only through `myVisits` and `myJob`; of a reached job's
People, the customer's and the tenant's name and primary phone only (`contacts`, `record.contacts`;
the owner, 2026-12-10). Booking and crewing
are `jobs:schedule` and `personApproves`; prices are `jobs:prices`, restricted. `unbilled` and
`exportUnbilled` read what is owed in one statement, in integer minor units; the CSV is audited on
every call (`auditReads` on a read tool). It adds no rule. Its lines are `billable` (step 8, ADR
0757): stage 35's invoices take approved lines once, and `unbilled` and the CSV mark a line on a
draft invoice. Time (stage 58 step 7), the customer's acceptance and link (steps 4 and 6) and
screens (step 7) are to come.

**A trade's settings and price list** (stage 104 step 1,
[ADR 1380](adr/1380-a-trades-settings-and-price-list-in-jobs.md)). Jobs' typed settings
(`packs/jobs/settings.ts`) say how a trade business works: its trade, whether other businesses
order work and which kinds, how a time is asked for and a visit's window, quotes and deposits,
the call-out fee and the out-of-hours prices. A type of work is a visit type with how it is
priced (`pricing`) and the words for who does it (`doneBy`); a fixed price is its own record
(`jobs.price`), because a crew account reads visit types and no price. The trades, with the word
for their people and a starter list each, are data in the pack (`packs/jobs/trades.ts`) that the
pack does not seed. The settings are stored and shown; what prices a job from them is step 2.

**Crews and whole days** (stage 104 step 7, ADR 1381). A crew (`jobs.crewteam` and its
`jobs.crewmember`s) records who usually goes out together; it grants nothing and a visit keeps no
link to it. `bookVisit` and `bookDays` put a crew's usual people on a visit as crew places, so the
host's rules on places are the only rules. The schedule's rows by crew and the bar of a job booked
for whole days (one visit a day under one span) are worked out in the pack's client.

**Time on a job** (stage 104 step 10, ADR 1384). A job and a crew place declare stage 58's
`workedOn` (the place `partOf: "visit.job"`), so time is the host's time entries and Jobs holds no
hours. `clockIn` and `clockOut` are the caller's own act; `draftLabour` turns a job's approved
time into a draft labour line for each person at their rate (named, else their usual rate on
`jobs.crewmember`, else the job's default). Each entry on a line is a `jobs.labourtime` record,
unique while counted, so the database refuses an hour charged twice; voiding the line frees it.

**Media** ([ADR 0444](adr/0444-media-the-editor-and-the-content-pack.md),
`packages/core/src/operations/media.ts`, `packages/core/src/http/media.ts`). A base record,
`media` (`core_media`, migration 0461): one original in R2 (`BLOBS`, `media/<id>`), its type read
from its bytes, its size and dimensions. Uploads go to `POST /api/media` (cos-app, staff), which
hands the body to `media.upload` as `ctx.upload`, never in an operation's input. `GET
/api/media/<id>?w=` (cos-app and the client-app binding; `/api/v1/media/<id>` on the host's own
hostname for a phone) streams what `media.serve` allows: staff any live item, outsiders only one
the current version of a record they may read shows in a field they may read
(`core_published_media`, written with the version). A company's site forwards its own
`/api/media/<id>` over the binding (the client template's `mediaRoute`). A client may ask a width (`?w=`), but nothing
resizes: the host serves the original (stage 71 deleted the Cloudflare Images seam, and nothing
replaces it). The `image` field type is `{ media, alt, focal? }`. The Trash purge deletes a
picture's row, and a trigger queues its R2 key on the blob deletion path (ADR 0320).

**Record files** ([ADR 0834](adr/0834-record-files.md), `packages/core/src/operations/file.ts`,
`packages/core/src/records/files.ts`, `packages/core/src/http/files.ts`; stage 56 step 3). A note's
photos and PDFs, never the media library: `core_record_file` (migration 1233), each object in the
same bucket under `files/<id>`. Typed by `sniffRecordFile` (`packages/sdk/src/media.ts`: JPEG, PNG,
WebP, PDF), read whole as what it starts as, and a picture's metadata removed by a byte-level
rewrite before it is stored (a JPEG keeps only its orientation of its EXIF); PDFs stored as sent.
`POST /api/files?name=&note=` (cos-app, staff, from the admin's own pages) asks `file.checkUpload`
before reading the body, then hands the bytes to `file.upload` as `ctx.upload`; the bytes go to R2
after the row commits. Without a note an upload waits for `activity.log`'s `files` and is purged
by the daily maintenance a day later. `GET /api/files/<id>` (and `/api/v1/files/<id>` for a staff
phone) streams what `file.serve` allows: a person who may read the note now, through the seam, or
the one not-found; with `nosniff`, a sandboxing CSP, `private, no-store`, pictures inline and PDFs
as downloads. The client-app binding mounts neither. Every file operation is staff only, a person's
and not on MCP. A row's delete queues its R2 key (trigger); the Trash purge and erase delete a
note's files in their own batch, as nothing in the migration names `core_activity`. A file may
instead belong to a pack's record through a field of type `file` (migration 1910, ADR 0834
amended 2026-12-16; `records/record-files.ts`): the write that sets the field attaches the
caller's own waiting upload in its batch and deletes the old one; `file.serve` reads the record
through the seam; erase and the reconciler's drops delete the files. `file.read` gives an agent
(`assistant`, `mcp`) a picture of a field declaring `agentReads`, on a test environment only,
audited (Feedback's comment picture, `cos review show`).

**Members' photos** ([ADR 2100](adr/2100-members-files-are-their-own-store.md),
[2101](adr/2101-a-members-picture-is-made-again-from-its-pixels.md),
[2102](adr/2102-a-signed-address-is-one-persons.md); `packages/core/src/photos/`,
`packages/core/src/operations/photo.ts`, `packages/core/src/http/photos.ts`; stage 150). What a
member adds from their own app: `core_member_file` (migration 2300), objects in the same bucket under
`photos/`. `POST /api/v1/photos?use=&person=` asks `photo.checkUpload`, reads the body and hands it to
`photo.upload`, which has the picture made again from its pixels (`packages/pictures`: ImageMagick as
WebAssembly in a worker thread of the web process, `setPictureMaker`) into two JPEGs; a PDF is kept as
sent, for a private file only. The file waits a day for a field of type `file` that declares
`members`, and is attached in the record's own batch (`attachMemberFile`). Who may be shown one is one
function, `mayOpen` (`photos/store.ts`), asked by `photo.open`, which signs addresses for five minutes
(`photos/links.ts`, a key derived from the client's staff auth secret), and again by `photo.serve` on
every request of `GET /api/v1/photos/<id>`, which also needs the same account's session. Daily and
personal limits and the storage cap are guard rows in the upload's batch. `photo.takeDown` hides a
shared one at once and notifies `photos:check`. The daily maintenance deletes what nothing took and
what is on a record a day in the Trash; erase, merge and the reconciler's drops reach the table, and a
trigger queues both stored keys. No operation is on MCP or on the client-app binding. A pack role
reaches the private files of the People it looks after (ADR 2320), and a coach the profile pictures of
who is on today's classes (`onTodaysLists`, ADR 2334).
`packages/client/src/photos.ts` sends and shows them, and `blocks/native-photos` draws them.

**Locations** ([ADR 0910](adr/0910-locations-a-base-record-inside-the-one-organisation.md),
`packages/core/src/fields/location.ts`, `packages/core/src/operations/location.ts`; stage 64). A
base record, `location` (`core_location`, migration 1390): a place the one organisation works from,
never a tenant. The migration makes the main location (`main = 1`) from `org_name` and
`org_timezone`; `settings.update` keeps its zone the organisation's. `location.create` and
`location.update` (`settings:manage`) wait for a person when an AI asks; `location.close` and
`location.reopen` are a person's only, and a trigger refuses closing the last open location. The
public reads a public open location's name, short name, address and zone through `public.list` and
`public.get` from a pack's tool: the `rec_location` view's `listed` column is the public
declaration's condition ([ADR 0916](adr/0916-public-reads-of-locations.md)).

**Located records** ([ADR 0911](adr/0911-located-and-agree-and-the-located-zone-default.md),
`packages/sdk/src/located.ts`, `packages/core/src/locations/`). `location` is a relation target for
extension fields. An object declares `located: { field }` (a required relation to one location) or
`{ path: "relation.field" }` (one relation away, through the extension's own objects). The record
write path fills a new record's located field with the only open location, gives a located record's
empty `timezone` its location's zone (so does `recurring` for a series' rule, and the reconciler for
a zone added to records that exist), and refuses a new record at a closed location
(`location_closed`); a series at a closed location makes nothing. The reconciler fills a new located
column with the main location in its batch (one `UPDATE … WHERE … IS NULL` per field). `agree: [{ a,
b }]` names two paths that must reach the same location: the reconciler builds triggers on the
declaring table and on the table a path passes through (`locations/sql.ts`), so a live record that
disagrees, or a used room moved, is refused for every writer (`location_mismatch`), after a read in
the write path that gives the message; installing over records that already disagree is refused
(`agree_conflict`). A located record moved to another location takes its new location's zone
unless its zone was set by hand. A reconcile that fills on a host with more than one location
says how many records it filed under the main location (`fill_main_location`, a warning on the
approval and a notice to the admins), and `location.relocate` moves a room with every record that
uses it in one batch, down the whole chain of records that agree with it (three levels, ten
objects at most), with one history entry naming them and the target held open at commit.
A limit on what staff see is the stage's later step.

**More than one location** (stage 168; ADRs [2280](adr/2280-a-value-of-its-own-at-a-location.md) to
[2286](adr/2286-a-locations-own-page.md), migration 2480, `packages/core/src/locations/`,
`packages/sdk/src/by-location.ts`). Four things stand on the location record:

- **A value of its own at a location.** A setting or field declared `byLocation` may have a row in
  `core_location_value`; `pathReader` (`records/windows.ts`) reads it before the usual value, so
  windows, ages, prices and reminders are the class's location's for every caller.
  `location.values.set` writes one; `DifferentAt` (`packages/ui`) draws it.
- **Where a plan works.** An object declares `worksAt` (every, home, chosen); the allowance's
  condition `worksAt: true` judges the spender's location by it, and a refusal
  (`not_at_location`) names the plans on sale that work there.
- **A home location** (`core_person_location`, `rec_person_location`; no row is the main one). A
  plan or pass is priced there (`orders/orders.ts`, `subscriptions/prices.ts`). Moving it
  (`locations/home-move.ts`) moves the price through the subscription's planned move.
- **Opening one** (`location.create`, `locations/opening.ts`): copies records declared
  `located.copied`, the week's hours and what differs, and takes an answer for each plan that works
  everywhere or at chosen locations.

A closure names the locations it shuts (`closures.at`), a dashboard may have a `location` filter
whose zone is then the day's, and an order keeps its location. `location.shown` and `location.page`
are open to customers and the public. With one location every screen part draws nothing.

**Managers and where people work** (stage 186, [ADR 2461](adr/2461-managers-and-where-people-work.md),
`packages/core/src/user-locations.ts`, `operations/user-places.ts`). A manager is a member with
`MANAGER_GRANTS` and a row in `core_staff_manager`; any other role takes both away. `core_user_location`
holds the locations an account works at (none: everywhere). The pipeline checks every operation's
reported changes to located records against it, before and after, for each human account but an admin,
and undoes the call that fails. An invite carries both.

**Video and files** (stage 42, [ADR 0475](adr/0475-video-and-file-media-in-stream.md),
`packages/core/src/operations/media-video.ts`, `packages/core/src/records/stream.ts`). A media
item has a kind (`image`, `file`, `video`; migration 0510). A `file` is a PDF in R2, served as a
picture is, as an attachment. A `video` is held in Cloudflare Stream on the deployment's own
account, reached by the host itself over Stream's REST API with an API token and a signing key
that are cos-app's own secrets (no gatekeeper; the ADR says why): `media.videoUpload` (a person
only) gets a one-time direct upload address (one form post up to 200 MB, tus above), the staff
browser sends the file there, and `media.videoRefresh` keeps Stream's state on the row
(`uploading`, `processing`, `ready`, `failed`). Every video is made to require a signed token,
and is made so again if anything loosened it. Captions are WebVTT tracks
(`POST /api/media/<id>/captions`, `media.captionUpload`), or generated by Stream once an admin
turns that on (`media.settings.update`). A `video` field (`{ media, poster? }`) and a document ref
with `media: "video"` name only a ready video. The purge queues `stream/<uid>` on the blob
deletion path, whose drain deletes it from Stream. `records/stream-fake.ts` is a fake Stream for
tests and local development (`STREAM_FAKE=true`), served at `/api/v1/media/fake-stream/*`.

**Signed playback** ([ADR 0476](adr/0476-signed-playback.md)). `media.play` (staff, customer,
public; `read`) decides as `media.serve` does (staff any ready video; an outsider only one a
published record they may read shows, in a field and a part of it they may read) and answers
with a token the host signs (RS256, the video's id as `sub`, at most an hour, no download) and
where it plays (HLS, DASH, Stream's player, a poster frame), or the one not-found. A token is in
no audit row (`redactResult`).

**Access** ([ADR 0477](adr/0477-the-access-scope.md), `packages/core/src/visibility/access.ts`).
`access: { sources }` on an object: a customer holds access to a record when one of its sources
is live for them; a record source is one of their own records of another of the extension's
objects (an enrolment), in a named state, before its `until`, pointing at the record or at a
record whose published list names it (a bundle). `holdsAccess` is the seam's one question, asked
once per page by `my.list`, `my.get` and `public.*` before a document's `holders` parts are
shown (`redactDocument(schema, value, { holder })`), and by `media.play` and `media.serve` for an
item a published version shows only in a holders' part (`core_published_media.reach`). Other
kinds of source are the host's to add (`registerAccessSource`), with no change to the seam: the
`subscription` kind (stage 32a, [ADR 0488](adr/0488-the-subscription-access-source.md),
`subscriptions/access.ts`) gives a subscription's holder every live record of the object while
the host's record is on trial, active or past due, and until its period's end when it is set to
end; `options: { plans, covers: "all" }` name a plan object of the same extension, or of another
extension (giving nothing until it is installed), and `where` a yes-or-no field of the plan that
chooses which plans give it: a membership plan that includes online courses (stage 93 step 19,
[ADR 1280](adr/1280-online-programs-and-membership-access.md)).

**The import door** ([ADR 0470](adr/0470-the-import-door.md), `packages/core/src/operations/
record-import.ts`, `packages/create-composable-os/src/content-import/`). `cos content import
<folder>` signs a staff member in for the run (native sign-in by code or the system browser, a
loopback redirect), uploads the folder's pictures over `POST /api/v1/media` (a staff device token
only; de-duplicated by SHA-256) and writes the posts with `record.import`: each named by an import
key (`core_import_key`, migration 0501), checked in a dry run first, created once, updated only
while it holds what the import last wrote, a person's edit reported as a conflict. `--publish`
publishes or schedules them with their own dates. The door's generic half (the session, the
sign-in, `record.import` in batches, media by hash) is `src/import-door/`.

`cos courses import <folder>` ([ADR 0495](adr/0495-the-courses-import.md),
`src/courses-import/`) is the same door for a course platform. It uploads videos to Stream
(`media.videoUpload`, tus chunks resumed from Stream's offset) or has Stream copy them from a
link (`media.videoFromUrl`), each kept with a SHA-256 so a re-run finds it. Captions go over
`POST /api/v1/media/<id>/captions` (a staff device token only). The command waits for Stream and
writes only the courses whose videos are ready. It writes access as `courses.enrolment` records
with source `import` (never orders), finding each student by email, and progress by the lesson's
`sourceId`. A student's own progress is reported as a conflict and kept.

Whatever the door writes starts no automation and sends no notification: its events are always
bulk and carry `origin.imported` (ADR 0470, amended). A gym's programs have no import command:
they are data an agent saves over MCP with the Programs pack's `programSave` (ADR 0448, amended
2026-12-09; `skills/import-programs`). Programs' past sessions and sets (`source: import`, no
assignment) are the shape the door writes past training in, should a gym bring it.

**The editor** (`apps/app/src/components/fields/rich-text-editor.tsx`). Rich text fields are
edited with Tiptap, whose schema is the platform's blocks and marks; `toRichText`
(`apps/app/src/lib/rich-text-map.ts`) maps its document to `RICH_TEXT_SCHEMA` at its edge and is
the only thing saved. Publishable records' pages carry the publish controls
(`components/record/publish-card.tsx`).

**Programs** (`packs/programs`, stage 41, steps 1 to 6; [ADR 0448](adr/0448-programs-the-layout-assignments-and-the-log.md)):
an exercise bank, programs whose layout is one document (weeks, sessions, blocks, items, levels,
typed sets, notes for coaches or members), versions, assignments to a person or to Bookings' class
type (it requires Bookings: a domain pack on a general one, stage 78, ADR 0980) that pin a version and make dated sessions carrying their own plans, and a log of every
set against its target, one row per set and person (`unique` on `person` and `setKey`, so a
retried or doubled save changes the set instead of logging it twice). Its tools compose the host's
operations: `assign`, `today`, `sessionGet`, `classToday`, `logAdd`, `logUpdate`, `logRemove` (a
set ticked by mistake, to the Trash: `my.delete` for its person), `sessionComplete`, `history`,
`progress`, and, for staff, `exercisesUpsert` (the bank in bulk: by id or exact name, made,
changed or unchanged, `dryRun`; stage 93 step 1, ADR 1270),
`progressionWrite`, `levelSet`, `levelMove`, `levels` and `levelCounts` (a progression's levels
and each person's level on it, every change a `programs.move`; stage 93 step 2, ADR 1270 as
amended), `levelPick` (a member's own starting level on an online program that lets them pick)
and `programCopy` (a linked copy, `copiedFrom`, optionally into the program library; stage 93
step 19, ADR 1280). An online program (the `course` kind, shown as Online) is a person's from the
day they join: `assign` numbers every assignment's sessions, and `today` answers an online one with
its next session not done,
`draft` (a working copy from a brief, with the `extract` model role), `programSave` (a whole program as
data, `program-data.ts`: each exercise by its bank id or exact bank name, never guessed, problems
named by path; with a key, one program per key and a coach's edit since kept; with `dryRun`,
nothing written) and `programGet` (the same data back). Programs are data with no text form: an
agent loads a coach's documents through these over MCP (ADR 0448, amended 2026-12-09). An item of
the layout is for everyone, has levels, or both, or names a progression, which the session reads
make each person's own level of (a coach's read about no one gets every level it covers); a block has rounds, and the rounds as written.
An exercise has a training type (one of ten fixed keys, `training.ts`, each with its behaviour)
and an optional second that the host refuses when it equals the first (`differ`, a platform rule
any object may declare beside `requireOneOf`), and one or two of five body areas (ADR 1270). The staff side is declarations: the
Training dashboard, saved views, the Person page's Training tab and panels. Its headless entry
(`@composable-os/pack-programs/client`) holds the layout's pure edits, a self-saving working
copy, a person's past sessions with their sets done of planned (`loadPastSessions`, over a
member's `my.list` or a coach's `record.list`), and the session log (`client/logging.ts`): the
workout logger's pure state (a tick logs the numbers shown, carry-forward suggestions, progress,
what was not ticked) and one queue per session and person that sends saves one at a time, in
order, retries what fails and outlives the screen; fourteen blocks (the program builder, the
exercise bank, today and session, class today, history and progress, past sessions, the coach's
client view; web and native) are built on it. In development
`apps/app` mounts any pack's web block at `/blocks` (ADR 0424, amended); the bank, the builder and
the client view are its screens in the admin (stage 47, ADR 0660). Decided, not built (stage 93 step 20,
ADR 1290): a class program's sessions are numbered with no weekday, each weekly class
(`bookings.series`) runs one, and a class type runs a queue of programs, each from a start week. The
class program builder is redesigned (stage 93 step 21, ADR 1300): the gym's phases as labels on a
strip of weeks with looped repeats, cards that open, block kinds, a reorder view, the whole program
as a grid, saving as you go with Publish, one undo, and the same on a phone. A client's and an
online program open that same builder, which reads what differs from its edge
([ADR 1360](adr/1360-one-program-builder-clients-and-online-programs.md), stage 101): a client
record (`programs.client`) with training days, a save that reaches the sessions not yet done, the
next program lined up; and an online program's start rule, applied in `x.programs.assign`, with a
person whose date is not known yet waiting until they keep it (two automations start whoever
waited and give the program that follows). An online program is sold as a course written from it:
the course carries the sales page's words and the members' reviews (`courses.review`, its writer's
record, read by the public as a person published it, ADR 0810), and one shared page
(`ui-sale-page`) draws a course's and a program's.

A member's **own workouts** (stage 143, [ADR 2032](adr/2032-a-members-own-workouts.md)) are sessions
and logged sets with `source: own`, private to the member and the coach they are with now. The phone
holds the whole workout (`packs/programs/client/own.ts`: on the device at every press, sent by the
outbox) and one call saves it, `ownSave`, which makes the session and its sets match; a save sent
twice or late changes nothing. `ownTraining`, `ownBank`, `ownDelete`, `workoutSave`, `workoutDelete`
and `goalSet` are the rest. A tool the member calls reads the pack's settings with
`extensionSettings.mine` ([ADR 2031](adr/2031-a-packs-settings-in-a-customers-call.md)).

**Tests, results, body scans and goals** (stage 172, `packs/programs/results.ts` and
`results-tools.ts`; ADRs [2321](adr/2321-body-scans.md) and [2322](adr/2322-tests-results-and-goals.md)).
A result is an ordinary record, one number for a test's day or a session's whole workout, found
again by the work in it. A scan (`programs.scan`) and a goal (`programs.target`) are private records
the coach may write. Whether a goal is reached, a best and the kilos of a percentage are worked out when
read, by one function for the member and the coach.

**Weekly updates** (stage 176, [ADR 2364](adr/2364-weekly-updates.md)): a coach's few questions, due on a day.
`programs.update` is what is asked of a client or of a membership plan, `programs.updatedue` one asked for on
a day (waiting, sent, missed, excused; no answer on it), and `programs.updateanswer` the answers and the
reply, private to the client and the coach it was sent to. `updates-automations.ts` makes the next ones each
night, tells the client, marks the missed ones and tells the coach once; it asks the host who is on leave with
`staffing.now` ([ADR 2361](adr/2361-a-packs-automation-asks-who-is-away.md)) and reads no answer. Nobody under 18 is asked,
and an update goes to the coach its client has when they send it.
`updates-tools.ts` holds what the client and the coach call; `updates-plans.ts` a whole plan's. The crisis line
under the last question is the host's, by country: `settings.helpLine`
([ADR 2362](adr/2362-a-crisis-line-for-the-businesss-country.md)).

**Bookings** (`packs/bookings`, stage 31a, step 3 the spine, steps 4 and 5 spending and the
waitlist; [ADRs 0504](adr/0504-the-bookings-pack.md) and [0520](adr/0520-a-waitlist-on-a-claimant.md)):
rooms, coaches, series (`recurring`, making classes in local time, the horizon at least the
longest window a class type opens), classes (places shown as the business chose, public while
scheduled or cancelled unless its class type is off the website or the timetable is for members, ADRs
2140 and 2143), labels (the business's own words on a class type or a class, ADR 2145), what to bring (`gear`,
`bring` and `bringOf`: the host asks how somebody has each thing, prices it from the gear, the shop
and their plan, and refuses a member's booking with a must-have unsaid, `packages/core/src/bring/`,
[ADR 2390](adr/2390-a-business-says-what-to-bring-and-the-host-asks.md); the reminder says what is
still needed, ADR 2391; a setting's number stated by name in the business's words, ADR 2392), house
rules, closures, and
bookings: a claimant on its class, one live per Person per class, windows on its
create and its cancels worked out from the class type's own rule (its own `bookings.classtype`,
Programs' until stage 78, ADR 0980) or the organisation's setting, a staff-only rule (the class type's, or a
class not scheduled), the requested `cancel` the host resolves to in time or late, and an
allowance spender (`paidBy` the Memberships pack's `membership` and `pass`, the class's start as
its time, its class type and local weekday and minute copied; `waived` for a walk-in paid at the
desk, [ADR 0506](adr/0506-a-spender-paid-another-way.md); `released: "cancelled_by_us"` for its
bookings ahead when a membership ends by cooling off, ADR 0647). It requires no other pack. Its tools:
`timetable` (filtered by the host over the whole window, ADR 2145), `classGet` (public), `joinLink`
(the online link, to someone booked, from the setting's minutes before, ADR 2141), `book` (joins a full class's waitlist unless asked not to),
`cancel` (with `state.resolve`'s preview), `leaveWaitlist`, `answerFreePlace`, `tellMeIfPlaceOpens` (stage 165), `mine` (with a waiter's position and any place to answer)
(customers), `offerPlace`, `moveUpWaitlist`, `bookFor`, `cancelFor`, `day`, `classList` (staff). Hooks, web blocks (the timetable,
the desk) and a native timetable marked `noPurchase`. The booking declares its waitlist
(`claims.waitlist`, ADR 0520): joined by a member or staff, promoted by the host. Step 7
([ADR 0553](adr/0553-attendance-the-coach-role-moves-and-cancelling-a-class.md)): the coach role
(`bookings.staffmember`: `day`, `roster`, `markAttended`, `undoAttended`, `markNoShow`, `markAll`,
`bookFor` and `findPeople` since stage 79 step 12, and reading classes of any day; its changes held
to today's classes, `only: "changes"`), ticking from an hour before the class, no-shows by `states.after` 30 minutes
after the end where the list was taken, `move` (the new booking's create with `movedFrom`) and
`cancelClass` (a tool a person approves, the class's only staff way into `cancelled`), and a web
`bookings-class-list` block. The day of a class (stage 173, ADRs
[2330](adr/2330-a-move-made-before-a-moment.md) to [2336](adr/2336-ticks-made-with-no-signal.md)): when
check-in opens and closes, a place given away, too few people (`smallClasses`, `keepClass`), places
for each coach (`bookings.classcoach`, `classCoachAdd`, `classCoachRemove`), places kept for staff,
classes nobody books, walk-ins (`bookFor` with `walkIn`), groups (`setGroup`), ticks kept on the phone
with no signal, and who has stopped coming (`stoppedComing`). Drop-ins (step 8, [ADR 0560](adr/0560-a-paid-line-moves-a-record-that-exists.md)):
the booking declares `sellable.moves`, `buy` (customers and the public) has the host make it
`pending` with its order (`order.startHeld`), and a web `bookings-drop-in` block opens the
provider's page. Messages (step 9, [ADR 0572](adr/0572-bookings-messages-the-dashboard-and-the-coachs-app-screen.md)):
automations through `email-send` to a booking's Person and their live guardians, one recipient an
email (booked, paid, moved in or moved; passed over; a place free after the cut-off; a class's new
time or room; a class cancelled by the gym; the reminder `minutesBefore` its start, [ADR 0570](adr/0570-date-relative-triggers-in-minutes.md);
a drop-in's refund made), with the calendar file email-send makes ([ADR 0571](adr/0571-a-calendar-file-made-by-the-email-gatekeeper.md)),
and admins told in the app of a class whose list was not taken. The Bookings dashboard, saved views
of this month's no-shows and late cancels, and a native `bookings-native-class-list` for the coach
role. After the review ([ADR 0507](adr/0507-what-the-bookings-review-needed-of-the-platform.md)):
a class the host cancels moves its live bookings to `cancelled_by_us` in its batch
(`states.follows`, the state cascade), a closed class binds staff (`create.closed`), a member's
class and holder are create-only (`customer.createOnly`), the booking rules are a person's
(`personApproves`: other actors' writes wait for a person's approval), walk-ins are made with their booking in one
batch (`person.createWith`), an extension tool is not run by the approval queue's dry run, and
the runner carries the packs' sources as a Text module. Appointments (stage 49 step 5,
[ADR 0764](adr/0764-appointments-in-the-bookings-pack.md)): `bookings.service` (length, buffers,
rooms in order, step, its own booking rules over the organisation's `appointment*` settings, who
books it, offered) is the kind of `bookings.appointment`, which declares `staffed` (its coach
profile's account, required; the service's buffer as claim margins; `private`; `open` with the
service's length, step and rooms, the client and the closures), `occupies` (its room when
exclusive, with the buffer), `states` (booked, a cancel in time or late by "late from", moved,
attended and no-show from the start and corrected for 7 days, `excused` only through the
`humanOnly` `excuseAppointment`, `cancelled_by_us` only through the `personApproves`
`cancelAppointmentByUs` or the host; attended by the host 30 minutes after the end), `allowance`
(spender: the service's own id copied as `serviceId`, its local weekday and minute; `waived` for
paid at the desk; `released`), and the agreement point `appointment`. The host gives a new
appointment that names no room the first of its service's rooms free then (`hostRoomFor`,
`staffing/free.ts`), and naming an appointment's provider is a booking, not rostering, where
Rostering is installed, while it is still to come (`staffed.open` objects leave `who` out of the
roster's fields until the shift starts; an AI's change of it waits for a person unless a person's
own tool makes it). Its start, end and service change only by a move (`allowance.spends.movedFrom.fixed`),
a moved one keeps the late point of the one it replaced (`movedFrom.anchor`, the window counting
from `lateAnchor`), a client is required at create only (`states.create.requires`, so erase keeps
the appointment), and the host's attended mark skips one with no coach (`states.after[].ifSet`). Staff
tools: `bookAppointment` (any coach through `staffing.free`), `moveAppointment` (a new
appointment with `movedFrom`), `cancelAppointment`, `cancelAppointmentByUs`, `markAppointment`,
`excuseAppointment`, `reassignAppointment` (`personApproves`), `staffMemberDay` (classes and
appointments from Bookings' records, other shifts from `staffing.week`), under `bookings:desk` or
the grantable `bookings:appointments`. What members do themselves came with stage 152, and weekly
times, stand-ins and reviews with stage 174.

**Courses** (`packs/courses`, stage 42; [ADR 0478](adr/0478-the-courses-pack.md)): themes,
courses and bundles (publishable, sellable with a tax code, granting an enrolment), enrolments and
progress, an outline of sections of lessons (video, text, a download) whose
material is for holders. It requires no other pack; a lesson that is a training session is a part of it
that needs Programs (`parts.sessionLesson`). Progress is
written only with access (`customer.requireAccess`); a session lesson's program is assigned on the
student's first open by an automation calling `x.programs.assign` (a tool's writes start
automations, and a tool or an automation may call another extension's tool). Its tools ask the
host (`access.check`, `public.*`, `my.*`, `order.start`); a lesson names its video and the app asks
`media.play`, so the signing key stays in cos-app. Hooks, web blocks (catalogue, course page,
player, my courses, the course builder) and native blocks marked `noPurchase` (no price, no buy).
Its course plan (`courses.plan`, stage 32a, [ADR 0490](adr/0490-the-course-plan-self-service-and-the-staff-side.md))
is a sellable that recurs; `courses.course` declares the `subscription` access source on it, so a
subscription to it gives every course. Web blocks subscribe (`courses-subscribe`, which shows a
signed-in member's continuation offer in place of the trial) and manage the member's own
(`courses-subscription`: cancel, resume, the provider's portal); the native one
(`courses-native-subscription`) only reads (the offer too, in words), and the block lint refuses a
subscription's billing operations in every native block.

**Memberships** (`packs/memberships`, stage 32b step 6; ADRs
[0510](adr/0510-what-a-subscription-grants.md), [0511](adr/0511-the-memberships-pack-and-passes.md)
and [0512](adr/0512-one-per-person-and-tools-only-a-person-may-call.md)): membership plans
(`memberships.plan`, a sellable that recurs, whose subscription grants a `memberships.membership`
through `sellable.recurring.grants`), pass types (`memberships.passtype`, sellable once, granting a
`memberships.pass` valid for the type's days through `grants.valid`, and an intro offer one per
Person through `sellable.onePerPerson`). Memberships and passes are allowance holders with every
term read-only (the host and the pack's own tools write them), spent by stage 31's
`bookings.booking` by class type (Bookings' `bookings.classtype`, so it requires Bookings only) and the
local weekday and minute; only the membership declares `emptyIsUnlimited`. Its tools read the
plans and pass types (public), start a pass's order (`buy`), give a member their holdings with
`allowance.get`'s count (`mine`) and staff a Person's (`holdings`), and give or void a pass by hand
(`givePass`, `voidPass`: `humanOnly`, permission `memberships:passes`, grantable; voiding is a
move only `voidPass` and the host make, `states.moves[].tools`, and a holder's terms are written only
by the host or such a tool, ADR [0513](adr/0513-a-granted-holder-keeps-what-it-was-granted.md)). Web blocks
(plans with the trial and the code sign-in, passes, the member's holdings with their
subscription's cancel, resume, plan change and portal, a Person's holdings for staff with pausing
their membership) and a native block that only reads.

**Plan changes and pauses** (stage 32b; ADRs
[0530](adr/0530-plan-changes-upgrade-now-downgrade-next-period.md) and
[0531](adr/0531-staff-pause-a-membership-for-a-set-time.md); `subscriptions/changes.ts`,
`core_subscription_change`, migration 0630). `subscription.change` (staff; a customer, their own)
moves a subscription to another plan of the same object: dearer is an upgrade, asked of the
provider now (a pending update, prorated, applied only once paid), the same or cheaper a downgrade
from the next period (`proration_behavior=none`). `subscription.pause` and `.unpause`
use the provider's pause through a pause schedule, within the plan's
`sellable.recurring.pause` bounds; members use them too since stage 162 (below). The row is written in the operation's batch and the gatekeeper
is called after the commit (`afterCommit`), so a refused batch or a dry run asks nothing; the
gatekeeper's actions `payments.subscription.change`, `.pause` and `.unpause` are never
auto-approvable. The host moves nothing until a verified read shows the change: then the
subscription's plan, and what it grants (`followSubscriptionGrant`'s `planChanged`), follow. The
Memberships dashboard ([ADR 0532](adr/0532-the-memberships-dashboard-and-staff-side.md)) reads
`rec_x_memberships_membership`, `rec_subscription`, `rec_order` and `rec_allowance_use`.

**Plan prices** (stage 151; ADRs [2110](adr/2110-a-plans-prices-are-records.md) to
[2113](adr/2113-a-plan-paid-once-upfront-is-an-order.md); migration 2310). A plan object may keep its
prices as records of another object (`sellable.recurring.prices`; `memberships.price`): an amount,
how often, how long, the price it moves to, whether members see it. `subscriptions/prices.ts` reads
them through the visibility seam, so a price a member may not read cannot be bought by its id.
`subscriptions/terms.ts` works out what joining means (today's payment, a shared payment day's first
part, the contract's last day, the day the price moves), and both `subscription.quote` (what someone
is shown) and `subscription.start` (what is asked and kept) use it. The checkout and then
`core_subscription` keep what was agreed (`interval_count`, `committed_until`, `moves_at`, `then_*`),
and a read must match it, the count included. `subscriptions/moves.ts` (the cron, every 5 minutes) asks the
provider for a move near its day, in one `core_subscription_change` of kind `move`. A price paid
`once` is an order (`orders/upfront.ts`): the line's `price_id` marks it, it grants what the plan's
subscription grants, `core_order_grant.ends_at` ends it, and the order carries the period. Plans are
made in the pack's plan editor (`memberships-plan-editor`), a screen with a phone beside it that
shows what members see.

**Ticketing** (`packs/ticketing`, stage 27) is the first pack that is not about a CRM: events,
ticket types and tickets, built from these behaviours alone, with tools that compose the host's
operations (`eventsOnSale`, `orderStart`, `myTickets`, `salesSummary`, `checkIn`, `undoCheckIn`)
and hold no rule. Since stage 183 an event is booked by name (`core_order_person`, ADR 2433): the buyer,
their children and guests, each with a ticket, a guest signing at `/waiver/<id>` from their own link, and each is
asked what a class asks of them (holds, health, a contact, an adult with a young child: `orders/adults.ts`). What a
place costs somebody on a plan is `sellable.memberPrice` (ADR 2430, `orders/member-price.ts`), an order may
come to nothing where the thing says so (ADR 2431), the buyer may say the amount or add a gift where it asks
(ADR 2432), and one place is given up at a time by the event's steps (`order.pullOut`, ADR 2434,
`orders/pull-outs.ts`).
A product turns it on by listing it in `packs`; the CRM does not.

**Pack roles** ([ADR 0436](adr/0436-pack-roles-and-the-door-role.md),
`packages/core/src/pack-roles.ts`). A pack may declare fixed staff roles: the permissions its own
tools declare (`permission: "<pack>:<word>"` on a tool) and the objects of its own a holder may
read. A human admin gives one to a staff account (`user.setPackRole`, `core_user.pack_role`,
migration 0451). While it is held it is all the account may do: the pipeline reads the column on
every staff call and refuses any other operation before its input is parsed, and the account's
own role grants nothing. Ticketing's door role checks tickets in and reads events, ticket types
and tickets. A role is named by its key
([ADR 0990](adr/0990-a-pack-role-is-named-by-its-key.md)): packs declaring the same key (Bookings'
and Programs' `staffmember`) give parts of one role, read in the same statement (the manifests of the
installed packs declaring it, for an account holding a role only); permissions and reads add up,
each part's limits hold on its own pack's tools and on record operations, either pack's spelling of
the stored name names it, an admin is offered one role per key, and `rolePartProblems` refuses one
label for two different roles and a part whose pack's tools reach an object another part limits
(in a core test over the release, at install and upgrade, and in `cos ext check`). A person
installing a pack that adds a part to a role accounts hold confirms it (`extension.install`'s
`joins`). Stage 14a's roles and teams extend this check rather than add another. Tools learn
who started them from the host (`ctx.caller`), to record who checked a ticket in. A role and the
pack permissions granted to its account add up
([ADR 0600](adr/0600-a-pack-role-and-its-grants-add-up.md)): `staffAuthority` decides per call
whether a grant (a tool naming a granted, grantable permission; judged first) or the role allows
it, and the role's limits (Bookings' coach: changes to today's classes and bookings only, every
day read, ADR 0553 as amended; Programs' coach: only the People its holder looks after, ADR 0889)
travel only on the role's calls and the runs they start. A role a part of which declares
`people: "basics"` (Bookings' coach) also reaches `person.find` and `person.basics`
(`packages/core/src/operations/person-basics.ts`): anyone by name or email, and one person's name,
email, primary phone, what they hold (the allowance holders, never a price) and bookings (the allowance
spenders), their notes only for the People the holder looks after (stage 79 step 12, ADR 0436 as
amended); nothing else of a Person. A role a part of which declares `uploads: true` (Jobs' crew) also
reaches `file.checkUpload` and `file.upload`, for a waiting file of its holder's own that only a
tool of its pack attaches to a record; it is served no file (ADR 0834, amended 2026-12-23).
A role's `writes` ([ADR 1001](adr/1001-a-pack-role-that-makes-or-changes-records-itself.md)) names,
by object of its pack, the records it makes or changes itself through the host's record operations:
`where` values every such record holds, `create`, and `change` (`any` record holding `where`, those
its holder made, or those a live record of a looked-after object points at). The pipeline reaches `PACK_ROLE_WRITES` for it and
holds them (`pack-role-writes.ts`): a create outside `where` is refused, a change, publish or
restore of a record it may not change is not found, and it reads a written object it does not
`read` only as far as it may change it; never a delete or a batch. Programs' coach makes, changes
and publishes any client program (shared templates, the owner's decision of 2026-12-01), never a
class or course one, assigns only to a client it looks after, and adds to the exercise bank.
`access.mine`, a core read every pack role reaches, tells a screen which tools the person may call
and which records they may add, change and publish, so it offers nothing the host would refuse.
A role's `looksAfter` names, by object, its relation to the Person; a pack's object declares a
`team` (its user fields naming who looks after the Person it is about, while live), and the host
holds a list of a limited object to those People in its own query (one subquery, the account bound
once), finds no record of anyone else's for a get, update or create, and refuses any other
operation on it ([ADR 0889](adr/0889-a-pack-role-limited-to-the-people-its-holder-looks-after.md)).
A role's `mine` names, by object, the records of its pack that name its holder (`through` and its
user field `who`), the relations from them to the object (`path`), the states in which they count
and a window around their datetimes; the host holds a list of the object to the records those
lead to in its own query (one subquery, the account and the window bound once), finds no other
for a get or update or in a write's relation values (not found, as for a missing id), refuses creating the object or a naming record and any change to a field
that decides the reach, and refuses any other operation
([ADR 0755](adr/0755-the-mine-reach-for-pack-roles.md): Jobs' crew on the jobs it has a crew place
on, a week either side of the visit). One change to a deciding field can be declared: a reach's
`retime` lets a tool it names, called by the account as a person, move the window's times to a
time ahead of now, inside the declared days, written with who moved it
([ADR 1840](adr/1840-a-role-held-to-its-own-records-moves-a-time-through-one-tool.md): a tradie
moving their own visit to an offered time). A tool may name several permissions, any one of which opens it.
A pack may declare a tool permission **restricted**
([ADR 0625](adr/0625-restricted-pack-permissions.md)): a tool naming only restricted permissions is
held by admins and by a grant of it, never by a member's or viewer's own role or by a pack role,
and is never called by an automation or another extension's code (Rostering's `rostering:manage`;
pay in step 6). A human admin grants it, never to their own account.
A pack may also declare **device roles** (`deviceRoles`,
[ADR 0781](adr/0781-a-device-as-a-caller-the-device-audience-and-device-roles.md)), held by an
enrolled device of use `role` rather than an account: the role's tools (open to the `device`
audience only, permissions no staff role, grant or restriction names) and `device.heartbeat` are
all the device may do; `ctx.caller` is `{ kind: "device", deviceId, name }`, and the tool's calls
run as the extension. The contract check and install refuse a runtime extension's.
A pack's text field may be **restricted** to one of its restricted permissions
([ADR 0811](adr/0811-restricted-fields.md), stage 54 step 2): it gets no column and is no registry
field, its value is kept in `core_restricted_value` (migration 1190, `records/restricted.ts`), so
no `rec_*` view, list, search, export, dashboard, summary, timeline or audit row holds it. The
record's customer writes it and reads their own through the seam (`visibility/writes.ts`,
`visibility/records.ts`); staff read it only with `record.readRestricted`, from the declaring
pack's `humanOnly` tool that names the permission, called by a person, every read audited. Erase
and purge delete the author's values; `extension.dropHidden` drops a dropped field's.

**Permission grants** ([ADR 0449](adr/0449-permissions-granted-one-by-one.md)). A human admin
grants a staff account named permissions on top of its role (`user.setPermissions`,
`core_user.granted_permissions`, migration 0471): `records:publish`, `orders:refund`, and pack
tool permissions a pack declares `grantable` (Bookings' `bookings:desk`, with plain words for the
admin in `grantableLabels`). Read in the pack role's statement on every call; additive to the role,
and to a pack role for pack permissions only (core ones are refused to such an account, and a
permission a role holds cannot be grantable, ADR 0600); judged beside an operation's `actors`, so a
grant never lets an AI actor publish.

### Orders

An **Order** is a base record in core
([ADR 0427](adr/0427-orders-are-priced-by-the-host-and-paid-only-by-a-verified-payment.md),
`packages/core/src/orders/`). `order.start` takes records and quantities; the host reads each
price from the record, in the deployment's one currency, and stores amounts as integers in the
minor unit. The order's state machine is fixed in core and held by the transition engine. Its
moves to `paid`, `part_paid`, `expired` and `refunded` are `host` moves: the code that makes an
order paid is `applyVerifiedPayment`, a function the payments gatekeeper's verified webhook calls,
or `applyOtherPayment` (paid another way, below), never an operation. The verified one is idempotent by the provider's event id, records a payment that
does not match or arrives late without moving the order, and tells staff. An order may be paid by
a deposit and a balance due by a date; nothing is scheduled or charged automatically.

Buying needs no account ([ADR 0428](adr/0428-buying-without-an-account.md)): a guest gives an
email address, the order belongs to the Person it matches or creates, and the guest reaches that
one order again with a token of which only the hash is stored. `order.start`, `order.view` and
`order.checkout` are the only operations open to the public.

Payments ([ADR 0429](adr/0429-payments-gatekeeper-verified-events-and-refunds.md)) go through
`gatekeeper-payments`, one gatekeeper with Stripe and a fake provider behind a provider-neutral
interface, on the org's own account. Since stage 73 step 4 it is a module of the connections
process (`apps/runner/src/connections/modules/payments.ts`): a business's Stripe keys are set through
its configurator (`setStripeKeys`) and sealed in `core_connection_secret`, opened only in that
process; on a host of one business the process's own `STRIPE_*` stand in until then, and on a host
of many none do. `order.checkout` opens the provider's hosted page for what `chargeFor` says and
sends the buyer back to a listed origin; coming back changes nothing. The gatekeeper verifies the
provider's webhook and stores the event with its id, in one transaction with the
`connection-event` job that delivers it: the job records it in `core_payment_event` and applies it
with `order.applyPaymentEvent { provider, eventId }`: the operation reads the event the host
stored, so no input can describe a payment, and retries on `order_stale`. Its refunds and other
actions are journalled in `core_connection_action`; the fake provider's books are the bound fake
resource's own rows in `core_connection_state`. The minute cron expires
unpaid orders and applies anything left; the daily maintenance tells admins about late payments
and overdue balances. A refund is the gatekeeper's outbound action `payments.refund`, always
reviewed and approved only by a person with `orders:refund`; the order is `refunded` when the
provider confirms. The host's own calls (a checkout, the confirmation email) use
`IntegrationRuntime.callAsHost`. An order's move hook confirms and releases its places
(`orders/holds.ts`), and each move posts on its Person's timeline.

**Card readers** (stage 50, [ADR 0774](adr/0774-card-on-a-reader.md)). The gatekeeper also takes
cards in person on readers driven from the server: `registerReader` and `removeReader` are its
actions `payments.reader.register` and `.remove`, which a person approves; `presentPayment` puts
an order's amount on a named reader (an observation, keyed per presentation so a retry charges
once) and `cancelPresented` clears it. Every reader call is the host's own call only, and core
always reviews the two reader actions (`READER_KINDS`): only a human admin approves one. A
payment on a reader arrives as the same verified `payment` event (its reference as both
`checkoutRef` and `paymentRef`); a reader's action that took no payment is a `reader` event. The
fake provider has fake readers with a page each (Tap card, Decline, Cancel). The host's half (the
operations, the `reader` checkout kind it matches on, the till) is the stage's later steps; until
then the host ignores `reader` events.

**Tax at checkout** ([ADR 0479](adr/0479-tax-at-checkout.md), `orders/tax.ts`). Prices are
tax-inclusive. When a human admin has turned it on and the lines' objects declare a product tax
code (`sellable.tax`, overridable per object in Settings → Your business → Order settings), `openCheckout` splits the
payment over the lines in proportion and sends each share with its code, and an event's place,
to the gatekeeper, which asks Stripe for automatic tax (a performance location for an event).
The verified payment carries the provider's tax; `applyVerifiedPayment` stores it on the payment,
the lines and the order, after checking it fits what was asked, and never works one out. The
amount charged is unchanged, so the match rule above holds. Otherwise the checkout is exactly as
before.

**Adjustments and the pricing seam** (stage 34, ADRs
[0690](adr/0690-adjustments-on-orders-net-lines-and-the-pricing-seam.md) and
[0691](adr/0691-staff-discounts-orders-discount-the-limit-and-approval-above-it.md),
`orders/adjustments.ts`, `orders/staff-discounts.ts`). Money off is an adjustment, kept by the
host in `core_order_adjustment`: on a line, or on the whole order and spread over its lines in
proportion. Each line keeps its price (`line_total`) and its share (`line_discount`); the order's
`total` is what is owed after adjustments and `discount` their sum, so the checkout, its tax
shares (split over the net lines), the deposit rule, the amount a verified payment must match and
what a refund gives back all read the net. An order is priced through one seam: `priceLines`
reads the records, then `applyAdjustments` takes the adjustments off; `createOrder` and every
change to a pending order's adjustments go through it. Today only staff give one:
`order.adjust` / `order.unadjust` (`orders:discount`, grantable, admin by default) on a pending
order whose checkout has not opened, with a reason. Within the limit a human admin sets
(`discountLimit`, a percentage and an amount per order, nothing until set) it applies at once;
over it the call waits in Approvals (the operation's `reviewWhen`, judged again on the handler's
read), an AI's always waits (and so does its `order.unadjust`), only a human admin approves, and
the order's checkout cannot open while a person's waits. The database refuses a new total once a
checkout is recorded, and a checkout for a price that changed meanwhile (migration 0951). A discount cannot take an
order to nothing yet.

**Codes and members' prices: the order's deal** (stage 34 step 4,
[ADR 0693](adr/0693-the-discount-behaviour-codes-automatic-prices-one-deal-limits-held-by-the-database.md),
`discounts/deal.ts`, `discounts/uses.ts`, `orders/codes.ts`). A pack declares discounts with the
`discount` behaviour (below); the host works out the order's one **deal** inside `priceOrder`,
after `priceLines` and before the goods rules: every live automatic discount the buyer qualifies
for and the code given (the buyer's only input: a word), the one taking most off (a tie goes to
the automatic one). A guest gets only what anyone gets; a signed-in customer and staff buying for
a Person get members', new customers', organisation and tag prices (folded addresses as one
person). The deal never touches a delivery, never makes an order free and never leaves less to
pay than the order setting `minCharge` (50 minor units by default); free postage is then
decided on the goods' net. It is written as one `code` or `automatic` adjustment per line, staff
discounts going on top (`liveAdjustments` orders the deal first), and a **use** in
`core_discount_use` (migration 0953): held in the order's batch, used when paid, released when it
ends unpaid or its code changes, kept after a refund. A trigger refuses a use past the
discount's total, a code's own, or a Person's limit (copied onto the use as the host read them),
so of two orders at once at the last use one exists; the refusal reads as the one answer a code
that does not apply gets ("not valid here", `rule: "code_not_valid"`, the reason for staff only).
`order.start`, `order.startHeld` and `order.quote` take `code` (the quote holds nothing);
`order.applyCode` / `order.removeCode` change a pending order's code before its checkout opens
(the buyer, staff, or a guest with the token); `discount.check` checks a code against a basket,
read-only, not for an assistant. Public operations have no rate limit yet (a platform gap);
customers' calls are limited per account and operation.

**Goods, delivery and the quote** (stage 37 step 3, ADRs
[0682](adr/0682-goods-on-an-order-where-sold-the-channel-and-the-delivery.md),
[0683](adr/0683-order-quote-a-public-dry-run-of-the-host-s-prices.md) and
[0685](adr/0685-postage-priced-by-the-host.md), `orders/goods.ts`). A sellable object may declare
`goods: { soldIn? }` (where its records are sold: a select of `online`, `in_person`, `both`, read
through its item) or `delivery: { kind, freeOver?, countries?, active? }` (an option of kind
`post`, `collect` or `here`). Every order is priced by `priceOrder`: `priceLines` over the lines
and the delivery the caller chose in `delivery` (added as the last line, quantity 1), then the
order's deal (above; free over then counts the goods' net after it), then
`applyGoodsRules`, which refuses goods without a delivery, a delivery without goods or among the
lines, works out the **channel** (`online` for post and collect, `in_person` for here; written on
`core_order.channel` once, never the caller's), refuses a goods line not sold there
(`not_sold_here`), a post delivery without an address or outside the option's countries (`*`:
every country no other post option names), and prices postage: the option's price, or nothing
when the goods reach its free over. `createOrder` writes the delivery and a post delivery's address
to `core_order_delivery` (migration 0932: in no view, fixed but for the erase, which blanks the
address); `order.delivery.get` reads it one order at a time (staff audited, the buyer, a guest's
token). At checkout with tax on, the address is the place of the goods and delivery lines, and the
host's copy of what it sent leaves it out. A paid `here` delivery grants nothing; post and collect
grant what the option's object declares (a shipment). `order.quote` (staff, customers, the public;
read, holds nothing) runs `priceOrder` in quote mode: the same refusals, with what the buyer still
has to do (delivery, address) and what is sold out or short reported in `problems`, and each stock
line's availability as `show` allows.

**Paid another way** (stage 34, [ADR 0694](adr/0694-an-order-paid-another-way.md),
`orders/payments.ts`, `orders/refunds.ts`). The second door into paid: `applyOtherPayment`, a
function beside `applyVerifiedPayment` that writes a payment row the host makes (provider `host`,
id `opy_…`) and moves the order through the same settle path (paid or part paid, the move hooks:
grants, holds, `sellable.moves`, one-per-Person uses). Every payment row has a `method`:
`provider`, `recorded` (with `recorded_kind`, `recorded_by`, `received_on`, `reference`), `stored_value` (credit or a gift card, below) and `voucher` for a later step, which the database
refuses until its ledger exists (migration 0952's guard also refuses a recorded row without who received it, a reversal that does
not undo exactly one recorded payment, and any edit of a host row). Today one operation calls it:
`order.recordPayment` (the restricted core permission `orders:payments`, human only), any amount up
to what is owed, on the Person's timeline, admins told over `recordedPaymentNotice`.
`order.reversePayment` undoes one entered in error with a second, negative row and moves a paid
order back to `part_paid` (what it granted stays). A drop-in (`sellable.moves`) is paid in full or
not at all, and its payment is reversed only once its booking is cancelled. Refunds go back the way the money came:
`order.refund` sends the provider's payments and puts credit's part back in the host; a recorded one is paid back by a person and
recorded with `order.recordRefund` (`orders:refund`, human only, nothing sent). `rec_order_payment`
and `rec_order_refund` report payments and refunds by method. Stage 35's invoices and the till's cash call the same function from
their own operations.

**Credit and gift cards** (stage 155, ADRs [2150](adr/2150-credit-is-a-ledger-that-only-grows.md)
to [2154](adr/2154-what-the-business-owes-in-credit.md), `packages/core/src/stored-value/`,
migration 2350). One ledger that only grows (`core_stored_value_entry`) behind one balance for each
person and currency and one for each gift card; triggers keep the balance and refuse it below zero.
`order.checkout` holds the buyer's credit (`stored-value/pay.ts`) and opens the page for the rest;
the paid order spends it, a closed one gives it back, and an order it covers is paid with no page.
`order.toPay` says what a checkout would charge, and the `web-pay` block shows it at every checkout.
Not for a plan, an invoice or a gift card. Staff: `credit.get`, `credit.give` (over the limit in 30
days it waits for an admin), `credit.takeBack`, `order.useCredit`, `order.refundAsCredit`,
`credit.report`. The member: `credit.mine`, `giftCard.add`. Gift cards: `giftCard.forSale`, `giftCard.buy`,
`order.applyGiftCard`, `giftCard.list`, `giftCard.resend`; the code is made as the email is sent and
only its hash is kept. The minute's job (`runOrdersTick`) sends the cards that are due, takes off what
ran out and gives back what a page nobody paid was holding.

**Joining fees and late payments** (stage 160, ADRs
[2200](adr/2200-joining-fees-are-records-and-taken-with-the-first-payment.md) to
[2203](adr/2203-owes-money-is-one-list.md), `packages/core/src/owing/`,
`packages/core/src/subscriptions/fees.ts`, migration 2400). A plan's joining fees are records its
sellable object names; the quote and the start work them out, and the first order has a line for each.
`addPendingCharge` is how any rule asks for an amount with the person's next payment: a row first, given
to the provider as an invoice item by the minute's job, taken by the order the paid invoice makes. A
renewal that fails is a row owed until it is paid; the email, the fee, the hold (`person-stops/computed.ts`),
the children and telling staff are settings, and nothing new happens until one is set (`owingInUse`).
Staff read it all at `/owing` (`owing.list`) and on a person's page (`owing.get`).

**Contracts, notice and leaving** (stage 161, ADRs
[2210](adr/2210-what-leaving-takes-is-kept-on-the-subscription.md) to
[2215](adr/2215-emails-about-a-plan-are-the-hosts.md), `packages/core/src/subscriptions/leaving*.ts`,
migration 2410). A plan object names where it says these things (`sellable.recurring.leaving`), and
`leave_terms` keeps them on each subscription when it starts. `leaving-terms.ts` is pure: from the
subscription's schedule it works out the last day, every payment until then and the fee, and both the
screen (`subscription.leaving`) and the cancel use it. `subscription.cancel` writes a
`core_subscription_leaving` row, then asks the provider for one end (`cancel_at`), and
`subscription.leavingSweep`, run beside the price moves every five minutes, asks again for an end the
provider has not shown, puts the leaving fee on the last payment, ends plans that stop and tells people
their contract is about to end. Its emails are `core_subscription_mail`. `start-later.ts` is the day
somebody chose to start.

**Members pause themselves** (stage 162, ADRs
[2220](adr/2220-what-pausing-takes-is-kept-on-the-subscription.md) to
[2224](adr/2224-special-reasons-to-pause.md), `packages/core/src/subscriptions/paus*.ts`, migration
2420). A plan object names where it says who may pause, how long, how often and what it costs
(`sellable.recurring.pausing`), and `pause_terms` keeps it on each subscription when it starts.
`pause-terms.ts` is pure: the lengths allowed, the yearly count, the fee by a day and the day a rule
stops applying. `rulesBroken` in `pause-standing.ts` judges a pause for a member, staff and a tool alike,
and `subscription.pausing` shows what the pause would come to, which `subscription.pause`, `.pauseUntil`
and `.unpause` check again before anything happens. The pause is a `core_subscription_change` of kind
`pause`, and `changes.ts` is still the only thing that asks the provider for it. `sweepPauses`, in the same
five minute run as leaving, takes the fee of a long pause at each usual payment date, puts a short one's on
the payment that starts it again and moves a pause with no set end on. `pause-release.ts` cancels the
bookings inside a pause once the provider has it, each minute and after each payment event. A special reason is asked for
(`core_subscription_pause_ask`) and staff answer.

**Telling members about a change** (stage 188, ADRs
[2480](adr/2480-telling-people-about-a-change-is-a-purpose-of-its-own.md) to
[2483](adr/2483-what-the-business-said-is-kept-for-people.md), `packages/core/src/notices/`, migration
2680). A person with `notices:send` sends a notice (`core_notice`) to people worked out when it goes
(`audience.ts`, `start.ts`), a row each. The runner's minute step (`runNoticesDue`) sends it with the
purpose `service`, which needs no yes to news and offers, and follows each message (`follow.ts`). A new
price (`rise.ts`) judges each membership by itself: told now, told later or left out. The move is written
on the subscription (`plan-move.ts`) only once its payer was told, from the same facts their message
said, and until the day it gives them `leave()` asks no notice and no fee (`subscriptions/told-rise.ts`).
Guests of a class are told by email, or whoever brings them is (`guests/told.ts`). A rule with a day (`core_rule_change`) is written to its setting on that day, and a booking made
before is read with the setting as it was (`records/rule-changes.ts`). Members read it all with
`me.notices.list`.

**Subscriptions** (stage 32a, ADRs [0485](adr/0485-recurring-billing-the-provider-runs-the-schedule.md)
to [0487](adr/0487-the-payer-and-the-holder.md), `packages/core/src/subscriptions/`). The provider
runs the schedule: it keeps the card, charges each period, retries and ends the subscription; the
host stores no card and schedules no charge. A plan is a sellable object that declares
`recurring`. `subscription.start` records a `core_subscription_checkout` and opens the provider's
page through the gatekeeper (`createSubscriptionCheckout`). For each subscription webhook the
gatekeeper verifies the signature, then reads the subscription (and the invoice) from Stripe now,
with a pinned API version, and delivers that read (`kind: "subscription"`); a subscription the read
shows it did not start, or cannot read, is answered 200 and counted, never retried. The host
applies it in `order.applyPaymentEvent`: the first read makes `core_subscription` from the checkout
it names; later ones move it, as the host, unless the record moved from a later read already or has
ended (events arrive in any order). A read whose price, currency or interval was changed at the
provider applies only what reduces what the member holds. A paid invoice with money on it is an
order born paid, one per invoice, with the period's dates and the provider's tax, flagged when not
paid as agreed (`subscriptions/periods.ts`); its refund is
`order.refund`, and the gatekeeper credits the invoice with a credit note linked to the refund, so
the tax given back is known. Cancel at the period's end and resume are the gatekeeper's actions
`payments.subscription.cancel` and `.resume`, which the host's own call applies at once and an
agent's waits on a person; the record changes only when the provider's event says so. The portal
(`subscription.portal`) is the provider's, for the card and invoices only, and the gatekeeper opens
it only for the host's own call. Staff ending or keeping going someone else's need
`subscriptions:manage`. A subscription keeps its
payer and its holder apart: billing follows the payer, what it grants the holder; staff may start
one held by another Person (`holderPersonId`, a parent paying for a child), and a customer one held by a child
linked to them now (ADR 2231). A plan whose `recurring` declares `grants` gets one record of the granted
object for the holder, made by the host in the verified event's batch that first reports the
subscription running and moved with every later read, its `until` the moment it stops giving
(`subscriptions/grants.ts`, `core_subscription_grant`, migration 0580, ADR 0510). One free trial
per holder per plan object ([ADR 0489](adr/0489-one-free-trial-per-person-per-plan.md),
`subscriptions/trial.ts`, migration 0531): only for a proved holder (a signed-in customer, or
staff with `subscriptions:manage` for a Person; a guest pays from the start, or confirms their
address with a code on the plan when "anyone starting a subscription" is on, ADR 0459), held by the
checkout (`core_subscription_trial`, a trigger refusing a second unreleased hold, so two starts at
once give one trial), released only when the gatekeeper says its page expired uncompleted
(`getSubscriptionCheckout`), and used when the provider's verified event confirms it. "Per
holder" and the intro offer's "per Person" count every Person sharing a folded address (`a+1@x`
and `a+2@x`, one in the Trash too; [ADR 0692](adr/0692-one-person-per-folded-address.md), #225):
the folded form is an expression over `core_person_emails.email` with an index (migration 0955;
`foldedSql`, nothing stored), `samePeople` (`customers/accounts.ts`) is the subquery the checks
read, and migration 0955's triggers refuse a second hold by such People. A trial page goes back
only to whoever opened it for the same holder. A person
merge moves subscriptions and trials to the survivor. With no event, past due gives access for 30
days of failing, and an active one past its period keeps access while staff are told the events
are not arriving (the minute cron, `subscriptions/sweep.ts`). Staff end one at once
(`subscription.cancel` with `now`) and see subscriptions in the admin's Subscriptions section
(all, trials, failing, ending) and on a Person's page. A new member may end a membership in the
business's **cooling-off period** for a full refund, each refund approved by a person (stage 44 step
7, ADR 0647, below under Agreements). **Continuation offers**
([ADR 0491](adr/0491-continuation-offers.md), [ADR 0492](adr/0492-a-continuation-replaces-the-trial.md),
`subscriptions/offers.ts`, migration 0532) move subscribers from another platform:
`subscription.offer.import` (a person with `subscriptions:manage`, `cos subscriptions offers
import` on the import door) writes `core_subscription_offer` rows (an address matched to its one
live Person, a plan, the paid-up date) with a dry run, the address as the key and conflicts kept;
`subscription.start { offerId }` takes one only for the customer signed in as that address, opening
the provider's page free until the date (`trialEnd`) and never with the plan's trial; the offer
holds that page (a trigger refusing a second, so two takes open one) until the provider says it
expired, and the verified event that makes the subscription marks it taken. Every change to an
offer is made from a current read (its `version`, refused by a trigger otherwise), so a take, an
import or a withdrawal that raced another fails whole; an offer whose plan record is gone follows
to the object's only live plan, or the member is told to ask and staff are told. A holder with an
open offer on a plan object, or a subscription from one that has not ended, gets no trial on it
(`noTrial: "continuation"`); after that the one-trial rule applies. The report
(`subscription.offer.list`, `.export`; the Subscriptions section's Continuation offers) lists who
took theirs and when they are charged from.

**Finance** (stage 52, steps 1 to 4 built: ADRs [0790](adr/0790-finance-periods-the-business-day-and-the-monthly-close.md),
[0791](adr/0791-the-figures-for-the-books-book-entries.md),
[0793](adr/0793-payout-reads-through-the-payments-gatekeeper.md),
[0794](adr/0794-finance-read-and-finance-close.md) and
[0796](adr/0796-day-summaries-and-the-first-reports.md), `packages/core/src/finance/`, migrations
1150, 1151 and 1153).
Core, not a pack: the figures for the books are read from orders, payments, refunds, payouts and
stored value. Every date is a business day, local in the organisation's zone (`finance/day.ts`). The
business closes each calendar month (`finance.close`, a person with `finance:close`) once it has
ended and the month before is closed (held by `core_finance_period`'s triggers for every writer,
the first month fixed by the first close): one batch, guarded by what it read (`core_finance_guard`,
`finance_changed`), writes a version of the month (`core_finance_period`) with its book entries and
lines (`core_finance_entry`, `core_finance_entry_line`: one per business day, payout, held balance
or late arrival; balanced, keyed the same in every version, fingerprinted), its report rows
(`core_finance_row`) and every source it counted (`core_finance_counted`, so a source is counted in
one month only). Triggers keep a closed version as it was for every writer (an erase may only
replace a row's person). The close never refuses a money event: what arrives for a closed month is
counted in the first open month, marked as belonging to it. Reopening (`finance.reopen`, with why)
keeps the version; closing again writes the next. A month keeps the zone it was closed in. The
tables are in no `rec_*` view. `finance:read` and `finance:close` are admins' and grantable; an AI
reads figures and never closes, reopens or changes the settings (`finance.settings.update`, a human
admin's). **Day summaries, Sales, Tax and Refunds** (`finance/book.ts`): a month's applied
payments (by `received_at`), late payments staff honoured (by `resolved_at`) and confirmed refunds
(by `confirmed_at`, migration 1153 indexes the three) are each split over the order's lines by their
net (`splitInProportion`), their tax over the lines by the tax each carries; a refund the provider
gave no tax for carries an estimate in proportion, marked (`tax_estimated:`). One `day` entry per
business day money moved (`money_in:provider` and `money_out:provider` against `sales:`,
`refunds:` and `tax:` lines), and the report rows, are made from the same shares, so the entries
add up to the reports. `finance.report` reads a closed version's rows or previews an open month or
any span of days; `finance.entries` lists a closed version's entries, paged (never a preview's);
`finance.export` (a person only) is one CSV per report (`finance/files.ts`, `csvText` shared in
`packages/core/src/csv.ts` with the pay export). **Payouts** (step 4, [ADR
0793](adr/0793-payout-reads-through-the-payments-gatekeeper.md), migration 1151): once a business
day the minute cron's `finance.payouts.sync` (the host's step) reads the provider's payouts and
what each settled through the payments gatekeeper (`listPayouts`, `payoutLines`: read only, the
host's own `callAsHost`, the bank destination never read) into `core_payout`, `core_payout_line`
and `core_payout_failure`, once each by the provider's ids and never rewritten (triggers), at most
20 provider calls a run, a backlog carried on from `core_payout_sync`'s marker (per provider and
account, reading from before the last pass that read everything, so no outage loses a payout); a
quiet minute is one keyed read. A payout the bank returned is recorded as failed whenever it fails,
from the `payout_reversal` line of the payout that pays it again. `finance/payouts.ts` matches each
line to a payment the books counted or a confirmed refund by the provider's reference and amount
(what matches nothing is listed with the reason, on `unmatched`; a payout's difference from its
lines on `payout_difference`), and makes one balanced `payout` entry per payout on its arrival day
and the Payouts report (with what is not yet paid out); a payout read after its month closed is
counted late in the next. A closed version keeps each payout's row and its unmatched lines; matched
lines are read from `core_payout_line`. Money owed, Unearned,
Members, held balances and the screens are the stage's later steps.

**`capacity`** (stage 26, ADRs 0430 to 0433). An object names its places field and, optionally, a
pool (a relation to a parent object with a capacity, one level). The host keeps a counter per record
in `core_capacity`, created and updated by `record.create`, `record.update` and the import in the
record's own batch, and backfilled by the reconciler. A claim (`core_capacity_claim`) is three
statements queued in the owner's batch with no read first: `held + n` on the record's counter and on
its pool's, and the claim row. A CHECK and a trigger refuse a counter past its places, so the whole
batch, order included, is not applied; the refusal is `invalid_input` with the numbers, naming the
counter that refused. Confirm and release are three statements each, idempotent, with no clock: the
owner (an order, from stage 25) calls them. Records carry read-only `held`, `taken` and `available`;
`capacity.get` gives staff the numbers and outsiders only what `show` allows (and, on a record a
waitlist waits for, how many wait and its cut-off, never who: ADR 0433's 2026-12-10 amendment);
`rec_capacity` and `rec_capacity_claim` are queryable.

**`stock`** (stage 37, [ADR 0680](adr/0680-the-stock-behaviour.md), `packages/sdk/src/stock.ts`,
`packages/core/src/stock/`). Things counted on a shelf. The count is capacity's counter: a record of
a stock object gets a `core_capacity` row with nothing on hand, and `places` moves only with a
movement in the append-only ledger `core_stock_movement` (migration 0930: a place on every row,
triggers refusing update, delete and replace, one `opening` per record), written in the same batch
with no read first. On hand is `places − taken`, available is on hand less `held`; records carry
read-only `onHand`, `held` and `available`. An order's stock line claims as a capacity line does;
the paid batch writes one `sold` movement per line (one statement) before the confirm, and nothing
gives confirmed stock back but a return. `stock.opening` and `stock.adjust` need the core
`stock:adjust` permission and an AI's call waits for a person; `stock.get` tells outsiders only
what `show` allows; `stock.movements` and `rec_stock_movement` read the ledger. The reconciler
refuses adding `stock` to an object that has records, or taking it off one, so every stock counter
started with nothing on hand.
A record sold from one place may be **counted as** a record kept at places
([ADR 1930](adr/1930-a-thing-sold-is-counted-as-one-of-stocks-parts.md),
`packages/core/src/stock/counted-as.ts`): `stock.countAs` points its counter at the other's through the
pool columns and names in `core_capacity.sold_from` the place its sales come off first. Every read
(`stock.get`, a quote, the view's values, the low-stock check) then answers with the other's
numbers, a paid order's movements are written there, split over places when one is short, after a
statement that locks the counters, and a CHECK refuses any movement on the record itself.

Counting is a business's choice (stage 185). An object with `stock.startsOff` starts with a counter that
has no number of places, so any sale holds; `stock.count` starts and stops it, and `stock.return` puts
back what a line sold ([ADR 2451](adr/2451-a-shop-counts-what-it-chooses-to.md)). A places object may be
at a location (`stock.placesAt`): a sale comes off the place of the location it was made at
(`core_order.sold_at`, else the order's own) before any other, and `stock.get` takes a `location`
([ADR 2452](adr/2452-each-location-has-its-own-stock.md), `packages/core/src/stock/places.ts`). A timed
move may wait for one to be had, `states.after` with `ifFree`
([ADR 2450](adr/2450-told-when-there-is-one-to-be-had.md)).

**`lends`** (stage 185, [ADR 2453](adr/2453-things-lent-and-brought-back.md), `packages/sdk/src/lends.ts`,
`packages/core/src/lends/`). A record that lends one thing to one person, beside its `occupies` and
`states`. As it is made the host picks a free unit, says when it is due and what it costs, and puts that on
the person's next payment, in the batch. One kept by the week or month is charged as each starts, by the
minute step, until it is given up or there is no payment to put it on. Late is told once and never charged:
`lend.charge` is a person's press. `lend.options` says what is free and what it costs somebody. Gear that
names what is lent (`gear.lend`) keeps one with the booking, and gives it back when the booking goes
([ADR 2454](adr/2454-lent-and-bought-with-a-booking.md)).

**`stockMoves`** (stage 37 step 2, [ADR 0681](adr/0681-stock-moves-a-record-s-state-moves-stock.md),
`packages/core/src/stock/moves.ts`). A record's state moves stock:
`stockMoves: { move: "add" | "remove" | "set", on, quantity, when, through?, kind?, unitCost?, note? }`.
When the record enters `when` (a state nothing leaves), the transition engine (`records/lifecycle.ts`)
writes a movement of its `quantity` on the record `on` points to, in the move's batch, for every
actor: a receipt `received` adds (`received`, with its unit cost), a write-off removes
(`written_off` or `used`), a transfer between places removes where it leaves and adds where it
arrives (`moved_out`, `moved_in`, ADR 1890), a count line sets on hand to the number counted (`counted`, the
difference from on hand worked out as the batch commits). With `through`, the state is another
record's (a count's `applied`) and all its live lines move at once. Three statements whatever the
number of lines (up to 500), the lines as one JSON parameter; too few on hand, or a count below what
unpaid orders hold, fails the batch with the counter's numbers. Every move into `when` is the
host's, made through the pack's person tools (`humanOnly` or `personApproves`), so an AI's waits
for a person. What fed a movement cannot change afterwards, a moved record's lines cannot be
added, changed or restored, and guards in both batches (the line's on its parent's history, the
apply's on its lines) refuse a line written while its count is applied. A runtime extension cannot
declare it.

**`discount`** (stage 34 step 4,
[ADR 0693](adr/0693-the-discount-behaviour-codes-automatic-prices-one-deal-limits-held-by-the-database.md),
`packages/sdk/src/discount.ts`, `packages/core/src/discounts/`). Records that are discounts:
`discount: { kind, percent?, amount?, live, automatic?, code?, codes?, who?, plans?,
organisations?, tag?, objects?, records?, from?, until?, totalUses?, perPerson?, minSpend? }`, each
a field of the object (`codes` names another object of the pack whose records are promo codes,
with an optional use limit per code). The host reads the record when it prices an order (the
deal, above) and enforces every rule; the pack never touches an order. A live state is entered
only by a person: by `["host"]` through a person's tool, or by staff writing a state field that is
`personApproves`; nothing is created live; and a non-person's change to a live discount, its
restore from the Trash, and any write of a promo code record wait for a person
(`records/person-approves.ts`). Not on a sellable, stocked or capacity
object. A runtime extension may declare it. `codes.hashed: true` (stage 34 step 5,
[ADR 0699](adr/0699-the-offers-pack-and-single-use-codes-kept-as-their-hash.md)) keeps each code
as its hash (`codeHash` in the SDK: `#` and 224 bits of SHA-256 of the folded code): the host
refuses any other value in `word` and hashes what a buyer types before its indexed lookup, so a
generated code is never in a record, a view, a query or the audit log; `order.start`,
`order.startHeld`, `order.quote`, `order.applyCode` and `discount.check` keep a typed `code` out
of the audit row (`auditRedact`). The **Offers pack** (`packs/offers`) declares the discounts
(`offers.discount`: promo codes, members' prices, customer rates; live only through its
`personApproves` tools with `offers:manage`) and the single-use codes (`offers.code`, hashed, made
by a person's `humanOnly` `generateCodes` and shown once). A non-person's change to a discount in
any state but its initial one waits for a person (`records/person-approves.ts`); a waiting call
that names a discount keeps its terms as asked and says them in the approval, and approving it is
refused if they changed since (`discounts/terms.ts`, `approval.approve`); a person's own tool's
writes of its extension's records are not queued again by the approval policy (`pipeline.ts`,
`personsOwnRun`), the deploy floor aside.

**Low stock** (stage 37 step 2, ADR 0681, `packages/core/src/stock/low.ts`). When a write takes a
stock record's on hand to or below its reorder level (`stock.reorderAt`), the staff who hold the
pack's `stock.notify` permission (else the admins) get an in-app notice, once until it rises above
again. Every write that changes on hand (opening, a correction, `stockMoves`, a paid order's sale in
`stock/sold.ts`, a changed level) notes its records; at the end of its batch (`beforeCommit`) four
statements per object end the crossings of records now above, begin one (`core_stock_low`,
migration 0931) for records at or below, tell each keeper of a crossing not yet told and mark it
told. A fixed role's account is told only of objects its role reads.

**`allowance`** (stage 32b, ADRs [0493](adr/0493-the-allowance-behaviour.md) and
[0494](adr/0494-which-holder-pays-and-what-happens-to-uses.md), `packages/sdk/src/allowance.ts`,
`packages/core/src/allowance/`). An object `holds` uses (a pass, a membership: its Person, uses per
total, week or month or unlimited, its dates, live states, zone, and `spendsOn` with conditions) or
`spends` them (a booking: its Person, the holder field, the states that spend and give back, its
time `at` one relation away, fields the host copies onto it and the local weekday and minute).
record.create, record.update and the import spend in the spender's batch when it moves into a spend
state and give back on a return state, and spend again when what the spender points at changes (a
class rescheduled); the holder's terms (`core_allowance`) are derived in SQL from its stored record
in each write's batch and by the reconciler. Another pack's holder pays only where the spender's
`paidBy` lets it. A
spend is three statements with no read of the count: a counter per holder per period
(`core_allowance_period`, the limit copied from the terms), `used + 1` on it, and the use
(`core_allowance_use`); a CHECK and triggers refuse past the limit, or a holder not the Person's,
not live or not valid at the spender's time, so the whole batch fails (`invalid_input`, `rule:
"allowance"`). Periods are named by their local start in the holder's zone (`time/local.ts`).
Holders carry read-only `used` and `left`; `allowance.get` reads a period; `rec_allowance`,
`rec_allowance_period` and `rec_allowance_use` are queryable. Since stage 49 step 5
([ADR 0764](adr/0764-appointments-in-the-bookings-pack.md)) a condition may compare a fixed word
(`value`: what every record of the spender is, "sessions") instead of a spender field, `empty:
"none"` makes an empty holder field allow nothing, and a spender may copy a related record's own
id (`copy: { serviceId: "service.id" }`).

**Agreements** (stage 44, ADRs [0640](adr/0640-agreement-documents-versions-nobody-changes-published-by-a-person.md)
and [0641](adr/0641-agreement-points-a-pack-declares-documents-a-person-attaches.md),
and [0642](adr/0642-acceptances-a-record-nobody-changes-and-who-may-agree-for-whom.md) and
[0643](adr/0643-health-answers-read-by-a-person-with-the-permission-every-read-audited.md),
`packages/core/src/agreements/`, `operations/agreement.ts`, `operations/agreement-acceptance.ts`,
`operations/agreement-retention.ts`, `packages/sdk/src/agreements.ts`; steps 1 to 5 and 8 built,
[0644](adr/0644-enforcement-nobody-pays-or-books-without-what-is-due.md) for step 3). The documents a business asks people to agree to are core tables, not records
(migration 0850), in no `rec_*` view: `core_agreement_document` (its kind, state and working copy),
`core_agreement_version` (each published wording and its terms, with the SHA-256 of everything it
holds, recomputed on read; triggers refuse every update and delete, an insert over an existing id
(so `INSERT OR REPLACE`) and an insert that does not match the working copy at its rev),
`core_agreement_point` and `core_agreement_rev`. Staff with `agreements:manage` (and the assistant
for them, through the gate) write the working copy; publishing it (small change or agree again, now
or from a date the minute cron honours), attaching it to points and retiring it are
`actors: ["human"]`, so no AI actor can do or queue them. An object marks where agreement may be
needed with the `agreements` behaviour (`point`, `label`, `suggests`, and `enter` and `person` for a
record a caller makes); in step 1 it is inert. Every publish, attach, detach, retire and scheduled
version taking effect bumps `core_agreement_rev`. Step 2 (migration 0851) adds
`core_agreement_acceptance` (one record that a person agreed to one version; triggers refuse
every change but settlement, merge and erase, for every statement shape, and check at insert
that the version is open, its hash was shown, a minor is not agreeing for themselves and a
guardian's link is live), `core_agreement_signature` (strokes), `core_agreement_answer` (health
answers: read only by `agreement.answers.get`, `agreements:health`, a person, every read audited
through the pipeline's `auditReads`), `core_agreement_minor`, and the `agreements` kind of
`core_write_guard`. `agreementsDue` (`agreements/due.ts`) is the one place that answers what a
Person must still agree to at a point; a batch that relied on it carries the guard on the
counter, so a change committed between the read and the commit fails it. Every acceptance goes
through `agreements/accept.ts`: `me.agreements.accept` (a customer, for themselves or a live
dependant) and `agreement.recordPaper` (staff, a person). Step 3 enforces it
(`agreements/enforce.ts`): `createOrder` (every order, `order.startHeld` included) and
`startSubscription` (a continuation offer included) ask at the points the bought objects declare,
and `applyTransition` asks when a caller's record enters a state its point lists (`enter`, for its
`person`; `keeps` names the states an object without `claims` keeps the entry in, and
`importMovesOver` leaves the record import's writes unasked: a pass given by hand, an enrolment
staff give and a ticket made by hand are asked, issue #281), never for the host's own moves; something due is `agreements_due`, and the batch carries
the guard (`agreements_changed` when the counter moved). A guest carries their acceptances in the
buying call (`agreements`), recorded with the order or the subscription checkout and no Person;
migration 0853's triggers give them the Person when the order is paid (or the checkout confirmed)
and delete them when an order closes unpaid. Step 4 (migration 0854,
[ADR 0645](adr/0645-the-copy-and-the-signed-pdf-host-mail-and-a-second-attachment.md)) sends the
**copy**: `core_agreement_copy` keeps, beside each acceptance, whether its copy went (the
acceptance never changes); triggers make the row when a person agrees (to the acceptance's own
address) and when a guest's acceptance settles to its purchase (to the address it was bought
with), and `agreement.copy.send` makes one for a paper form (an adult's to the Person's own address; a child's to the live parent or guardian staff pick, recorded as `guardian_id`, at that guardian's own address, ADR 0648, migration 0857; shown first by `agreement.copy.preview` and confirmed; a person
with `agreements:paper`); no caller names an address and none can be changed. Erasing that guardian clears their address from the child's copy and owes its scrub; erasing the child never takes the guardian's address. Idempotency keys are kept apart by the class of queue sending (`hostPurpose`), and an ordinary caller's by the caller the host names (`callerKeySpace`, issue #286), the copy's refused to any other, and a caller's `listSent` never shows the host's agreements, sign-in, orders or gift card mail.
`agreements/copy.ts` sends it after the commit, and the minute cron sends what did not go, through
`callAsHost` with purpose `agreements`: the host's own mail, applied unless the deploy-time floor
denies it, with a system origin so no AI's outbound check reads it, and the idempotency key
`agreement-copy:<id>` (a crashed send is retried with the same key; a new key only after a try
the gatekeeper proved was not sent; an unknown outcome is never retried). The email gatekeeper
attaches `agreement.pdf`, made by the PDF writer (`packages/pdf`, a package of its own: standard fonts, every
text a hex string, deterministic; shared since stage 35 with the invoice and receipt renderers, ADR 0737) from checked values (`validate.ts`), only for the host's
agreements queue (`isHostAgreementMail`) and only in the copy's shape; health answers have no
field there (the copy says they are in the app). The same writer draws the downloads
(`apps/app/src/server/http/agreement-pdf.ts`): `me.agreements.pdf` (a customer, their own and a
linked child's, also over the client-app binding), `agreement.acceptance.pdf` (staff, a person,
answers only with `agreements:health`, every download audited) and `agreement.version.pdf` (a
version's blank form for paper. Step 5 is the screens: base-layer blocks over a headless entry
in the typed client's runtime (`packages/client/src/agreements.ts`: `createAgreementsHooks`,
`agreementRefusal` and `withAgreements`, which read a buying or booking call's refusal and try
once more on `agreements_changed`, the form's checks and input, and `StrokeRecorder`, which records
a drawn signature in the host's stroke format within its limits). `web-agree` and `native-agree`
(the Agree form, the signature pad on pointer events or React Native's touch responder, and the
inline step; on a phone, each document on a screen of its own before the booking), `web-agreements-due` and `native-agreements-due` ("Before you go on") and
`web-my-agreements` and `native-my-agreements`. Bookings' drop-in and timetable blocks (web and
native), Memberships' passes and plans blocks, Ticketing's checkout and Courses' course page and
subscribe blocks (web; issue #292) show the step inline when the host refuses "Pay", "Book", "Buy",
"Join" or "Subscribe" with what is due; a visitor reads the words through
`agreement.guestVersions` (open to the public: only the versions in effect a guest is asked) and their
acceptances travel in the buying call.
A **child's ask** (migration 2080, `agreements/ask.ts`, `operations/agreement-ask.ts`,
[ADR 1900](adr/1900-a-child-asks-a-parent-to-agree.md)): `core_agreement_ask` holds one open ask for
each minor and `core_agreement_ask_mail` its emails, sent after the commit and by the minute cron
through the agreements queue; `settleAgreementAsks` closes an ask when nothing it named is due and
tells the child. A version's tick label and questions may have words for a parent
(`childTickLabel`, `childText`, with `{name}`), put together by `wordedForChild`
(`packages/sdk/src/display.ts`) for every screen and the PDF; who reads an answer outside the staff
is `mayReadAnswers` (`agreements/answers.ts`).
**Rules beside a document** (stage 178, migration 2580,
[ADR 2380](adr/2380-a-waiver-ends-on-a-day-and-its-rules-sit-beside-it.md)): `core_agreement_rule`
(months it lasts, who is asked, a witness, the document it is part of) and `core_agreement_place` (its
locations), read by `agreements/rules.ts`; an acceptance keeps its last day (`ends_on`), a witness is a
row of `core_agreement_witness`, and `agreements/waiver-mail.ts` emails once, 14 days before the end.
A guest signs from an emailed link (`agreements/links.ts`,
[ADR 2381](adr/2381-a-guest-signs-from-a-link.md)), on the public page `/waiver/<id>`, which a booked
guest's own link opens too (`operations/link-signing.ts`).
**Photos and emergencies** (`packages/core/src/care/`, `operations/care.ts`, ADRs
[2382](adr/2382-photos-are-two-questions-of-their-own.md) and
[2383](adr/2383-an-emergency-contact-and-care-details-are-read-one-person-at-a-time.md)):
`core_photo_consent` (only grows), `core_emergency_contact` and `core_care_detail`, in no `rec_*` view.
A pack's list gets marks only (`care.listMarks`); the words are read for one person at a time
(`person.care`, `person.careOnList`), each read audited. `care/enforce.ts` refuses a member's own booking
or purchase while a needed contact is missing.
Step 8 (migration 0855,
[ADR 0646](adr/0646-erase-merge-and-retention-for-agreements.md)) is **erase, merge and
retention**: erase (`agreements/people.ts`) deletes an erased Person's health answers, minor mark,
health notices and a buyer's acceptances on an unpaid order or unconfirmed checkout at once,
turns down and redacts a waiting copy's approval, and keeps the rest of each acceptance detached
(`erased_at`) for `agreement_retention` years (default 7, a human admin's setting); only staff with
`agreements:manage` find (`agreement.kept.find`, by address or name, audited) and open a kept one,
and may hold it (`core_agreement_hold`). The daily cron's `agreement.purgeKept` (a host step,
bounded, silent when nothing is due) deletes what is past the period with its copy row, signature
and answers; migration 0855's triggers refuse every other delete. A copy that ever reached the
email gatekeeper owes a **scrub** (`scrub_due_at`): the host asks each email-send gatekeeper the copy
reached (`via`), through its own agreements queue only (`callAsHost`, method `scrubAgreementCopy`), to drop the copy's journal
records, refuse any later send under its key and blank its history lines; a send in flight during
the erase is scrubbed after it. Merge moves acceptances unchanged (`agreement.mergePlan` counts
them for the preview). Step 6 (migration 0858, [ADR 0649](adr/0649-signing-at-the-desk.md)),
built with stage 51's step 1 (migration 1130, [ADR 0780](adr/0780-the-enrolled-device.md)), is
**signing at the desk**: a member signs on the business's own **enrolled device**
(`core_device`, `packages/core/src/devices/`): a tablet a human admin enrolled for one use
(`device.enrol`, `device.setUse`, `device.revoke`, users:manage and a person; every admin told),
whose credential (a cookie on the desk origin, an HMAC under `DESK_SECRET` in the host) rotates
at least daily, confirmed by use (the current one stays good until the device presents the next),
and revokes the device as a clone when a rotated-away one comes back after 60 seconds, and lapses after 30 days unused. A person with `agreements:desk` (a core permission
grantable even to a fixed-role account, ADR 0600 amended; a core screen in `screens.mine` for
them) starts a **desk signing session** (`core_agreement_desk_session`, `agreements/desk.ts`) for
one Person on a chosen device; the tablet claims it with a one-time code and gets a session token
that reaches only the five desk calls (`desk.claim`, `desk.documents`, `desk.accept`,
`desk.heartbeat`, `desk.finish`), each a public `deskOnly` operation: reached only from the
**desk origin**'s own handler (`apps/app/src/server/http/desk.ts`, its own hostname `desk.` before
the host's, set by `cos deploy`), never from the HTTP surface. The host keeps the limits (3
minutes idle, 20 in all, a bounded heartbeat, wrong-code lock-outs, one session per device) and
migration 0858 holds every desk acceptance to a claimed, open session for its Person. The
Acceptances list and the Person tab show how one was made and its **marks** (address changed
recently, created that day, a staff account's address; `agreements/desk-marks.ts`).

**The acceptance of a record** (stage 39 step 4, [ADR 0753](adr/0753-acceptance-of-a-record.md)):
an object's `agreements.record` declares a **record point**, asked for each record (Jobs'
`variation` and `signoff`): its customer, what is shown, what is held, and what accepting and
declining set. `agreements/record.ts` reads the record as a **snapshot** (its fields, fields
through a relation, its lists with a total, from the `rec_*` views) and its **fingerprint**
(SHA-256 of the canonical JSON); `core_record_acceptance` (migration 1071, a row nobody changes but
erase and merge) keeps both, the version of the wording at the point, who, how and the channel.
The accepting batch inserts it with a statement that re-checks the record's covered columns, with a
guard row that fails when nothing was inserted (`changed`), ends the hand-over, sets the record's
facts with `updateRecordAsHost`, and queues the copy (`core_record_copy`, sent by
`sendAgreementCopies` with the PDF of the snapshot). The schema reconciler builds the **hold**
(`agreements/hold-sql.ts`): triggers on the record's table and its held lists' tables that refuse
any change of what an acceptance covers (`core_record_held`). A pack's tool a person calls asks
`agreement.record.handover` (a one-time `/accept#token` URL on the desk origin, 15 minutes, its
SHA-256 kept; cos-runner is given the desk origin's address, never its secret) or
`agreement.record.office` (the customer's word, recorded as the office's). On the desk origin,
`handover.open` exchanges the token for a `__Host-cos-handover` cookie (an HMAC under
`DESK_SECRET`), and `handover.show`, `handover.accept` and `handover.decline` (public, `deskOnly`,
`hostInternal`) reach only that hand-over (`agreements/handover.ts`); their refusals come back
with 200, as screens the page shows. A crew account's limit (ADR 0755) holds those operations as
it holds `record.get`.

**A payer's own payments** ([ADR 1750](adr/1750-a-members-own-payments-and-notice-on-cancel.md),
proposed): `subscription.payments` (customer, their own as payer, through the seam; staff) reads
one subscription's paid periods newest first, from the orders `periods.ts` writes, and while it is
past due or unpaid since when, one period's price and when what it gives stops
(`subscriptions/payments.ts`: `failing_since` plus `PAST_DUE_GRACE_DAYS`). Nothing is stored for
it; the provider's next try and the card stay the provider's.

**Cooling off** (stage 44 step 7, [ADR 0647](adr/0647-cooling-off-a-new-member-ends-it-for-a-full-refund-a-person-approves.md)):
a plan's pack names a number setting of its own as the plan's cooling-off days
(`sellable.recurring.coolingOff`, a person's to change, 0 to at most 90, off by default; the
Memberships pack's `coolingOffDays`). `subscriptions/cooling-off.ts` is the one definition of who
may: a subscription started here without a continuation offer, inside the window (from the host's
record of the provider's confirmation to the end of the last local day, in the business's zone),
with something paid, once per holder (migration 0856's trigger), the days those kept on its
checkout at the start, for good. `subscription.coolingOff` (customer, their own as payer; staff)
answers it for up to 20 subscriptions in a fixed number of statements; the blocks show the button
only when it says so. `subscription.coolOff` (the payer, or staff with `subscriptions:manage`; a
person only) writes `core_subscription_cool_off` in its batch and, after the commit, asks the
payments gatekeeper to end the subscription now. A valid ask is made inside the window and fixes
a deadline seven days later (the gatekeeper's approval expiry, `DEFAULT_APPROVAL_EXPIRY_DAYS`);
asking again (the member inside the window, staff before the deadline) is a new request to the
provider (`askKey`) and never moves the deadline; while a cancel of it waits for a person at the
gatekeeper nobody may ask again, and every such cancel is kept
(`core_subscription_cool_off_action`). While it is open, any end the provider reports
(whatever its reason) is the cooling off's, bounded by the ask less a five-minute tolerance and the
deadline; one statement owes back each order paid up to the window's end or after the ask and up
to the end (`core_sellable_refund_due`, `entered: "cooled_off"`), the same bounds as the figure
shown; "paid" is the provider's time for a period's payment (`core_order.provider_paid_at`), not
when the host processed it. At the deadline the minute cron's `subscription.coolOffSweep` (a host
step; an idle tick invokes nothing) lapses an open one, rejecting every cancel of it still waiting
at the gatekeeper (one the provider shows ended waits a day at most for its event), and the
ordinary cancel works again; staff may finish a lapsed one (the window's payments only): the
provider is asked to end it (retried with the same key, admins told once if it cannot be done),
and the row is `ended` only in the batch of the provider's event that shows it ended. Once per
holder: the ask, the finish and the end check it before writing, and an end is always recorded
(one for a holder who used theirs lapses the row as not counted). The end's batch releases
nothing: `subscription.coolOffRelease`, run by the minute cron in its own batch, moves the bookings
ahead the membership paid for, and the member's own waiting places it would pay for, into their
spender's `released` state (`allowance.spends.released`: Bookings' `cancelled_by_us`), 15 a step
and one step a minute tick (so the scheduled invocation stays under 1,000 statements),
then one summary email goes to the member, claimed before it is sent. The minute cron
asks the gatekeeper for each refund, which waits for a person with `orders:refund` (ADR 0429).
Nothing refunds a card on its own.

**Quotes, invoices and credit notes** (stage 35, ADRs
[0730](adr/0730-quotes-invoices-and-credit-notes-as-core-records.md) and
[0732](adr/0732-tax-worked-out-by-the-host-on-documents.md), `packages/core/src/invoices/`) are base
records beside Order: `core_quote`, `core_invoice`, `core_credit_note` and their lines (migration
1030), the base objects `quote`, `invoice` and `creditNote` in the field registry, staff only. A
**draft** has no number; staff with `invoices:write` (and the assistant for them, through the gate)
write it with `quote.*` and `invoice.*` (`create`, `update`, `addLine`, `updateLine`, `removeLine`,
`delete`). A line is a record for sale, priced by the host with `priceLines` as an order's line is,
or a typed line; every write moves the draft's `version` from the one read (compare-and-set) and
recomputes its totals. The host works out the **tax** on each line from the business's own rates
(the invoice settings), rounded half up, added on top or taken out as the document's amounts are
typed; the document's tax is the sum of its lines', by rate (`invoices/tax.ts`). A **number** is
given in the batch that sends or issues the document, by SQL against its series row
(`core_document_counter`, `numberStatements`): consecutive, never shared, none used by a failed
batch; a human admin sets a series' prefix and next number, which only goes up. Once sent or
issued, triggers refuse any change to what the document says, raw SQL included; only its state and
the host's bookkeeping fields move, and an erase only detaches the Person (`ON DELETE SET NULL`).
The **document event log** (`core_invoice_event`) is append-only and read by cursor
(`invoice.events`, `invoices:payments`): the steps that issue, send, apply payments and credit
write it in their own batch. The **invoice settings** (`invoice.settings.*`, a human admin's) hold
the business's details and bank details (a change tells every admin), the tax rates (a rate never
changes, it is retired), terms, validity, reminders, the threshold for recorded payments, the footer
and retention. `rec_quote`, `rec_invoice` and `rec_credit_note` carry numbers, states, dates,
amounts and the bill-to's ids, never addresses, notes or bank details.
**An invoice is an order** (step 3, [ADR 0731](adr/0731-an-invoice-is-an-order.md),
`invoices/issue.ts`): `invoice.issue` (`invoices:send`; an AI asks, a person approves) gives the
number and starts the order in one batch through `createOrder` with lines the host built from the
invoice (`priced`; a record's line its record and quantity, read again; a typed one a line of the
invoice), its line discounts as `staff` adjustments (with `orders:discount`, within the limit or
approved) and the host's `prepaid`; a record's line split in two when its amount with tax does not
divide by its quantity, so nothing is rounded; no deal; the goods rules (goods need a delivery, so
are refused); the document's tax on its lines, each payment carrying its share of it and each
refund the refunded payment's share (so stage 52's book counts it), and its checkout asks the
provider for none. An act that may wait for a person names the version read, so what is approved
is what was asked. The order (`core_order.invoice_id`) never expires, is due on the invoice's due
date and is listed overdue after it; `order.*` refuses to move it (`rule: "invoice_order"`),
triggers hold its price, currency, tax and lines for any writer and refuse deleting it, and
deleting the customer's account or erasing the bill-to never cancels it. Reversals that leave
nothing paid put it back to pending. The invoice moves with every change to its order (its version, and its state following;
`invoiceFollows` in `orders/orders.ts`), and part payments online are only what the invoice allows
(`invoice.allowPartPayments`). **Recorded payments** (step 4,
[ADR 0733](adr/0733-recording-a-payment-on-an-invoice.md)): `invoice.recordPayment` and
`invoice.reversePayment` (`invoices:payments`, restricted, human only) on stage 34's shared step;
its settle path writes `payment_applied` and `payment_reversed` to the event log for any invoice's
order. **Credit notes and void** (step 5, [ADR 0735](adr/0735-credit-notes-and-void.md),
`invoices/credit.ts`): drafted (`creditNote.create`) against lines or an amount at a rate, bounded
by what is left of each line, rate and the invoice; issued by a person (`creditNote.issue`,
`invoices:credit`), they take off what is owed (`core_order.credited`) then give back what was paid,
newest payment first: a provider's through the refund approval, a recorded one owed until a person
records it paid back (`order.recordRefund`), each a `core_credit_note_refund` row given back,
asked or owed; a provider's refund rejected, expired or failed is owed and asked for again
(`creditNote.askRefundAgain`); never more than was paid, and `order.refund` refuses an invoice's
applied payments. `invoice.void` is a full credit note on an unpaid invoice. **Quotes and
acceptance** (step 6, [ADR 0736](adr/0736-accepting-a-quote-is-an-agreement-acceptance.md),
`invoices/quotes.ts`, `operations/quote.ts`): `quote.send` (`invoices:send`; an AI asks, a person
approves) numbers the quote, fixes its bill-to as printed and its valid-until, logs `sent` and keeps
only the SHA-256 of a new 256-bit token for its link (`core_quote.token_hash`, migration 1032),
refused while no quote terms are attached at the platform's `quote` point (`no_wording`).
**Sending by email** (step 7's sending part, [ADR 1630](adr/1630-quotes-and-invoices-by-email.md),
`invoices/send.ts`, `invoices/document.ts`): once its batch has committed, `quote.send` emails the
quote to the bill-to as printed with its PDF and its link, and `invoice.send` (`invoices:send`; an
AI asks, a person approves) issues a draft, emails the invoice with its PDF and marks it sent;
called again it sends again. Both go through `callAsHost` with purpose `invoices`, the only queue
the email gatekeeper draws and attaches a document's PDF for, from values it checks
(`documentPdfValues`); the answer's `email` says whether it went, waits for a person or did not go.
Reminders are not built.
`quote.accept` and `quote.decline` are public (reviewed), never queued, rate limited per address
with wrong tokens counting, `actors: ["human"]`, never staff's: a wrong quote, a wrong token or a
quote no longer sent is one `not_found`, and only a matching token hears `quote_expired`. Accepting
is a stage 44 acceptance of the quote terms by the quote's customer (`by: "self"`, channel `link`,
no account, the bill-to's printed email), with the quote as shown as its `context` under
`shown_hash`; in the same batch the quote is `accepted`, a deposit invoice is issued by the host
(the quote's tax by rate in proportion to the deposit), the copy is queued and staff are told.
`quote.withdraw`, `quote.reviseAs` (sending the revision withdraws the old in its batch, refused
if it was accepted meanwhile) and `quote.expireDue` (the minute cron's `runQuotesDue`) end a
quote's link. The `quote` point is never "due" for a person (`PER_DOCUMENT_POINTS`). The PDF and
the email, reminders, the customer's side and the Invoicing pack are the later steps
(`docs/stages/35-invoices-quotes.md`).

**Billable records** (stage 39 step 8, [ADR 0757](adr/0757-billable-lines-taken-once-released-on-void.md),
`packages/core/src/invoices/billable.ts`, SDK `billable.ts`). An object declaring `billable` (a
job's lines) gives invoices lines without either writing the other's records. `invoice.fromRecord`
("Invoice this job") and `invoice.addLine`'s `billable` source write a typed invoice line from the
record (its price before tax kept in `source_price`) and claim the record in the draft's batch
(`core_billable_claim`, migration 1070: one row per record, so the database refuses a second
draft), setting the record's host-only `invoice` field. Removing the line or deleting the draft
deletes the claim; `invoice.issue` moves the records to `billed` and sets the owner's `invoicedAt`;
a void, or a credit note crediting a line in full, releases them (unbilled again) and clears
`invoicedAt` once no live invoice holds any (`withdraws`, ADR 0750 amended), telling the office. A
move hook refuses taking a claimed record out of its claimable state (`on_invoice`).

**Quoted records** (stage 104 step 18, [ADR 1850](adr/1850-a-customer-accepting-a-quote-accepts-the-record-it-is-about.md),
`packages/core/src/invoices/quoted.ts`, SDK `quoted.ts`). An object declaring `quoted` (a job) is
accepted by its customer accepting a quote about it. In the acceptance's own batch the host sets
the record's accepted fact and moves the lines the quote carried (matched by words, quantity and
price) from draft to the state `billable` may invoice. A record already accepted another way is
left alone, and the acceptance is never refused for it. Jobs' automation `quoteAccepted` then moves
the job to the next stage that needs it accepted.

**Accounting sync** (stage 61, [spec](stages/61-accounting-sync.md)) sends the host's own money
to the books a human admin connected, through the accounting contract (ADR 0880); core owns it
(`packages/core/src/accounting/`), not a pack, and never names a system. Step 2 built its records
(migration 1330), all core tables in no `rec_*` view: one settings row
(`core_accounting_settings`: the books, an org connection of an `implements: "accounting"`
gatekeeper and a resource bound on it; the start date; approval, `approved_days` of
`approve_until`, 14 at least; the settle delay; on or off, which needs the books, an active
connection and a start date), the mapping per connection (`core_accounting_map`: a category, tax
code or recorded-payment kind, or one of fees, clearing, bank, rounding, refunds and the invoice
default, to a books ref and its name as read), links (`core_accounting_link`, unique both ways per
connection), the outbox (`core_accounting_post`: a unique `cos:` reference per entry that never changes;
by trigger, a sent or skipped entry never changes, but for an erase clearing its `detail`, and
is never deleted, and one being sent or of unknown outcome moves only as its outcome allows; the
start date is fixed once an entry to those books may be in them), items (`core_accounting_item`, one
per money event) and contact questions (`core_accounting_match`). `accounting:manage` is a core
permission, admins by default and grantable, never to a pack role; `accounting.settings.get`
reads with it, `accounting.map.set` and `.clear` write with it, a person only, and
`accounting.settings.update` is a human admin's (`settings:manage`). Step 3 made the connection
the host's alone (ADR 0881). Step 4 built the outbox's runner (ADR 0882, migration 1332): host code
queues an entry once by its reference (`accounting/outbox.ts`, `queuePost`), with the mapping's keys
and its dependency's books ref resolved only when it is sent; the minute cron's `runAccountingDue`
(`accounting/runner.ts`) reads the books first (an outage touches nothing), claims each entry before
it calls the books as the host (a 5-minute deadline) and records the outcome onto that claim only,
never sends again a write it knows was applied (its books ref comes with the applied action), looks
an uncertain one up for 36 minutes before it is sent again (at most three times, then held), holds
a refusal with its reason and retries a transient one on a schedule (pausing everything for its
first two tries only), tells the bookkeepers of holds, dates an entry past the books' lock date,
never sends one from before the start date, and runs the daily pass from 02:00 in the
organisation's zone after the sends; at most 25 sends and 25 look-ups a run. References are unique
per set of books; a change of books skips the old books' unsent entries. A person's details travel
only in an entry's `detail`, which an erase can clear on a sent entry. A person approves each day (`accounting.approveDay`) until
fourteen are approved, and retries or skips an entry (`accounting.post.retry`, `.skip`). Step 6's
documents are built from the document event log before each run's sends (`accounting/documents.ts`,
ADR 1660): an invoice issued queues its customer's contact and the invoice under it, and a
payment, a reversal, a credit note and its refund their own entries after their document, each
event counted once (`core_accounting_item`). Summaries, matching a contact the books already
hold, paid in the books and the screens are later steps.

Two reasons this is the centre of the design. Extension tools cannot run several writes as one
transaction (but for a proved pack's `ctx.together`, ADR 2601, whose lock is the host's), so anything that must be atomic (take the last place and create the order) has to be
the host's. And a rule in the host holds for a person, an MCP client, an import and a client app
alike, and can be simulated for approval.

### Packs and blocks

Stages 24, 27 and 28; [ADR 0401](adr/0401-platform-packs-screens.md).

A **pack** is a shipped extension plus headless hooks over the typed client, released with the
platform. A **block** is a screen for a pack in a web skin (Radix or Base UI under shadcn-style
components) or a native skin (React Native), copied into the client repo from a registry and owned
there. Blocks hold no rules.

As built (stage 24; ADRs [0420](adr/0420-packs-as-packages-as-built.md),
[0424](adr/0424-blocks-as-built.md)): a pack is `packs/<id>/` (the extension, `client/` hooks,
`blocks/`), published as `@composable-os/pack-<id>`; a release carries every pack in the repository
(its runner bundles them, its client kit lists them in `packs.json`), and a deployment installs the
ones `COS_PACKS` names (`*`: the release product's own). A named pack the release does not carry is
a loud failure, never dropped (ADR 0420 as amended). The API contract files are the union over the
carried packs, each tool named with its `pack`; a deployment serves `forPacks(file, installed)`. A block is a folder with a `block.json` (pack,
skin, operations, files, dependsOn, packages) in `blocks/` or `packs/<id>/blocks/`, MIT, shipped
in the release's client kit and copied with `cos add`. The web base layer (`blocks/ui-*`) is
generated from `packages/ui` (Radix underneath) and never written by hand, each block's
`dependsOn` and `packages` read from its imports; the dropdown in the app and in every block is its
select (`ui-select`, ADR 0424 as amended 2026-11-30), and `scripts/check-shared-parts.mjs` (in
`pnpm lint`) refuses a hand-written element a shared part holds in a web block or the app, over a
baseline that only shrinks. Money, clock times, dates and durations are worded by one set of
display helpers, `@composable-os/sdk/display` (`packages/sdk/src/display.ts`, no imports: `$99.00`,
with the currency's code only beside another currency; `6:00 am`). `@composable-os/client`
re-exports them for the app, every block (web and native) and the packs' clients; the host (Today's
lines, order and payment lines, shift notices, agreement copies) imports them from the SDK, and
routine mail and extension tools say money and moments through the SDK's `formatMoney` and
`formatMoment`, which call them. `scripts/check-display.mjs` (in `pnpm lint`) refuses a local
currency, date or clock formatter in those folders (issue #577). The native base layer is
`blocks/native-base`;
sign-in ships in both skins. `scripts/check-blocks.mjs` (in `pnpm lint`) refuses a block that
calculates a price, checks a capacity or checks a permission, a block whose `dependsOn` does not
match the blocks its files import, and a native block whose text or
spinner takes no colour from `native-base/theme.ts` or that names a colour of its own (ADR 0424,
amended 2026-11-24): a dark theme is the theme changed. A block may depend on a block of a pack its
pack requires, or on any block that calls no operation (the Courses players on Content's rich text,
ADR 0708); `cos add` and `cos deploy` read each
pack's `requires` from the release's `roles.json`. Packs are in two tiers (stage 78,
[ADR 0980](adr/0980-general-and-domain-packs.md)): a **general** pack, which a business of another
kind would install unchanged, never requires a **domain** pack, which serves one kind (Programs, a
gym's training, requires Bookings; Bookings requires nothing), with no exception. Each manifest declares its `tier` (stage 78 step 4):
`pnpm lint` refuses a shipped pack without one (`scripts/check-pack-tiers.mjs`), and `cos ext check`
and the install check (`tierIssues`, against the installed packs and those beside it) refuse a
general pack that requires a domain pack or names a domain pack's object outside a part that needs
it; `roles.json` carries each pack's `tiers`.

**Declared parts** (stage 78 step 5, [ADR 1130](adr/1130-neutral-identifiers-declared-parts-and-the-stock-pack.md)):
a manifest's `parts` are named groups of fields (on its own objects or another pack's), permissions,
grantable and restricted permissions, roles and additions to its roles, tools, views, record tabs
and panels, dashboards, automations, screens, Today items, sections of My account and document
variants, each on while every pack it `needs` is installed and on and, when `switchable`, while the
product turns it on (`ShippedExtension.features`, which cos-runner's shipped list fills, stage
91 step 4, from the client's product's `features[packId]` and its additions' `<pack>:<part>`:
`clientParts` in packages/db/src/registry.ts, `withParts` in apps/runner; a part the product
retired, `retiredFeatures`, stays on where the client has it on: `shippedFeatures` in
packages/core/src/extensions/host.ts). A change to a client's parts changes its install record's
list hash, so the pack is installed again at its next request. `validateManifest` (`packages/sdk/src/parts.ts`) checks the pack alone,
then each part merged in, reporting what a part adds at `parts.<name>…`; a part whose packs are not
here is checked for its shape and names only. The install stores the manifest **with the parts
that are on merged in** as `core_extensions.manifest` (migration 1810), so tools, views, screens,
permissions, the automation registry and the reconciler see only those, and keeps the declaration
(`declared`), the product's `features` and `parts_on` beside it. Installing a pack, disabling or
enabling one re-checks and reconciles, in the same batch, every installed extension with a part
that needs it (`reconcileWaiting` in `extensions/install.ts`): a part that turns on and fails its
check refuses the change that turned it on, naming the part; a part that turns off has its fields
hidden with their data kept, never dropped by `extension.dropHidden`. A quarantined pack does not
turn parts off (its tools are refused anyway). A release counts every part as on (`withAllParts`)
for its contract files, its roles file (which lists each pack's parts with `needs` and
`switchable`, for stage 91's product check) and the admin's screens.

**Screens in the admin** (stage 47, [ADR 0660](adr/0660-pack-screens-in-the-admin.md)): a shipped
pack declares its staff screens (`screens` in its manifest: label, web block and export, the
`place` it suggests, `onToday` when it is a part of Today's page (ADR 1410), the tools in `opens` that gate it, and `record` for a section of a record page's tab, or its header, ADR 1880);
a runtime extension declaring any is refused. `apps/app/screens-plugin.ts` reads every pack's declaration at build
time and emits `virtual:cos-screens`, one lazy chunk per screen (a missing block or export fails
the build; the server's build holds none), so the admin's source names no pack. The core read
`screens.mine` answers which screens the caller may open (the pack active and shipped, and the
pipeline's `staffAuthority` for every gate tool, as a person; empty for any other actor; a core
read every pack role reaches, as is its own Today, ADR 0874; a gate tool may be `anyStaff` or held to a core permission, ADR
0652). The admin's navigation, `/s/<pack>/<screen>` (client-only,
"not found" when not listed) and the record tabs render that answer; each screen sits in an error
boundary, with its pack's hooks over the staff client on the app's own origin
(`src/lib/staff-client.ts`), and its data is forgotten when it closes. What it
reads is found by drawing it in memory, and fetched on hover and as it opens; until then the page
shows the shape the screen names (`skeleton`, [ADR 2900](adr/2900-a-page-opens-finished-or-as-its-skeleton.md)). An account with a pack role
gets a small shell (its places from `places.mine` with a place's tabs, its account, sign out;
stage 79 step 12) that makes no call its role is refused, and opens only the routes its places
give (and, for a role that finds people by name, a person's basics page under Members);
every other server function and `/api/*` route refuses it, and MCP holds it to its role
(ADR 0436). `/s/<pack>/<screen>?record=<id>` opens a record screen on that record, and the small
shell sends a record's page (`/x/<object>/<id>`, a notice's link) to the record screen listed for
it on that object (ADR 0708).

**Places** (stage 79, [ADR 1000](adr/1000-places-and-presets-how-a-business-sees-the-admin.md);
built; step 13, a client's own words for places and tabs, was withdrawn by the owner on 2026-12-01:
the words are the preset's, per kind of business): a pack offers and suggests, and names no menu section of its own. A screen
and an object's list each suggest a place by a neutral key packs share (`place: { key, order }`:
`bookings`, `people`, `sales`, `payments`, `courses`, `events`, `shop`, `team`, `equipment`,
`website`; a domain pack may bring its own, as Programs' `programs`), an object with no place is
reached by links and search only, and a pack's settings name the place they are about
(`settingsPlace`). The contract check refuses what this replaced (`nav` on a screen,
`navigation: "main"` and `navigationOrder` on an object) by name. `screens.mine` and
`schema.objects` carry the suggestion (`place`), and a screen's placement is not part of its gate
fingerprint. The side menu renders `places.mine` (`components/frame/side-frame.tsx`, ADR 2700): a place of several tabs shows them as a strip over
the page (`components/places/place-tabs.tsx`, links to today's routes, so URLs do not change; a
list opened on a saved view by `?view=` applies that view), the approvals count is on the page
holding Approvals and the duplicates count on the page holding Duplicates (`components/places/place-badges.ts`), and no entry for the
machinery (Assistant: the header's Ask AI; Automations, Trash, System status: their addresses and
search; Installed features: Settings, all in Settings → Platform). Settings → Platform is the
product's too ([ADR 1430](adr/1430-settings-platform-pages-from-the-product.md)): its 13 pages are
written once (`PLATFORM_PAGES` in `products/src/platform-pages.ts`), a menu names the ones it shows
(`menu.platform`; left out, all of them), `places.mine` gives them to an admin (`platform`) with
the addresses a product leaves out (`leftOut`, which search does not offer; one list with the pages of ADR 1440), and the
settings page draws that answer. A page left out is hidden, never forbidden. The fixed-role shell draws the
same menu (`components/screens/fixed-role-shell.tsx`, step 12): a coach's are the preset's coach menu, each holding only
what the role may open and no record list, and the route guard opens only the routes its places
give.

**Search over places** (stage 79 step 7): the menu's search (`components/frame/side-search.tsx`) lists the side menu's pages and, from
`places.mine` (`placeCommands`, `apps/app/src/lib/places.ts`): every place, every tab of a place
of more than one (with its place beside it) and every pack settings page and set-up list
Settings → Your business files by place, each found by its label and by the names its parts had
before (the tabs' `keywords`, and the older words of a core page). Only what the host gave the
person, so a role finds only its places. Pages no place holds are found too, from
the app's own list: the machinery (Assistant, Automations, Trash, System status), Notifications
and Settings' pages. A tab of several parts shows them one under another on its first part's page,
under the tab's name (`components/places/later-parts.tsx`): the "To review" tab is Suggested
contacts, then the duplicates review; Today shows today's checklists the same way.

**Today items** (stage 60, [ADR 0870](adr/0870-todays-items-and-the-today-items-declaration.md)): a
shipped pack declares the numbers it adds to the owner's Today (`todayItems` in its manifest: a
label, an order, `count` or `percent` (never money: that is the host's, from stage 52), read-only
SQL over `rec_*` views returning one `value`, a comparison, when it needs attention, drill-in
`rows`, the tools in `opens` that gate it, and optionally a `web` screen). The SDK's contract checks
the shape and the gate; `checkManifest` checks the SQL with the widget guards (`bindNamedParams`
with only `:today_from`, `:today_to` and `:now`, then `validateReadOnlySql`) and that it returns
exactly the columns it declares (`packages/core/src/today/declaration.ts`). A runtime extension
declaring any is refused.

**Today** (stage 60, [ADR 0874](adr/0874-today-get-the-host-items-and-a-pack-roles-today.md)):
`today.get` returns the items one person may see for the business's local day (`localDay` in the
organisation's zone; the comparison is the same window a day or a week earlier, `:now` at the same
local time), attention first; `today.rows` the at most 50 rows behind one. Both are staff reads in
`packages/core/src/today/` (`items.ts`, `host.ts`, `pack.ts`). Each item is gated by what the
caller could already call, by the pipeline's own `staffAuthority`, actor and MCP scopes: a pack
item by every tool of its `opens`; the host's by the operation it stands for, and each reads
through that operation's own code: takings by `finance.report` (Finance reports' Sales net,
`salesTotal`, never summed in `today/`), changes waiting by `approval.approve` and the approver
rules (`approvals/approvers.ts`, the one table `approval.approve` holds too), shifts with nobody
on them by `staffing.uncovered` and checklists missed by `checklist.runs` for someone who rosters,
unread notices by `notification.list`. Payments failing waits for Finance reports' Money owed. An
AI actor gets the pack items and the money its user may see, never approvals, checklists, the
roster or the inbox. The visible pack items are columns of one statement (`json_array` of today's
value and the compared one, at most 90 a statement, nine parameters), run through
`runReadOnlySql`; the statement and the takings are cached 60 seconds, the person's own items read
on every call (one failing item is left out for a minute and listed to admins). Every pack role
reaches both (`PACK_ROLE_TODAY`): no host item reaches it; a pack item only by its role's or a
grant's tools (never an every-staff tool); one its role opens reads only views of objects the role
reads; whatever opened it, one reading an object the role reaches only for some People is hidden,
and one over an object it reaches only on today is read in today's window with no comparison;
rows only over objects the role reads (`roleReach`, crossed with every shipped item and role in
`today-reach.test.ts`).

**Today in the admin** (stage 79 step 8, [ADR 1000](adr/1000-places-and-presets-how-a-business-sees-the-admin.md)):
`/` is Today for every account (`apps/app/src/components/today/`). It is the app's composition of
reads that exist, with no operation of its own: the numbers are `today.get`'s items as tiles (a
tile opens `today.rows` in a sheet, the changes waiting, the notice inbox or the pack screen the
host names), then the person's tasks that are overdue or due today (`task.listMine`, ticked with
undo), the changes waiting (`approval.list`, approved or rejected in place) and today's checklists
(the Daily checklists screen, for whoever `screens.mine` lists it for). A fixed-role account has
the numbers and the checklists only, and a page of its places when it has neither. No dashboard
is "Home": dashboards are at `/dashboards`.

**My account** (stage 48, [spec](stages/48-my-account.md)) is base-layer blocks over a base
headless entry in the typed client's runtime (`packages/client/src/account.ts`:
`createAccountHooks`, `accountSections`, `loadOrders`, the words for orders, subscriptions and
sessions). Step 1 is built: the shells `web-account` and `native-account` with their base sections
(`*-account-details`, `*-account-devices`, `*-account-family`, `*-account-orders`,
`*-account-payment`, and the agreements blocks), and the subscriptions part
(`web-account-subscriptions`, `native-account-subscriptions`) for the packs' sections to use, all
over operations that already existed (`me.*`, `my.list` on `order` and `orderLine`,
`subscription.*`). Orders is the one list of a customer's orders: a page of 20, then their lines in
one `my.list` naming the page's orders. Payment method shows for a customer who pays a
subscription that has not ended. Step 5 is built ([ADR 0710](adr/0710-my-account-the-portal-declaration.md)):
a shipped pack declares its sections under `portal` in its manifest (a label, its web and native
block and export, an order before the base sections, and `has`, its customer objects whose records
mean the customer has something there), checked by the contract (`portalIssues`) and, against the
blocks' `block.json`, by `cos ext check`; a runtime extension's is refused. `me.portal`
(`packages/core/src/customers/portal.ts`) lists the sections to show in order: the base ones, Payment
method only for someone who pays a subscription, and a pack's when the caller or a child linked to
them (where the object opens to guardians) holds one of its `has` records, read through the seam's
`ownReadSource` in two statements whatever is installed. The release's `contract/roles.json` carries
the declarations and each pack's hooks factory; once an app has a shell, `cos add` copies the
listed packs' section blocks and writes `src/blocks/account-sections.gen.ts`, and `cos upgrade`
writes it again; the shell renders it through `usePackSections` and shows what `me.portal` lists
(`portalSections`). Bookings, Memberships, Courses, Ticketing and Programs declare one section
each. Step 4 is
built: **Needs your attention** is `me.attention`, one customer read worked out in core
(`packages/core/src/customers/attention.ts`, [ADR 0711](adr/0711-needs-your-attention.md)) from
agreements, orders, subscriptions, the `allowance` behaviour and personal links, never from a
pack's code. Nine kinds: `agree`, `card_failing`, `confirm_payment`, `balance_due`,
`finish_paying`, `pass_expiring`, `pass_used_up`, `trial_ending` and `form_to_fill` (a live
personal link, stage 29 step 5, ADR 0723, with its id to answer it by), for the caller and, for
agreements, passes on objects that open to guardians and personal links, their live dependants;
soonest first, each with the record, the moment, the money in minor units and a pass's uses left. A pass expiring and a trial ending are
listed within `account.attentionDays` (`customer.settings` `attentionDays`, default 7, 1 to 30,
human admins). It reads a fixed number of statements whatever the packs installed, the family's size or the
number of documents (plus two for each personal link listed, at most ten), and lists a pass only where its customer reads its uses and end. Step 7
is built ([ADR 0715](adr/0715-the-account-blocks-signing-in-again-in-place-and-one-subscriptions-part.md)):
the attention blocks (`web-account-attention`, `native-account-attention`) at the top of each shell,
each item saying whose it is and leading only to a section the host listed (`attentionTarget`: a
lookup, never a rule); changing the sign-in address (`*-account-email`, under Your details) and
**Delete my account** (`*-account-delete`, a last base section `delete` that `me.portal` lists for
everyone), which shows the host's preview in full and confirms only that preview, with the word
DELETE typed (`deleteConfirmInput`). Both work in the app. When the host refuses with
`sign_in_again`, the block signs the customer in again in place, through the app's own sign-in
(`AccountSignIn`), and carries on with what they were doing (`sensitive`); the host ends the
session that sign-in replaces once it has worked (the cookie's on the web, the device session named
by `replaces` in the app; ADR 0715 amended). The Memberships and
Courses sections show their subscriptions through the one subscriptions part (no card button of
their own: the card is Payment method's), Courses' section is `MyCoursesSection` (its courses and
its subscription), Memberships' shows a linked child's memberships and passes under the child's
name, and Bookings' blocks read `me.family` (the `family` tool stays for the API contract). The
staff customer card on a Person's page shows an open address change (masked) and erase request
and has the admins' buttons: disable, enable, sign out everywhere, start or cancel an address
change. A `form_to_fill` item opens the form through the shell's `onFillForm` (the Forms pack's
`LinkedFormBlock` with the link's id, where the app has Forms; the development `/blocks` page does
so). In the app, money opens the website ([ADR 0714](adr/0714-the-app-shows-money-and-opens-the-website.md)):
the native shell shows orders and subscriptions, and "Manage on the website" opens the business's
website account page; no native block calls a billing operation. Money owed on an order
(`balance_due`, `finish_paying`) leads to that order in Orders: on the web its row pays it with the
customer's own `order.checkout` (`useCheckoutOrder`), in the app it says "Pay on the website". A
shell draws only the base sections it has a part for (`portalSections`' `base`), so one added to
the platform later is left out of an older copy rather than shown empty. Once the account is
deleted the hooks forget the app's query cache (given its `useQueryClient`) and the native block
ends the device's session at once (`endSession`). Only an `https:` address (or a path on the site)
the host gave is followed (`followableUrl`). The template's `/account` route is a plain page over
the same entry; the template mobile app's Account tab is the native shell, which `cos create
--with-mobile` copies with its sections. `cos upgrade` wires a pack's section only when the
client's copy of its block exports what the release declares, says which copy is out of date
(`cos diff <block>`), and lists every copied block whose upstream files changed.

| Pack | Built from | Status |
| --- | --- | --- |
| Deals | `stages` | exists |
| Leads, lifecycle | fields, tools | exists |
| Ticketing | `states`, `capacity`, `sellable`, `customer`, `public`, `customerVia`, a `timezone` field, a pack role, payments | stage 27: objects, tools, check-in and the door role built |
| Programs | `document`, `publishable` (no public half), `states`, `customer` (some records `private`), `signedIn`, `unique`, `requires: ["bookings"]` (a domain pack on a general one, stage 78, ADR 0980) | stage 41: steps 1 to 6 built (the spine, the dashboard, views and Person tab, hooks and blocks, the draft), and programs saved and read as data (`programSave`, `programGet`; no text form, 2026-12-09); the first client's app is step 7 |
| Content | `publishable`, rich text, slugs, media | stage 28: steps 1 to 6 built (rich text, `publishable` completed, public reads, media, the editor, the pack: posts and categories, hooks, web and native renderers); the first client's import and blog routes are its own repository's |
| Courses | `publishable`, `sellable` (grants and a tax code), `access` and holders' parts, `states`, `customer` with `requireAccess`, `parts` (a training session as a lesson, while Programs is on; it requires no other pack, stage 78 step 6), video media and `media.play` | stage 42: steps 1 to 4, 6, 7 and the draft built ([ADR 0478](adr/0478-the-courses-pack.md)); the import and the first client to come |
| Bookings | `recurring`, `capacity` and `claims` with a waitlist, `unique`, `staffed` (a class is its coach's shift, stage 45), `occupies` (a class takes a room marked "one booking at a time", stage 49 step 2, [ADR 0765](adr/0765-occupies-the-claim-on-a-thing.md)), `states` with windows, staff-only rules and a requested cancel, `allowance` (spender, `waived`), `public`, `customer` with `guardians`, `customerVia`, `bookings.classtype` its own (it requires no other pack, stage 78, ADR 0980) | stage 31a: steps 1 to 6 built (the behaviours, the pack's spine, [ADR 0504](adr/0504-the-bookings-pack.md); spending with the Memberships pack's memberships and passes, and the waitlist with promotion, [ADR 0520](adr/0520-a-waitlist-on-a-claimant.md); parents booking for their children, [ADR 0540](adr/0540-the-family-link.md)); step 7, attendance, moves and cancelling a class; step 8, drop-ins with `sellable.moves`, [ADR 0560](adr/0560-a-paid-line-moves-a-record-that-exists.md)); step 9, messages, the reminder, the dashboard and the coach's app screen, [ADR 0572](adr/0572-bookings-messages-the-dashboard-and-the-coachs-app-screen.md); step 10 to come. Stage 29 step 5: feedback after a class (`bookings.feedback`, a personal link to a Forms form, [ADR 0724](adr/0724-the-receipt-and-the-form-link-slot.md)) |
| Rostering | `recurring` (duty series, a horizon from its setting), `staffed` (a duty shift is its person's shift), `states`, a pack role (`rostering.team`), grantable and restricted permissions, the roster's rules (`staffing`), the host's tool-only `staffing.*` operations | stage 45: step 4 built (duties, duty series and shifts, the team role, the roster's tools, settings, [ADR 0626](adr/0626-the-rostering-pack-and-bookings-additions.md)); step 6 built (pay periods: `rostering:pay`, restricted and a person's only, who is counted, totals, the not-worked mark, lock, reopen and export, [ADR 0627](adr/0627-pay-periods-the-basis-the-totals-the-lock-and-the-export.md)); step 5 built (each person's private calendar feed: `feed`, `feedRotate`, `feedRevoke`, [ADR 0628](adr/0628-the-staff-calendar-feed-and-the-shared-calendar-writer.md)); step 7 built (the screens as blocks over `@composable-os/pack-rostering/client`, my calendar among them, role clients with grants, `cos rostering import`, [ADR 0629](adr/0629-the-rosters-screens-role-clients-with-grants-and-the-roster-import.md)); checklists (4b) built (a duty's checklist, [ADR 0650](adr/0650-checklists-templates-runs-ticks-and-a-done-run-kept-unchanged.md)) |
| Daily checklists | no objects: screens and tools over the host's tool-only day-run operations (`checklist.today`, `.day`, `.dayTick`, `.dayDone`, `.days`), tools open to every staff account (`anyStaff`) or held to `checklists:write` (`corePermission`) | built (checklists on their own, [ADR 0651](adr/0651-checklists-on-their-own-a-schedule-a-run-a-day-and-who-may-do-it.md), [ADR 0652](adr/0652-a-tool-for-every-staff-account-and-a-tool-held-to-a-core-permission.md)): Today's checklists (web and the app) and Checklist history; requires nothing |
| Community | `circle` over posts, comments, likes, groups, chats, reports, blocks and pauses ([ADR 2090](adr/2090-records-people-make-for-each-other.md)), a restricted permission to answer reports (`community:check`, `humanOnly` tools), settings a person approves, a screen on Today | stage 149: the pack, the app's feed and the staff's To check and settings built; members' posts start off for every business; requires nothing. Stage 156: one feed on Home with the Content pack's news, photos, pinned and later posts, What others see, and the staff's Your posts. Stage 159: group chats and staff's Chats. Stage 183: a group for an event, and the next event's card on Home |
| Invoicing | no objects: the Invoices screen and two reads (`x.invoicing.invoices`, `x.invoicing.invoice`) over the host's `invoice.list`, `invoice.get` and `invoice.settings.get`; the screen calls the host's `invoice.issue`, `invoice.send` and `invoice.recordPayment` as the person at it | in progress (stage 35 step 10): To send, Unpaid and Paid, one invoice as its sheet, a payment recorded; the price list, editor, quotes and credit notes not built; requires nothing |
| Forms | `publishable` with a slug and no public half, `intake` (form and submission), `states` (moves into and out of spam only by `personApproves` tools), a status, dates, cap and address a person approves, an old address that redirects, a setting a person approves, a low-rating automation, routine mail (the receipt) | stage 29: step 3 built (forms and submissions, the inbox's tools, views among them "Asked to hear from us", the hourly cap setting, the low-rating notice, the staff form kind, [ADR 0726](adr/0726-the-forms-pack-forms-submissions-and-who-reads-them.md)); step 5 built (personal links, answered with `link` or `linkId`, and the receipt, ADRs 0723 and 0724); step 4 built (the form page `/f/<slug>` and `/form` on the host and through the binding, the `forms-form` and `forms-native-form` blocks and the headless entry, ADR 0728); Leads as a destination, erase, and the screens and dashboard to come |
| Shop | `sellable.goods` (sold where its item says) with `stock` and a reorder level told to `shop:stock`, `sellable.delivery` with seeded options and a shipment `grants`, `publishable` items, `public` with a list of conditions and `via` alone, a buyer's `customer` read of their shipments, prices a person approves, supplier fields on Organisation, a pack role (`shop.stockroom`), grantable permissions | stage 37: step 5 built (items, variants, delivery options, shipments, supplier fields, the stockroom role, the country setting, views, the Shop dashboard, the stock and shipment tools, [ADR 0689](adr/0689-the-shop-pack-and-public-reads-through-a-public-record.md)); [stage 185](stages/185-shop-hire-and-lockers.md): hire, lockers and loans (`lends`), counting on and off by location, "Tell me when it's back" (`ifFree`), the staff screens Gear and hire, Hire and lockers, Count and Sell, and the shop in the app; purchase orders, receipts, the refund of a return and the import to come |
| Levels | `customer` with `guardians.when`, `signedIn` joined by a part's own fields (`readWith`), `unique` over a state (one given standing a level, one done tick a skill), `states`, a pack role and a grantable permission, a record screen on another pack's object, `needed` (what a booking, a plan or a door can need first), `needed.called` (a grading's invitation), `certificate`, `routineMail` | stages 147, 157 and 175 built |
| Equipment | `unique` (an item's tag), `states` whose moves only the pack's tools make (out of service by `takeOut` and `reportFault`, `personApproves`; back by `putBack`, `humanOnly`; retired by `retire`; a fault's triage), grantable and restricted permissions (`equipment:report`, `equipment:manage`) | stage 59: step 1 built (the interval rule in `recurring`, [ADR 0860](adr/0860-the-interval-rule-in-recurring.md)); step 3 built (items, faults, the tag, out of service and back, the staff tools, [ADR 0862](adr/0862-the-equipment-pack.md)); step 5 built (the member's report, the listed items members read, My reports, the notice of a member's report); overseers, service plans, maintenance and inspections, the other automations, the dashboard and the blocks to come |
| Stock (`stockkeeping`) | `stock` kept in several places (`stock: { places }`, a part at each stock place), `stockMoves` with `set`, `through` and `place` (a count line sets its stocktake's place when the stocktake is finished), `unique` over states (one stocktake not finished for a place), `states` moved only by `personApproves` tools, a pack role (`stockkeeping.stockroom`), tools open to every staff account that answer only for a place the caller holds (`anyStaff`), the host read `stock.levels` |
| Jobs | `stages` with host facts (ADR 0750), `staffed` with `timesFrom` (ADR 0751), `billable` lines (ADR 0757), `quoted` (ADR 1850), `states` whose moves only the pack's tools or the host make (visits, crew places, lines, variations) with `follows`, `checklists`, `unique`, read-only fields only the tools write, a pack role with `mine` (`jobs.crew`, ADR 0755), restricted and grantable `jobs:prices`, a read tool audited on every call | stage 39: steps 1 to 3 built (host facts, times that follow, the mine reach); step 5 built (the pack's spine, [ADR 0756](adr/0756-the-jobs-pack.md)); step 8 built (`billable`, [ADR 0757](adr/0757-billable-lines-taken-once-released-on-void.md)); time, the acceptance of a record, the customer's link and screens to come |
| Memberships | `allowance` (holders, paying for Bookings' classes and, when they say they pay for sessions, its appointments by service: stage 49, [ADR 0764](adr/0764-appointments-in-the-bookings-pack.md)), recurring billing with `recurring.grants` and `recurring.pause`, `sellable.onePerPerson`, `humanOnly` tools, `requires: ["bookings"]` | stage 32b: steps 5 to 7 built (the behaviour, the pack, plan changes and pauses, the dashboard, views and blocks); the import (step 8) to come |

### Client repos

Stage 24; [ADR 0401](adr/0401-platform-packs-screens.md).

One repository per company, started from a template: `apps/web` (TanStack Start), `apps/mobile`
(Expo) where needed, `extensions/` for the org's own objects, copied blocks, and the product
definition. The web app is its own Worker with a service binding to the host. It never opens the database.
The staff admin and the MCP surface are the host's and are not rebuilt per client.

As built so far (stage 24; ADRs [0420](adr/0420-packs-as-packages-as-built.md),
[0421](adr/0421-the-client-app-binding-and-customer-sign-in.md)):

- **`cos`** ([ADR 0422](adr/0422-client-repos-and-one-command-as-built.md)) is the one command:
  `create` (also `npm create composable-os`), `init`, `deploy`, `upgrade`, `add`, `diff`,
  `client generate`, `app` (the mobile app's way to the stores, stage 63), `ext`, and `install`
  for a product with no client repo. Everything a client repo takes from the platform (the
  template, the skills, the blocks, the API contract) comes from the **client kit** inside the verified release its `product.ts` names
  (`defineClientProduct({ platform: { version, release, repository }, packs, web, mobile })`).
- **Deploying** (`cos deploy`): `cos ext check` on `extensions/` and a type check of the apps
  first; then the host from the release, with `COS_PACKS` from the product and the org's own
  extensions in BLOBS pinned by `COS_ORG_EXTENSIONS` (installed by the runner as shipped, with
  no approval); then the built web app with its one binding. A first install names the host
  for the client's product through the deployment state's name maps and sets its label
  (`COS_CLIENT_NAME`, and `COS_PRODUCT_LABEL` for older releases), with the verified release unchanged (ADR 0422 amended, issue #155).
  It checks the product's packs against the release's `packs.json` only, sets
  `CUSTOMER_AUTH_URL` to the web app's origin and makes `CUSTOMER_AUTH_SECRET` once, and installs
  the gatekeepers `product.ts` names with their settings
  ([ADR 0452](adr/0452-gatekeeper-settings-in-product-ts.md)).
- **Role clients and browser calls** ([ADR 0451](adr/0451-role-clients-staff-in-the-mobile-app-and-browser-calls.md)):
  a mobile app that lists a pack role gets a client with only that role's operations (from the
  release's `api/v1/roles.json`); staff sign in in it apart from customers. A role listed with
  grants (`{ role: "bookings.staffmember", grants: ["rostering:roster"] }`) gets the tools those grants
  open too, from `roles.json`'s `grants`
  ([ADR 0629](adr/0629-the-rosters-screens-role-clients-with-grants-and-the-roster-import.md)). A pack's hooks give
  any client the hooks it holds the operations of, and a block takes only the hooks it calls
  ([ADR 0453](adr/0453-pack-hooks-over-the-clients-operations.md)). `mobile.owner: true` adds the
  **owner's client** (`roles/owner.ts`, from `roles.json`'s `owner`): only Today's, the approvals'
  and the inbox's operations, for any staff account, with `createOwnerHooks` in
  `@composable-os/client`; the host refuses a setup change, made or approved, on a staff device session
  ([ADR 0872](adr/0872-the-owners-client.md)). A web app's
  `operationRoute` passes the browser's allowed calls to `HOST`, same origin only.
- **Environments** ([ADR 0450](adr/0450-client-environments.md)): `product.ts` may declare
  several deployments (`staging`, `live`), each its own host in the same account (`<id>-staging-app`;
  `live` keeps `<id>-app`), deployed with `cos deploy --env <name>`.
- **Screen versions** (stage 75 step 3, [ADR 0961](adr/0961-the-screen-version-store.md)): a
  client's built screens are stored as versions in its own database (`core_screen_version`, of a
  kind: `web` for now) and its own part of the files binding (`screens/<sha256>/<version>`, once
  a file whatever number of versions name it). A version is begun (`screens.versionBegin`), sent
  file by file to `PUT /api/v1/screens/versions/<id>/files/<sha256>` (a staff device token only;
  each file hashed on arrival, `screens.versionPut`), and sealed with its manifest
  (`screens.versionSeal`; the shape is `@composable-os/sdk/screen-version`'s: files, entry, the
  API contract version, what built it). The seal checks every path, the limits (1000 files, 25 MB
  a file, 50 MB a version), the entry and every file's hash and size; content types are the
  host's. Sealed, a version never changes: triggers refuse any change whatever writes the
  database. The daily maintenance sweeps uploads not sealed within 24 hours and sealed versions
  beyond the ten newest of their kind that `core_screen_version_hold` does not keep (step 4's
  seam for the published version and those published in the last 90 days). Who may:
  `screens:upload`, people only, staff only. `screenVersionFile` is the one way a target finds a
  sealed version's file; the store knows nothing of how a version is served.
- **The template** (`templates/client`): `apps/web` (TanStack Start, `src/host.ts` framework-free)
  and `apps/mobile` (Expo, `--with-mobile`; its `src/host.ts` signs in and keeps a device session),
  and `apps/tv-android` (`--with-tv`, stage 83 step 6): a Kotlin WebView shell for Android TV and
  Google TV that shows the desk origin's `/screen` full screen, passes the remote's keys to the
  page as DOM key events (back as Escape, never leaving the app from the page's top level), keeps
  the screen on, reloads when the network comes back and shows the last frame it kept while the
  page cannot load. Its id, name and address are `tv` in `product.ts` (`tvBuild`: the address is
  `https://desk.<hostname>/screen` unless `tv.desk` names the desk), written to its
  `tv.properties` by `cos client generate` and checked by `cos app check`; `pnpm tv:build` and
  `pnpm tv:install` (adb) build and install it. Never published to a store.
- **The browser-only build** (stage 75 step 2, [ADR 0960](adr/0960-screens-as-published-versions-and-one-desktop-app.md)):
  `apps/web`'s screens build twice from the same routes. `pnpm build` is the server build (the
  Worker, the default deploy); `pnpm build:browser` (`vite.browser.config.ts`) writes static files
  to `dist/browser/` (an `index.html`, hashed assets, and `build.json`: the entry, each file the
  build wrote with its SHA-256 and size, the API contract version, the host address; written only
  after a build succeeds) with no server code, which its tests check. `COS_HOST_URL` is required
  (an https origin, or http on localhost): the screens never fall back to the page's own origin,
  so customer screens are never served on the staff address. Screens reach the host through a
  **ScreenHost** from the router's context (`src/screen-host/`): `cookieScreenHost` over the web
  app's routes and cookie, or `tokenScreenHost` over `/api/v1` with a customer device session
  (emailed code, ADR 0455), every request `credentials: "omit"`, the tokens in memory mirrored to
  the tab's `sessionStorage`. One device session per tab: the tab using a session holds a Web
  Lock named for it, and a tab whose copied session's lock another live tab still holds
  (Duplicate Tab) starts signed out, while a discarded, killed or reloaded tab finds it free (a reload waits longer for its old page to let go) and
  stays signed in (without Web Locks, a mark in the tab's storage stands in, and
  `document.wasDiscarded` is never a copy). Calls go through `tokenSession`'s `fetch`: a call
  waits for a refresh in flight (one per store, however many sessions are made over it; a refresh
  with no answer after 15 seconds is given up, keeping the session), one refused with a token a
  refresh has since replaced is sent again with the new one, only ever as the same session (a
  new sign-in meanwhile is another), and a `token_expired` refusal (a clock behind the host's) gets one
  shared refresh and a second try; a refresh forgets the session only when the host refuses it,
  never on a 5xx or no answer, and keeps nothing once a sign-out or a new sign-in has replaced
  the session it began with. The
  browser build routes by hash and shows a notice on `upgrade_required`. Served from another
  address than the host's, that origin must be in the client's `API_ALLOWED_ORIGINS`, which the
  signed-agreement PDF route applies as the surface does (preflight answered, `content-disposition`
  exposed); an origin that is not http(s) is never listed, so `Origin: null` is never let in. Not
  yet served or stored anywhere: steps 3 to 5.
- **App publishing** (stage 63, ADRs [0900](adr/0900-the-apps-identity-brand-and-listing-from-product-ts.md),
  [0901](adr/0901-publishing-from-the-clients-store-accounts-built-in-its-ci.md),
  [0905](adr/0905-the-purchase-scan-over-a-clients-own-app-code.md); runbook
  [`docs/app-publishing.md`](app-publishing.md)): the app's store identity is `mobile.app` in
  `product.ts` (per environment where it differs); the template's `app.config.ts` reads it with
  `appBuild` and `COS_ENV`, and `cos client generate` writes the app's `src/blocks/brand.ts`, which
  the native base theme reads. `cos app check` refuses a store build that is not ready (ids,
  icon, listing, buying in the app, no "Delete my account", a key in the repo). The template's
  `.github/workflows/app.yml` builds and signs in the client repository's CI (Android on Linux,
  iOS on macOS), sends to the stores' testing tracks behind protected CI environments a person
  approves, and `cos app record` writes each build into the host's `core_app_build` over the deploy
  path. A person releases to the public in each store's console.
- **npm** ([ADR 0423](adr/0423-npm-packages-from-the-release-commit.md)): client, sdk, product,
  cli, each pack and `create-composable-os`, built from the release commit, dry-run on every
  release, published only when turned on.
- **The binding.** The web app binds to cos-app's `ClientApp` entrypoint
  (`apps/app/src/server/http/bound.ts`). It serves customer sign-in (`/api/customer-auth/*`), the
  HTTP surface, through `invoke()`, a published picture, a customer's signed PDF and the form page
  (`/f/<slug>`, `/form`, stage 29, whose calls are this same surface's), and nothing else. The caller is the customer whose session
  cookie the web app forwards, verified by the host, or the public: never staff (no staff session
  is read, and a bearer token is refused), and never a caller the web app names.
- **Sign-in on the company's hostname.** The web app forwards the address and the code; the host
  answers with a host-only customer cookie, which the web app passes through, so the browser keeps
  it for the web app's hostname. `CUSTOMER_AUTH_URL` is the web app's origin. Staff cookies stay on
  the host's address. `customerSession` in `@composable-os/client` forwards the customer cookie
  and no other; `forVisitor` that and the visitor's address (`cos-visitor-address`), which only
  this binding reads, for the limit per client address (ADR 0940).

### Skills

Stage 21; [ADR 0405](adr/0405-skills-ship-with-the-platform.md).

Instructions for agents, in `skills/`: `write-extension` and `add-automations-tools-dashboards`
(stage 21), and `start-client-app` and `add-block` (stage 24), which are for client repos. A
release's client kit carries them all as a client repo reads them: a paragraph between
`<!-- platform-repo -->` markers is swapped for its `<!-- client-repo -->` text (in a client repo
a gap is reported, not closed). `cos create`, `cos init` and `cos upgrade` write them to `skills/`.
Each is one `SKILL.md` in four parts (when to use it, the steps, the rules, the check command),
plain Markdown that points at the SDK and at Deals. `.claude/skills/` links to them and
`AGENTS.md` points other agents at the folder. `skills/CONTRACT_VERSION` holds the contract
version they describe; `scripts/check-skills-version.mjs`, part of `pnpm lint`, fails when the
SDK's `CONTRACT_VERSION` differs. There is no eval of the skills.

Every skill ends in the same checker:

```
cos ext check <dir>                      extension.check (in a deployment)
  read the directory's .ts/.js files       host.evaluate: the workspace's files or a commit
  buildExtension      ─┐ @composable-os/   ─ the same functions, in cos-runner
  typecheck           ─┘ extension-check     (the type check in its own Dynamic Worker)
  evaluate in Node (no host modules)       evaluate in a Dynamic Worker (no host modules)
  checkEvaluated(db, id, evaluated) ────── checkEvaluated(db, id, evaluated)   packages/core
    contract, formulas, automations          the same
    dry-run reconcile: the baseline in       dry-run reconcile: the client's schema
    PGlite, in memory
```

The command evaluates the extension in the caller's Node process, with the caller's authority, as
its tests do; the sandbox is the host's. Extensions the one under check names (`deals.deal`) are
read from the directories beside it and reconciled into the local database first. Issues print
with a file and line, the path into the manifest, the message and the fix where the check has
one; the exit code is 0 only with none. `apps/runner/test/same-issues.test.ts` and
`packages/extension-check/test/check.test.ts` hold the host and the command to one list of issues
for the same broken fixtures. `cos ext test <dir>` runs the extension's Vitest tests, after
refusing an extension with a tool or automation named in no test file. `cos ext` runs in a
checkout of the repository (`pnpm cos ext ...`); how a client repo gets it is stage 24.

### Trust boundaries

| Code | Runs where | May |
| --- | --- | --- |
| Platform | The host's processes on the fleet's box | Everything, by release only |
| Shipped extension (pack) | The client's sandbox function, a new process per run, called by the runner, as `extension:<id>` | What its manifest's permissions grant, through the door |
| Shipped extension the deployment names in `COS_IN_HOST_PACKS`, proved by the release (ADR 2600) | The host process, from the release's own code, as `extension:<id>` | What its manifest's permissions grant, by its review and the same checks; nothing walls it off |
| Runtime extension | The client's sandbox function, a new process per run | The same as a pack there, after approval as a diff |
| A business's extension tests | The fleet's checks function, one invocation per run | Nothing but its run's door |
| Client app, server side | The client's Worker | Call operations as the signed-in customer, or the public, over the `ClientApp` binding; never as staff |
| Client app, on a device | Phone, browser, TV | The same, with the user's session |

No row of this table can loosen identity or approval policy. Only a human admin can.

### What is not decided

- Push notifications to client apps. (Realtime is decided: live updates, ADR 1030, below "The
  HTTP surface and the typed client".)
- The licence for blocks.
