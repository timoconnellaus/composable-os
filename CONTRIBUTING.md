# Contributing to Composable OS

Thanks for helping. This page is for people; coding agents also follow [`AGENTS.md`](AGENTS.md).

## Before you start

- Read [`docs/architecture.md`](docs/architecture.md) and use the words in
  [`CONTEXT.md`](CONTEXT.md). Significant decisions are recorded in [`docs/adr/`](docs/adr/).
- For anything bigger than a small fix, open an issue first so we can agree on the approach.
- Every piece of work has an issue ([ADR 1950](docs/adr/1950-every-piece-of-work-has-an-issue.md)).
  Label it `building` when you start.

## Licence and the CLA

Composable OS is licensed under FSL-1.1-ALv2 (see [`LICENSE`](LICENSE) and the licence section of
the [`README`](README.md)). Every contributor signs the [Contributor License Agreement](CLA.md) once.
On your first pull request the CLA bot posts a comment; reply with the sentence it gives you, and
the check turns green. You keep the copyright in your work; the CLA lets the project use it under
the FSL and also under commercial and enterprise terms.

Vendored code (the packages listed in [`UPSTREAMS.md`](UPSTREAMS.md)) keeps its own licence.
Changes to it go upstream where possible, and local changes are recorded in `UPSTREAMS.md`.

## Working on the code

You need Node 24 (`.nvmrc`), pnpm 10 and Docker.

```sh
pnpm install
docker compose up -d        # Postgres and a local S3 (pnpm dev starts them too if they are down)
pnpm dev                    # the host on Node at http://localhost:5173: the app, the runner and the worker
pnpm lint && pnpm typecheck && pnpm test
```

`pnpm dev` runs the host as one Node process with the role `all` (stage 68, ADR 1311): Vite's dev
server for the app, the runner in process, the schedules and the jobs, and the local sandbox for
pack and extension code. It has no models or mail, no assistant or builder chat, no connections and
no live screens until stages 71 to 74 bring them to Node: those say they are not configured.

- Every user action is an **operation** in `packages/core` with zod schemas, a description, a
  permission and a risk class. UI, MCP and extension code call operations, never the database directly.
- Tests run in Node against a real Postgres and the local S3 (stage 68, ADR 1311):
  `packages/core`, `packages/db`, the app and the runner. A test file's environment is
  `@composable-os/db/testing/env`, and their configs use `defineNodeTestConfig`
  (`packages/config/vitest.ts`; the app's and the runner's `vitest.node.config.ts`). `pnpm lint`
  refuses a `cloudflare:*` import there (`scripts/check-workers-runtime.mjs`). The files that
  still need the Workers pool (they test what stages 69 to 74 and 97 replace) are each app's
  `test/on-workers.ts`, each with its stage, and run on the Workers config until that stage moves
  them; the gatekeepers' suites too. Prefer integration tests against real bindings over mocks.
- A change to a shared pack is tried in two kinds of business, a gym and a trades business (ADR
  1910): `pnpm --filter @composable-os/runner test:products modules-`. A new general pack adds its
  journey in `products/src/testing/modules/`.
- Only the entries (`apps/app/node/main.mjs`, `node/dev.mjs`) read `process.env`; everything else
  reads the `Env` the host builds from it (`scripts/check-module-env.mjs`, in `pnpm lint`).
- Biome formats and lints (`pnpm format`). TypeScript is strict.
- `pnpm lint` fails on a committed generated file that a change elsewhere made stale, and prints
  the file and its fix (`scripts/check-generated.mjs`): the expanded-objects snapshot
  (`pnpm --filter @composable-os/products exec vitest run -u`) and the API contract
  (`pnpm --filter @composable-os/core api-contract`). Changing a pack can stale both.
- A test that takes a local date (`localDate(`) from now plus whole days (`minuteFrom(n * DAY)`,
  `Date.now() + n * DAY`) fails late in the evening in the organisation's zone; `pnpm lint` refuses
  it. Use `atLocal(days, hour, zone)` from `apps/runner/test/at-local.ts` (issue #779).
- Never commit secrets, account IDs or `.dev.vars`.
- **Postgres locally** (ADR 1101): the database is Postgres, here as everywhere. You need Docker.
  `pnpm dev` starts the shared local container if it is not running (`node scripts/postgres.mjs`:
  `pgvector/pgvector:pg17`, Postgres 17 with pgvector, on port 54329; `--url` prints its connection
  string, `--stop` stops it, its data kept; nothing stops it for you. A container made from plain
  `postgres:17` before stage 71 still works, with no search by meaning: remove it to get pgvector), and builds this checkout's own schema from the baseline when it
  is absent (`cos_dev_<folder>_<hash>`, so worktrees never meet; `node scripts/dev-postgres.mjs
  --name` prints it, `--fresh` drops and rebuilds it, its data gone). The host reaches it through
  its own pool, with this checkout's schema. `docker compose up -d` starts the same container as
  the `postgres` service, beside `s3` (`node scripts/s3.mjs` starts that one alone: Versity
  Gateway on port 9000, bucket `cos-blobs`). The tests use the same container
  (`COS_POSTGRES_URL` names another server): a run builds the baseline once in a template
  database of its own (`cos_t_<time>_<random>_tpl`), and each test file runs in a copy of it,
  dropped after the file (ADR 1190, `packages/db/testing/file-database.ts`); its role needs
  `CREATEDB` and `CREATEROLE`. Runs never share a name, so worktrees can test against one server at
  once; a killed run's databases are dropped by a later run after six hours. The e2e suite builds a
  fresh schema for each run. `pnpm db:seed` fills the dev schema with demo records.
- **Review comments** (stage 105, ADR 1332): the comments someone leaves on the running app reach
  a coding agent through `cos review`, on the dev server or a staging client (`--host`).
  `pnpm cos review start` connects this checkout to the host as an agent (once, on the host's
  consent page in your browser) and opens a review; `pnpm cos review hooks install` adds Claude
  Code hooks to `.claude/settings.json` that hand the agent new comments and answers after each
  tool call, and wait for the next one when it stops; `pnpm cos review stop` closes the review,
  and the hooks then do nothing. `pnpm cos review --help` lists the rest. Its state is in
  `.cos/review/`, which git ignores; a comment's picture is saved in `.cos/review/pictures/` and
  its path printed, read with `file.read`, which the host answers on a test environment only.
- **A migration** changes a core table: a new file `packages/db/postgres/migrations/NNNN_name.sql`,
  in Postgres's SQL and types (`boolean`, `timestamptz`, `date`, `time`, `jsonb`; money in whole
  minor units as `bigint`; every `text` column `COLLATE "C"`), numbered above the baseline's
  schema version (the header of `baseline.sql`) and inside your stage's range. Every pending file is
  applied in one transaction, so a failure leaves the schema as it was. Change the Kysely types with it,
  both `packages/db/src/schema.ts` (which the handle still uses, in SQLite's shapes) and
  `packages/db/src/schema-postgres.ts`, and the type map `packages/db/postgres/types.tsv`.
  A trigger that refuses a write raises a rule code (`packages/db/postgres/README.md`, "Porting a
  trigger"); a new code goes in core's error table. Never edit `baseline.sql` or touch an `x_*`
  table.
- **A product locally:** `COS_DEV_PRODUCT=gym pnpm dev` runs the Gym (its packs installed at
  start, its menu and words), as a deployed gym does; the checkout remembers it for the next
  `pnpm dev` (`apps/app/.wrangler/cos-product`), and `COS_DEV_PRODUCT=none` goes back to the
  fixture. The e2e suite's own server never takes it. A schema built new starts past the setup
  wizard, as "Skip setup" leaves it; `COS_DEV_WIZARD=1` keeps the wizard, to work on it.
- **Signing in locally:** under `pnpm dev` the sign-in page offers one-click buttons, the admin
  (the e2e suite's `e2e@example.com`) and a coach (`coach@example.com`, given the coach role by the
  admin), making either account when it is missing. They exist only in a dev build on a local
  hostname: `vite build` drops them, and `test:built` fails a build that holds them
  (`apps/app/scripts/check-dev-only-absent.mjs`).

## End-to-end tests

The app's Playwright suite (`apps/app/e2e/`) is slow to run whole, so locally you run only the
specs for the area you changed. CI on a pull request runs none of it: the nightly full suite runs
everything, split across four runners (ADR 1170), so run your area's specs before you push.

```sh
pnpm --filter @composable-os/app exec playwright test people.spec.ts       # one spec, both sizes
pnpm --filter @composable-os/app exec playwright test deals --project=desktop
```

- **The run starts its own dev server** (`e2e/dev-server.mjs`, on `E2E_PORT`, 5179 by default) and
  refuses to start if that port is taken, so two checkouts never share a database. Set
  `E2E_REUSE_SERVER=1` to run against your own `pnpm dev` instead. The shipped packs the specs use
  are installed once in global setup. The dev server is the host on Node, as `pnpm dev` runs it
  (`node/dev.mjs`, with local development's stand-ins: the fake integration and payment
  providers, the Turnstile test keys); everything it printed is in `e2e/.dev-server/server.log`.
- **A test that needs what a later stage brings back on the Node host** (stage 68 step 12) is
  tagged with that stage and skipped with it named, never deleted:
  `test("…", { tag: "@stage-73" }, async () => { test.skip(true, "stage 73 step 6: outbound mail"); … })`.
  The stage that brings the part back removes the tag and the skip; the spec's Status line lists
  the tests still skipped.
- **Desktop runs every spec; the phone project runs only tests tagged `@phone`**:
  `test("…", { tag: "@phone" }, async ({ page }) => …)`, on each test (Biome's Playwright rule
  refuses the option on a `test.describe`). Tag a test when its layout really differs at phone width: the nav drawer, a sheet in place of
  a panel, a table or grid that reflows, touch in place of drag or hover, or a phone-only
  assertion. Most tests are not tagged.
- **The specs share one database**, so a count another spec can change is read from the host just
  before it is compared (never as a 0 baseline from a badge that may not have loaded yet), and a
  journey that leaves an action waiting in Approvals rejects it at the end (issue #473).
- **A dropdown is the shared select, not a browser's own**, so `selectOption` does not drive it:
  `await choose(form.getByLabel("Class"), "Morning HIIT")` (`e2e/helpers.ts`) opens it and picks
  the option by its words.
- **One e2e test per user journey, not one per screen.** A new stage adds an e2e test for each
  journey a person takes through it. Rules, edge cases and anything that waits on time (cron
  ticks, delivery lags) belong in integration tests (vitest in Node), which are fast.

## How CI is laid out

`.github/workflows/ci.yml` runs in two sizes ([ADR 1170](docs/adr/1170-a-quick-check-on-pull-requests-the-full-suite-nightly.md)):

- **The quick check**, on every pull request and every push to `main`: Lint, Typecheck, and only
  the unit shards the change reaches, each limited to the packages it reaches
  (`scripts/ci-unit-shards.mjs --matrix --changed`: turbo's affected packages and their
  dependents, plus a package whose turbo.json `inputs` name a changed file; a change outside
  every package runs every shard). **Screens**, the checks that read the drawn screens and the shared
  parts, runs when the change can alter one (`scripts/ci-screens.mjs`). No npm packages job and no
  Playwright suite.
- **The full suite**, everything below, when `nightly.yml` calls it every night (15:00 UTC) or
  `release.yml` calls it for a tag whose commit has no green night. A failing night opens (or
  comments on) an issue labelled `nightly-failure` with the commits since the last green night;
  fix `main` first. A green night closes it. Run the nightly by hand from the Actions tab to
  check `main` now; tag a commit that passed a night to release without running it again.

A new push to a branch cancels the run still going for it. A change that touches only documents
(`docs/`, the docs site `apps/docs/`, or a Markdown file at the root) skips everything but the
document checks, plus lint and the docs site's check, tests and build when it touches
`apps/docs/`. In the full suite these jobs run in parallel, each on its own runner (some on
Namespace, see below); the e2e shards wait for Lint, so a change that fails it does not hold four
fast-lane runners:

- **Lint** and **Typecheck** (the typecheck job also builds the landing page).
- **Unit tests**, in shards, each against a throwaway Postgres (`node scripts/postgres.mjs
  --throwaway`, each test file in its own copy of the run's template database, ADR 1190): core in
  four (vitest `--shard`, three files at once; one more when a shard passes
  about 15 minutes: `CORE_SHARDS` in `scripts/ci-unit-shards.mjs`), the runner in three
  (`apps/runner/scripts/test.mjs`: its main suite split, then the products and two-client suites),
  the app in two, the gatekeepers, and every other package together. Each runs only the test
  tasks (`turbo run test --only`): no package's typecheck, which the Typecheck job does once, so a
  shard first writes the files those typechecks generate (`GENERATE` in the script; a new
  generator another package's tests read goes there). `scripts/ci-unit-shards.mjs` holds the
  layout, balanced by measured time; CI's matrix is generated from it. The last shard takes every
  package the others don't name, so a new package is tested without touching the layout, and
  `pnpm lint` fails if a package with a `test` script would run in no shard or in two.
- **Screens**: every screen in `design/mockups.json` read for contrast, small targets on a phone and
  cut-off text, and every shared part with axe-core
  ([`design/README.md`](design/README.md), Checking the screens).
- **npm packages**: what the release's build job does for npm, on every change: the release
  bundle, every package's tarball (`scripts/release/npm-packages.ts`, where a pack's type
  declarations are emitted, which `pnpm typecheck` does not do), a fresh client repo made and
  built from them (`check-npm-packages.ts`), and `npm publish --dry-run` on each tarball.
- **E2E**: the app's Playwright suite in four shards, the control plane's, and the landing page's.

Two jobs only gather results: **Lint, typecheck, unit tests** (lint and typecheck passed; the unit
shards, the screens and the npm packages passed or did not run) and, in the full suite only, **E2E smoke
(Playwright)** (the e2e shards and the control plane).

### Where the jobs run

CI uses two lanes ([ADR 0630](docs/adr/0630-ci-on-namespace-runners.md)), chosen in one place:
the first step of the `changes` job ("What changed") in `ci.yml`.

- **The fast lane** is the Namespace runner profile `namespace-profile-composable-os`
  (4 vCPU, 8 GB, no cache volume: ADR 0630, note of 2026-12-11). It runs the jobs on the
  critical path: the four e2e shards, typecheck, and the unit shards marked `critical` in
  `scripts/ci-unit-shards.mjs`. The profile runs only sixteen runners at once across all runs,
  so nothing else goes there.
- **The standard lane** is GitHub's `ubuntu-latest`. It runs every other job (lint, the npm
  packages, the landing page, the control plane, the other unit shards), plus the small jobs
  that only pick lanes, check documents or gather results.
- **Pull requests from forks run everything on `ubuntu-latest`**, always. A stranger's change
  never spends the project's Namespace minutes. Pull requests from this repository's branches and pushes to `main` use both lanes.
- Turborepo's remote cache stays off: unit tests cache nothing between runs.
- `release.yml`, `install-test.yml`, `marketing.yml`, `docs.yml`, `upstream-check.yml`, `cla.yml`,
  `fleet-operate.yml` and `fleet-staging-check.yml` run on GitHub's runners.
  npm trusted publishing and provenance need them, and the deploy, test-account and fleet tokens
  stay there.

**If Namespace is down** (fast-lane jobs sit queued with no runner, or fail before their first
step), set the repository variable `CI_FAST_RUNNER` to `ubuntu-latest` (Settings → Secrets and
variables → Actions → Variables) and re-run. Every job then runs on GitHub's runners, with no
commit. Delete the variable to go back. `CI_STANDARD_RUNNER` does the same for the standard lane.
While the fast lane is GitHub's runners, the runner's unit tests run in five shards of two files
at once, not three of three (the "What changed" job decides, with the lanes): the same tests take
about three times as long there, and at three files at once some passed the 20 second limit.
A shard that moves lanes, or a new shard on the critical path, is a change to
`scripts/ci-unit-shards.mjs`: measure it first.

To run one unit shard locally, exactly as CI does (`turbo run test` with its filters, so its
packages' dependencies are type-checked first):

```sh
node scripts/ci-unit-shards.mjs --list               # the shards' names
node scripts/ci-unit-shards.mjs --run "core 2/3"
node scripts/ci-unit-shards.mjs --check              # every package's tests in exactly one shard
```

If one shard grows much slower than the others, move packages or change a split count in that
file, using the times in the CI logs (each package's vitest `Duration`).

## Working in parallel

Many pull requests are open at once, so a pull request must not edit a line every other one
edits. Do not edit:

- `CORE_SCHEMA_VERSION`. It is generated from the migration files
  (`packages/db/scripts/schema-version.mjs`, run on install and before `@composable-os/db`'s
  typecheck, test and build). Adding a migration is adding its file (and its types in
  `src/schema.ts` and `src/schema-postgres.ts`).
- The release golden manifest, for a migration. The release ships the files of
  `packages/db/postgres` as they are. Regenerate the golden only when a Worker's config changes.
- A stage's row in `docs/roadmap.md`, or a block's row in `docs/parallel-work.md`, per build
  step. A roadmap row gives the stage's state when its spec was agreed; a block's row is written
  once, when the block is claimed.
- A statement budget, to make room for a migration. A cost test holds a path to a number of
  statements and round trips (`meterDatabase()`, `packages/core/test/database.ts`); a cold call
  reads the catalogue once (the schema cache), which the meter also counts as `schemaScans`. Warm the cache
  unmetered first (`refreshSchemaRegistry`). A budget that fails after you add a migration is
  measuring the schema: fix the test, don't raise the number.

Progress is recorded in the stage spec (`docs/stages/NN-*.md`), in its `## Status` section, and
read with `pnpm stage:status` (`--next` lists every step whose needs are all built, `--json` the
whole parse). The section has one bullet per step of the spec's "Suggested build order", with a
blank line between bullets so that two pull requests changing different steps do not conflict:

```markdown
- **Step 3** — built — PR #429 — The answers screen: what it built, migrations 0950-0951, ADR 0690

- **Step 4** — in progress — branch `feat/stage-30-consent` — Consent

- **Step 5** — not built — needs: step 3, stage 37 step 3, the first client — Free postage

- **Step 6** — unclear — why git cannot tell — The step's name

- **Step 7** — superseded — by stage 49 — The step's name
```

- The parts are separated by ` — ` (an em dash with a space each side). The state is one of
  `built`, `in progress`, `not built`, `unclear`, `superseded`.
- `built` is followed by `PR #N`, `PRs #N, #M` or `commit <sha>` (several joined by `; `);
  `in progress` by ``branch `name` ``; `unclear` and `superseded` by the reason.
- `not built` may be followed by `needs:` and a comma-separated list. `step M`, `stage NN step M`
  and `stage NN` are met when built; anything else (the first client, a real account, an owner
  decision) is what the stage waits on and is never met by a build session.
- Then the step's name from the build order and, once built, one line on what it built (the
  migrations and ADRs it used, what is left). The bullet may continue on lines indented two
  spaces; other lines in the section are notes.
- A build step changes its own step's line (`not built` to `in progress` to `built`) and does not
  rewrite another step's. A spec without a Status section gets one at its first build step; a
  stage built before this format may have a single `- **All steps** — ...` bullet.
- `pnpm lint` (and the Documents check in CI) fails on a spec whose Status section is missing or
  unreadable, or whose needs name a step no spec has.

## The docs site

The technical docs (`apps/docs`, docs.composableos.dev, [ADR 0930](docs/adr/0930-the-docs-site-generated-from-the-code.md))
are generated from the code, with overviews and guides written beside it.

- **A pull request that adds or changes a pack, a block or an operation updates its overview in the
  same pull request**: `packs/<id>/docs/overview.md`, a capability's `docs/overview.md`
  (Agreements: `packages/core/src/agreements/docs/overview.md`), or the guide in `docs/guides/`.
- **Reference pages are never edited by hand.** Run the generator and commit what it writes:

  ```sh
  pnpm --filter @composable-os/docs generate   # write the pages, the sidebar and llms.txt
  pnpm --filter @composable-os/docs check      # what CI's lint job runs
  pnpm --filter @composable-os/docs dev        # http://localhost:4322
  ```

- CI's lint job fails when a generated page is stale, when a pack, block, core operation or
  gatekeeper has no reference page, when a pack has no overview (eight packs are on the pending list
  in `apps/docs/docs.config.mjs` until theirs are written), when an overview lacks a section, or
  when an internal link is broken; the typecheck job builds the site and checks its links again.
  A change to documents only runs `--check --markdown-only`, which needs no install.
- On a conflict in `apps/docs/src/content/docs/`, `src/sidebar.json` or `public/llms.txt`, take
  either side and run the generator again. **When pull requests are combined** (a batch branch,
  or merging `main` into yours), run the generator again after the merge even when git reports no
  conflict: two changes can merge cleanly into pages that match neither, and the check on `main`
  would then fail for the next pull request.

## Pull requests

- Branch from `main`, keep commits focused, and open a pull request against `main`.
- CI (lint, typecheck and the unit tests your change reaches) and the CLA check must be green.
  The end-to-end suite runs nightly and before every release, not on the pull request (ADR 1170).
- Name the issue in the description, on a line of its own: "Closes #12", or "Part of #12" when more
  pull requests are to come. The check "Names its issue" reads it. If the work truly needs no issue,
  say why and ask a maintainer for the label `no-issue`.
- Describe what changed and why, and anything you deliberately left out.
