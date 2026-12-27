# ADR 1170: A quick check on pull requests; the full suite nightly and before a release

Status: accepted, 2026-12-07 (`ci/nightly-full-suite`). Amends [ADR 0630](0630-ci-on-namespace-runners.md).

_Amended 2026-12-11, second note (the owner: "what about the new go [TypeScript]? Can we use that to
speed it up?"): every package's typecheck runs TypeScript 7, the Go compiler, as `tsgo` (the
workspace package `tools/tsgo`, which holds `typescript@7.0.2` under its own name). The repository's
`typescript` stays at 6.0.3: the extension check, the runner's bundle and the lint scripts use its
JavaScript API, which 7 does not have. The client templates keep `tsc`. Locally the whole
typecheck took 70 s (all 74 tasks); CI's Typecheck step had taken about 325 s. On a pull request,
Typecheck checks only what turbo counts as affected (`turbo run typecheck --affected`, the
dependencies first through `^typecheck`), unless the change is outside every package or the diff
is unknown. Lint skips the generated-files check, and the Postgres it needs, when the change reaches
neither core's nor the products' tests (`COS_SKIP_GENERATED`). The nightly and the release still
check everything. Bun as the package manager was considered and not taken: `pnpm install` is 12 to
21 s of a run._

_Amended 2026-12-11 (the owner: "I want to be able to do lots of little UI fixes in PRs and not run
unnecessary CI"): `design/` and `skills/` join `OUTSIDE_SAFE` (no unit test reads them; lint checks
the skills), and a **look-only change** runs only the tests of the packages it touches, not of
every package that depends on them or reads its files. A file is look-only when it is a style, a
picture, a document, the docs site or the screens' previews, a test or an end-to-end spec, or a
component (`.tsx`) outside core, db, auth and the runner and outside server functions
(`lookOnly` in `scripts/ci-unit-shards.mjs`). One other file makes the whole change an ordinary
one. Lint and Typecheck still run in full, and the nightly and the release run everything. Replayed
on recent pull requests: a fix to a block and an e2e spec (#887) runs the app's two shards and
"the rest" instead of nine shards with the runner's three; a design-tools change (#882) runs "the
rest" instead of every shard._

_Amended 2026-12-08: the factory is retired. `OUTSIDE_SAFE` no longer names `.factory/`, which is
gone; the agents' settings and `.kim/` stay._

## Context
Every pull request and every push to `main` ran the whole of CI: lint, typecheck, eight unit
shards over every package, the npm packages and a client repo built from them, four Playwright
shards for the app, the control plane's and the landing page's. About twenty jobs, about 18 to 26
minutes when green. With several agent branches open at once, the fast lane's eight Namespace
runners (ADR 0630) were the bottleneck: on 2026-12-07 the runner's unit shard waited 25 minutes
for a runner and then took 23, while every other job of the run had finished half an hour before.
Pull request runs took 20 to 95 minutes that day.

The owner wants to merge more, faster, and accepts finding some breaks later, as long as nothing
reaches a release unchecked: "nightly + on release … when it's time to release we can fix any
issues, or release last night's nightly" (2026-12-07).

## Decision

### Two sizes of run
`ci.yml` runs in one of two sizes, chosen in its first job ("What changed"):
- **The quick check**, on every pull request, push to `main` and merge group: the documents lane
  as before, lint, typecheck (with the landing page's and the docs site's builds), and the unit
  tests the change can reach. No npm packages job and no Playwright suite.
- **The full suite**, when another workflow calls `ci.yml` with `full`: every unit shard whole,
  the npm packages, every Playwright suite and `test:built`. It is what every run was before.

The gathering job keeps its name ("Lint, typecheck, unit tests") and passes when lint and
typecheck passed and the unit shards and npm packages passed or did not run. "E2E smoke
(Playwright)" runs only in the full suite. No branch protection requires either (checked
2026-12-01).

### The unit tests a change reaches
`scripts/ci-unit-shards.mjs --matrix --changed` takes the changed files and keeps only the shards
that run a package the change reaches, each limited to those packages (`--run <shard> --only …`):
- the packages `turbo ls --affected` names (changed, and everything that depends on them), with
  the merge base as `TURBO_SCM_BASE`;
- a package whose test task names a changed file outside it in turbo.json's `inputs` (the
  `$TURBO_ROOT$/…` globs: packs and blocks for core, the runner and the products, scripts for db);
- every shard when a changed file is outside every package and not one no unit test reads
  (`OUTSIDE_SAFE`: documents, the root package.json, the agents' and factory's settings, the
  script tests `pnpm lint` runs), or when the diff cannot be worked out.

It runs before any install: turbo comes from npx at the root's pinned version. Nothing is cached
between runs, as ADR 0630 decided; this narrows what runs, it does not reuse results.

What this can miss: a test that reads another package's files without depending on it (some
tests read `templates/` or another app's sources by path), and every Playwright journey. The
nightly suite is there for those.

### The nightly suite
`nightly.yml` calls `ci.yml` with `full` at 15:00 UTC (02:00 in Sydney under daylight saving)
on `main`, and by hand from the Actions tab. A night whose commit already passed a night skips
the suite. Its report (`scripts/ci-nightly-report.mjs`):
- a failing night opens one issue labelled `nightly-failure` with the failed jobs, the run and
  the commits since the last green night, or comments on the one already open;
- a green night closes every open `nightly-failure` issue.

**Fixing `main` comes first** the morning after a failing night: a second break hides behind the
first, and every branch starts from `main`.

### Releases
`release.yml` publishes a commit only after the full suite passed for it. A green nightly run for
the tagged commit is enough, so tagging last night's `main` releases without running it again.
Otherwise the release calls `ci.yml` with `full` beside its build. Only `publish` waits for it
(and `npm` after it): a failing suite leaves the draft release unpublished.

The release's suite runs on `ci.yml`'s lanes (Namespace for the critical path), unlike the rest
of `release.yml`, which ADR 0630 keeps on GitHub's runners. That rule is for npm trusted
publishing, the attestation and the test account's token; the suite holds no secret and
publishes nothing.

### Note (2026-12-07): no typecheck in the unit shards; the runner in three
The owner asked for both after the runner's shard set the pace again (an ~11 minute job: ~2 min
type-checking 22 dependencies, then its three suites one after another).
- Each unit shard runs `turbo run test --only`: the test tasks without their `^typecheck`. The
  Typecheck job checks every package once; vitest does not type-check, so the shards' repeated
  typechecks only cost time. What those typechecks generate that other packages' tests import
  (db's schema version, the gatekeepers' configurator frames, the client-db proof's migrations,
  the runner's bundle) is written first, from one list (`GENERATE` in
  `scripts/ci-unit-shards.mjs`).
- The runner's tests are three shards on the fast lane (`apps/runner/scripts/test.mjs`): its main
  suite split by file, the products suite in the second, the two-client suite and the bundle
  budget in the third. A full run now asks the fast lane for nine runners (four e2e shards,
  typecheck, core 2/3, three runner shards), one over its eight, so one waits a few minutes at
  night; a pull request's quick check asks for at most five.

### Note (2026-12-27): the products suite has a runner shard to itself
The products suite had grown to most of its shard (the gym's demo alone took 26 to 30 minutes on
GitHub's runners), and every pull request waited for it. Two things made it slow: each unit of
work in a test opened its own Postgres connection, and the suite still ran in workerd, where a
connection cannot be kept for the next one. It now runs in Node, as the host does (ADR 1310
decision 25), and the test database keeps a pool, as the host does.
- The products suite is the last shard's only work. The main suite is split by file over the
  others, and the two-client suite follows the main suite in the last of those.
- No test left the check. A new demo step or product test needs no change to the shards.

### Note (2026-12-24): the drawn screens on a pull request
The quick check has one more job, Screens: every designed screen and shared part drawn in Chromium
and read for contrast, small targets on a phone and cut-off text ([ADR 1830](1830-figcraft-is-retired-and-every-view-is-hand-owned.md), note of the
same day). It is not a Playwright suite: it starts no app and no database. It takes about
three minutes on a GitHub runner, beside the unit shards, and runs on a pull request only when the change can alter a
drawing (`scripts/ci-screens.mjs`). The full suite always runs it.

## Consequences
- A pull request's check is lint, typecheck and, usually, a few unit shards: minutes, and the fast
  lane holds at most typecheck and the critical unit shards a change reaches.
- Green on a pull request now means "fits the rules, compiles, and the unit tests it reaches
  pass", not "works end to end". Builders and contributors run their area's Playwright specs
  locally (AGENTS.md, Tooling), as before; the nightly runs the rest.
- A break can sit on `main` for up to a day, and the range to look in is a day's merges. If a
  day's merges grow past what a night can untangle, run the suite more often (another cron line
  in `nightly.yml`), not on every pull request again.
- A release from a commit no night has passed takes the full suite's time (about 20 minutes)
  before it publishes.
