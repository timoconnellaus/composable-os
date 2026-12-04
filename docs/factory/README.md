# The factory

The factory is how Composable OS gets built by agents. The owner says what they want, and it comes
out the end needing no rework. Each failure makes the factory better, not just the one PR it
happened on. Reliability comes before throughput.

It runs locally, in Orca, on the owner's Claude subscription. The design and the reasons for it are
in `.kim/plans/2026-12-03-software-factory-for-composable-os.md`.

**The engine is not in this repository.** It lives in Keep it moving, in its `factory/` folder,
and serves any project. How it works (using it, items and their order, the stations, the guards,
the gates in kim, rework, the measures, the commands, sessions in kim) is in
[its README](https://github.com/timoconnellaus/keep-it-moving/blob/main/factory/README.md). Read
that first; this page has only what is Composable OS's own.

## This project's config

[`.factory/config.mjs`](../../.factory/config.mjs) tells the engine about this repository:

- **Stages** are read from `docs/stages/` with `scripts/stage-status.mjs`: a ready step is one
  `pnpm stage:status --next` lists, and its spec's Status section is where its builder records it.
- **Paths:** the state is in `~/.local/share/composable-os-factory/` (`state.json`, the
  walkthroughs, the gates' files, the last snapshot sent to kim), and the hidden home, with the
  scenarios, private briefs and scenario runs, is `~/.composable-os-factory/`.
- **The heartbeat** runs as the launchd agent `dev.composableos.factory`, logging to
  `~/Library/Logs/composable-os-factory/watch.log`.
- **Role briefs** are in [`roles/`](roles/), the design rubric, exemplars and the owner's
  decisions in [`design/`](design/).

Install or update the engine from a checkout of Keep it moving:
`node factory/factory.mjs install --project <this checkout>`. Then `factory` (or `pnpm factory`)
runs it for this project from any checkout or item workspace of this repository.

## Its stations' commands

- **Setting up a clean checkout** (a scenario run): `pnpm install --frozen-lockfile
  --prefer-offline && node scripts/dev-setup.mjs`, since a clean checkout has no `.dev.vars` and
  no local D1.
- **Before a builder or CI fixer finishes:** `pnpm lint`, `pnpm typecheck`, and the tests for the
  area changed (`AGENTS.md`, Tooling). A builder also proves each new test can fail: it breaks
  the code the way the test guards against, sees the test fail, undoes the break, and lists each
  test with its break in the PR body, which the verifier checks against the diff
  ([`roles/builder.md`](roles/builder.md)). This is a brief, not a check: the engine can't know
  which branch matters, and a mutation tool over every diff would cost too much.
- **Browser work** (`factory browser`): `e2e <spec> [--project=desktop] [--project=phone]
  [--checks]` runs `pnpm --filter @composable-os/app exec playwright test`; `shoot` runs the
  screens' pictures (`apps/screens`); `docs` generates the docs site (`apps/docs`), which embeds
  them. Each e2e run gets its own `E2E_PORT`.
- **Scenarios** are vitest tests against real bindings for behaviour and Playwright tests for
  journeys on screen (`roles/contract.md`). A script test under `scripts/` is added to the
  `node --test` list in `pnpm lint` when the scenarios join the PR, and the scenarios' commit is
  formatted with Biome.

## Its rules

- **Walkthroughs are recorded at desktop and phone width** (1280 and 390, the projects in
  `apps/app/playwright.config.ts`); a screen item's walkthrough command runs both.
- **The screen checks** are `apps/app/e2e/factory-checks.ts`, `factory-scene.ts`,
  `machinery-text.ts` and `factory-known.json`. They run on every scene of a walkthrough:
  machinery text, accessibility, layout and console errors. Problems already on `main` are listed
  as known, and each is a factory item to fix. Only a factory item changes them.
- **Models** (the owner's choice, 2026-12-04; `models` in `.factory/config.mjs`, and the engine's
  README, "Models"). The contract tags each item at `contract-ok` with its kind and size, and the
  table picks the models:

  | Job | Model |
  |---|---|
  | Intake, item contract | Opus |
  | Building: routine work | Sonnet, with Opus as its advisor (Claude Code's advisor tool) |
  | Building: risky work (migrations, auth, audiences and permissions, money, the guard, crypto) | Opus |
  | Building: screens | Opus; the designer and the design check Fable |
  | Building: docs only | Sonnet |
  | Building: any large item | Opus (size only raises a model) |
  | Verifier | Opus (for cost), always a fresh session |
  | Retro root cause | Sonnet (for cost) |
  | CI fixes | Sonnet; two rounds without CI passing, then the coordinator looks |

  An item's own `--builder` (`factory add … --builder fable`) still wins. Each item may cost $40 of
  sessions at list prices before it is held, and every session runs in Claude Code's code mode.

  The factory proposes changes to this table from the measures. The owner approves each one.
- **The owner's settings:** three items at a time (`factory parallel 3`, since 2026-12-04), and two
  browser runs at once.

## Design

Screens should be well designed, not just free of broken rules. Before the build, the designer
(`roles/designer.md`) draws options against the rubric ([`design/rubric.md`](design/rubric.md))
and the owner's exemplars ([`design/exemplars.md`](design/exemplars.md)); after it, the design
check (`roles/design.md`) scores the walkthrough's screenshots against the agreed mockup, the
rubric, `docs/ui-rules.md` and `docs/screen-standards.md`.

Every choice the owner makes on a mockup or a walkthrough is logged with its reason
([`design/decisions.md`](design/decisions.md)). A reason that comes up twice becomes a rubric
line, or a check if it can be one. The owner's gates on mockups and walkthroughs come off one
screen kind at a time, once the checks have caught everything the owner raised on 10 screen items
of that kind in a row.
