# AGENTS.md

Composable OS: a platform for composing products on a trusted host on Cloudflare. A product (its
packs, menu and words) is `products/<id>/product.ts`; a deployed host is `hosts/<id>/host.ts`
(ADR 1002). Start with [`docs/architecture.md`](docs/architecture.md), use the words in
[`CONTEXT.md`](CONTEXT.md), and respect [`docs/adr/`](docs/adr/).

## How a feature is built

**PRD → screens → back end and tests → deploy** (ADR 2910), each finished before the next starts:

1. **PRD** (`write-prd` skill): what people need, in plain business language, settled with the owner.
2. **Screens** (`design-screens` skill): drawn from the PRD, one part at a time, agreed by the owner.
3. **Back end and tests,** in a new session: a spec in `docs/stages/NN-name.md` → build in its own
   worktree → review (`review-build` skill) → merge → deploy.

- **A short retro closes each** (`retro` skill).
- **Work that gives people something new to do, or changes how something works for them, needs a
  PRD.** A bug fix, a small change inside what was agreed and maintenance need none
  (`write-prd`, Which work needs one). Under an epic, everything else waits for its PRD.
- **PRDs are private** until the owner says they can be public: never in this repository, an issue
  or a pull request, and a link to one opens only for the owner.
- **When the screens or the build show the PRD is wrong,** settle it with the owner and change the
  PRD first, then the work. It is never skipped.
- **One epic for each feature or part** (ADR 1950): eight lines and a stage label, changed only by
  `pnpm epic`. `pnpm epic list` says where each is up to. Each piece of work is a sub-issue of it.
- Build only a spec whose status says "spec agreed"; its acceptance criteria are done. If it is
  wrong or ambiguous, stop and ask, or record the deviation and why in the PR.
- Record what a step built in the spec's Status section (CONTRIBUTING.md, Working in parallel).
  Read progress with `pnpm stage:status`.
- A significant decision gets an ADR (`docs/adr/NNNN-title.md`, next free number); a changed one is
  amended with a dated note. Keep `docs/architecture.md` and `CONTEXT.md` true.

## Skills

[`skills/README.md`](skills/README.md) lists when to use each; read one in full before its work.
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
- **Screens** follow [`docs/ui-rules.md`](docs/ui-rules.md),
  [`docs/screen-standards.md`](docs/screen-standards.md) and the named patterns in
  [`docs/screen-patterns.md`](docs/screen-patterns.md): a PR names the rules it applies and each
  screen's kind. A screen is drawn from the shared parts ([`packages/ui`](packages/ui/README.md)),
  agreed, then written by hand from those parts (ADRs 1770, 1830).
- **Mockups** are compared with [`.kim/design-rules/rules.md`](.kim/design-rules/rules.md) and every
  correction (`kim compare <mockup>`) before the owner sees them. A mistake anyone finds in a
  screen, drawn or built, goes on that list the same day (`kim correction add`).
- **Words.** Every word a person reads follows [`docs/ui-rules.md`](docs/ui-rules.md) (U6, U13, U38
  to U42) and passes the `avoid-ai-writing` skill before the owner sees it.
- Vendored code (`UPSTREAMS.md`) is edited deliberately, with local changes noted there.

## The sites

In the same PR as the change:

- Anything composableos.dev describes (a pack, a status, a connection, a developer command, the
  offer) updates the site and [`apps/marketing/SITE.md`](apps/marketing/SITE.md)
  ([`apps/marketing/README.md`](apps/marketing/README.md)).
- A pack, a block or an operation updates its docs, generated pages and screen pictures
  ([`apps/docs/README.md`](apps/docs/README.md), Rules).

## Tooling

- pnpm + Turborepo; Biome. Run `pnpm lint`, `pnpm typecheck` and `pnpm test` before pushing. The
  linter holds the rules a machine can judge and says what to do instead. A new one goes there
  (`scripts/check-rules.mjs`), not here, unless it is about money, safety, privacy or permission:
  those are written here too. A check is never switched off to get to green.
- Tests run against real bindings over mocks (CONTRIBUTING.md, Working on the code). `Env` types come
  from `wrangler types`.
- After screen work run `node design/tools/screens-check.mjs <screen>` and
  `node design/tools/parts-a11y.mjs --check`; [`design/README.md`](design/README.md) (Checking the
  screens) says what they don't check, which is for you and the review.
- E2E runs nightly, not on a pull request (ADR 1170): run your area's specs yourself, one test per
  user journey (CONTRIBUTING.md, End-to-end tests).
- Every piece of work has an issue (ADR 1950): label it `building` when you start, and put "Closes #N"
  or "Part of #N" in the PR's description. The repo is public: no customer names or unfixed
  weaknesses in either.
- Branch, open a PR against `main`, keep commits focused. Never commit account IDs, secrets or
  `.dev.vars`.
