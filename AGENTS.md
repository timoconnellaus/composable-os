# AGENTS.md

Composable OS: a platform for composing products on a trusted host on Cloudflare. A product (its
packs, menu and words) is `products/<id>/product.ts`; a deployed host is `hosts/<id>/host.ts`
(ADR 1002). Start with [`docs/architecture.md`](docs/architecture.md), use the words in
[`CONTEXT.md`](CONTEXT.md), and respect [`docs/adr/`](docs/adr/).

## How a feature is built

The order is **PRD → screens → back end and tests → deploy** (ADR 2910), each finished before the
next starts:

1. **PRD** (`write-prd` skill, `docs/prds/`): what people need to do and the words we use, in plain
   business language, settled with the owner one question at a time. No screens, no technical design.
2. **Screens** (`design-screens` skill): drawn from the PRD, one part at a time, each agreed by the
   owner before the next.
3. **Back end, tests and the rest,** in a new session: a spec in `docs/stages/NN-name.md` that links
   the PRD and the agreed screens → build in its own worktree → review → merge → deploy.

- **A short retro closes each of the three** (`retro` skill): the PRD and the screens in the session
  that made them, the back end once it is deployed. It is done when a skill, a rule or a check has
  changed.
- **Needs a PRD:** work that gives people something new to do, or changes how something they do
  works. **Needs none:** a bug fix (it makes the thing do what was agreed; an urgent one goes ahead
  at once), a small change inside what was agreed (a label, a spacing, a default), and maintenance
  (upgrades, speed, refactors, tests, docs, infrastructure). In doubt: does the owner have to decide
  anything about what people can do? Then it needs one.
- **The PRD can change during the build, and is never skipped.** When the screens or the build show
  it is wrong, settle it with the owner and change the PRD first, then the work.
- **A part already built goes through the same steps,** one part at a time, starting from a look at
  the part as it is. Work already being built on 2026-12-29 carries on as it began.
- **One epic for each feature or part** (ADR 1950): an issue that links its PRD and has one label
  for its stage (`epic: prd`, `epic: screens`, `epic: build`, `epic: deployed`). Each piece of work
  is a sub-issue of it. The PRD names its epic.
- Build only a spec whose status says "spec agreed"; its acceptance criteria are done.
- Record what a step built in the spec's Status section, in the format CONTRIBUTING.md gives
  (Working in parallel), not in the roadmap. Read progress with `pnpm stage:status` (`--next`).
- If the spec is wrong or ambiguous, stop and ask, or record the deviation and why in the PR.
- A significant decision gets an ADR (`docs/adr/NNNN-title.md`, next free number); a changed one is
  amended with a dated note. Keep `docs/architecture.md` and `CONTEXT.md` true.

## Skills

Step-by-step instructions are in [`skills/`](skills/README.md), which lists when to use each;
vendored ones are in `.claude/skills/` (`UPSTREAMS.md`). Read a skill in full before its work.
Extension work ends in `pnpm cos ext check packs/<id>` and `pnpm cos ext test packs/<id>`. When the
platform, the contract or a skill lacks what the work needs, change it properly; never a workaround
in extension code (ADR 0405).
Before work that touches a product (its packs, menu, words, setup, demo or scenarios), read its
product skill (`product-gym`, `product-tradies`). A change to `products/<id>/` updates that skill in the same PR.

## Rules

- **Operations first.** Anything a user can do is an operation in the registry (`packages/core`)
  with zod schemas, a model-facing description, a permission, a risk class and its audiences
  (`staff` by default; opening one to `customer` or `public` is a reviewed change, ADR 0402). UI,
  MCP and extension code call operations, never the database.
- **Schema.** Core tables are `core_*`, changed only by migrations in `packages/db`.
- **No ambient authority.** Dynamic workers run with `globalOutbound: null` and get only host
  modules; external access goes only through gatekeepers.
- **Identity and policy are not AI-configurable.** Auth secrets are env-only; only a human admin
  loosens approval policy.
- **A host-dependent name is written once,** in `hosts/<id>/host.ts` (a client product: its
  `product.ts`, issue #155). Packages name Workers and resources `cos-*`.
- **Rules live in the host:** prices, places and what a customer sees are enforced by behaviours
  and the visibility seam, never a block or client app (ADRs 0401, 0404). Client code reaches the
  host only through the typed client, never the database (ADR 0403). A new behaviour is platform
  work; a pack composes behaviours and does not hook writes.
- **Screens** follow [`docs/ui-rules.md`](docs/ui-rules.md) and
  [`docs/screen-standards.md`](docs/screen-standards.md): a PR names the rules it applies and each
  screen's kind; a screen is drawn as a mock-up from the shared parts and the owner agrees it
  before it is built, then its view is written by hand from those parts (ADRs 1770, 1830), a named pattern is
  a binding ([`docs/screen-patterns.md`](docs/screen-patterns.md)). The shared parts are in
  [`packages/ui`](packages/ui/README.md).
- **Mockups.** Before drawing one, read [`.kim/design-rules/rules.md`](.kim/design-rules/rules.md) and
  the list of corrections (`kim corrections`). Compare every new or redrawn mockup with all of them
  (`kim compare <mockup>`); one that isn't compared is held back from the owner's screen. A mistake
  the owner or a reviewer finds in any screen, drawn or built, goes on the list the same day as a
  rule for every later screen (`kim correction add`). A review reads built screens against the list.
- **Words.** Every word a person reads (screens, messages, emails, sites) follows the wording rules
  in [`docs/ui-rules.md`](docs/ui-rules.md) (U6, U13, U38 to U42) and passes the `avoid-ai-writing`
  skill (`.claude/skills/avoid-ai-writing`) before it is shown to the owner.
- Vendored code (`UPSTREAMS.md`) is edited deliberately, with local changes noted there.

## The site

A change to anything composableos.dev describes (a pack or piece, a status, a connection, the
developer commands, the offer) updates the site and
[`apps/marketing/SITE.md`](apps/marketing/SITE.md) in the same PR. Site work follows
[`apps/marketing/README.md`](apps/marketing/README.md) (the `landing-page-generator` skill and its
three checks).

## The docs site

A PR that adds or changes a pack, a block or an operation brings its docs, generated pages and
screen pictures up to date in the same PR: [`apps/docs/README.md`](apps/docs/README.md), Rules.

## Tooling

- pnpm + Turborepo; Biome. Run `pnpm lint`, `pnpm typecheck` and `pnpm test` before pushing. The
  linter holds the rules a machine can judge and says what to do instead. A new one goes there
  (`scripts/check-rules.mjs`), not here, unless it is about money, safety, privacy or permission:
  those are written here too. A check is never switched off to get to green.
- Tests run against real bindings over mocks: core, db, the app and the runner in Node against a real
  Postgres; some suites are still in workerd (CONTRIBUTING.md, Working on the code).
- `Env` types come from `wrangler types`.
- After screen work run what CI runs on the drawn screens and the shared parts:
  `node design/tools/screens-check.mjs <screen>` and `node design/tools/parts-a11y.mjs --check`
  ([`design/README.md`](design/README.md), Checking the screens). Not checked, so for you and the
  review: a screen or state not in the list, text over a picture, a real phone's drawing, dark for
  the phone parts, and what the screen says.
- E2E: CI on a pull request runs none (the nightly full suite does, ADR 1170); locally run your area's specs (`pnpm --filter @composable-os/app exec playwright test
  <spec>`); one test per user journey (CONTRIBUTING.md, End-to-end tests).
- Every piece of work has an issue (ADR 1950): label it `building` when you start, and put "Closes #N"
  (or "Part of #N") in the PR's description. The repo is public: no customer names or unfixed weaknesses in either.
- Branch, open a PR against `main`, keep commits focused. Never commit account IDs, secrets or
  `.dev.vars`.
