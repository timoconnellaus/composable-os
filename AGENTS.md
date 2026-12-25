# AGENTS.md

Composable OS: a platform for composing products on a trusted host on Cloudflare. A product (its
packs, menu and words) is `products/<id>/product.ts`; a deployed host is `hosts/<id>/host.ts`
(ADR 1002). Start with [`docs/architecture.md`](docs/architecture.md), use the words in
[`CONTEXT.md`](CONTEXT.md), and respect [`docs/adr/`](docs/adr/).

## Stages

- A stage runs: interview → spec in `docs/stages/NN-name.md` → build in its own worktree → review →
  merge. Build only a spec whose status says "spec agreed"; its acceptance criteria are done.
- Record what a step built in the spec's Status section, in the format CONTRIBUTING.md gives
  (Working in parallel), not in the roadmap. Read progress with `pnpm stage:status` (`--next`).
- If the spec is wrong or ambiguous, stop and ask, or record the deviation and why in the PR.
- A significant decision gets an ADR (`docs/adr/NNNN-title.md`, next free number); a changed one is
  amended with a dated note, never deleted. Keep `docs/architecture.md` and `CONTEXT.md` true.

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
- **Schema.** Core tables are `core_*`, changed only by migrations in `packages/db`, which never
  touch `x_*` tables.
- **No ambient authority.** Dynamic workers run with `globalOutbound: null` and get only host
  modules; external access goes only through gatekeepers.
- **Identity and policy are not AI-configurable.** Auth secrets are env-only; only a human admin
  loosens approval policy.
- **Code asks for a model role, never a model id.**
- **A host-dependent name is written once,** in `hosts/<id>/host.ts` (a client product: its
  `product.ts`, issue #155). Packages name Workers and resources `cos-*`; `pnpm lint` refuses a
  retired name.
- **Rules live in the host:** prices, places and what a customer sees are enforced by behaviours
  and the visibility seam, never a block or client app (ADRs 0401, 0404). Client code reaches the
  host only through the typed client, never the database (ADR 0403). A new behaviour is platform
  work; a pack composes behaviours and does not hook writes.
- **Web and native share logic, not screens.**
- **Screens** follow [`docs/ui-rules.md`](docs/ui-rules.md) and
  [`docs/screen-standards.md`](docs/screen-standards.md): a PR names the rules it applies and each
  screen's kind; a screen is drawn as a mock-up from the shared parts and the owner agrees it
  before it is built, then its view is written by hand from those parts (ADRs 1770, 1830), a named pattern is
  a binding ([`docs/screen-patterns.md`](docs/screen-patterns.md)). Primitives come from the shared parts
  ([`packages/ui/README.md`](packages/ui/README.md)), money and dates from the display helpers;
  `pnpm lint` refuses hand-written ones.
- **Mockups.** Before drawing one, read [`.kim/design-rules/rules.md`](.kim/design-rules/rules.md) and
  the list of corrections (`kim corrections`). Compare every new or redrawn mockup with all of them
  (`kim compare <mockup>`); one that isn't compared is held back from the owner's screen. A
  correction the owner gives goes on the list the same day (`kim correction add`).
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

- pnpm + Turborepo; Biome only (no ESLint or Prettier). Run `pnpm lint`, `pnpm typecheck` and
  `pnpm test` before pushing.
- Tests run against real bindings over mocks: `packages/core` and `packages/db` in Node against a
  real Postgres (stage 68), the rest in workerd (`@cloudflare/vitest-plugin`) until stage 68 moves
  them.
- TypeScript strict; no `any` without a comment saying why. `Env` types come from `wrangler types`.
- Drawn screens: CI reads every screen in `design/mockups.json` for text contrast (light and dark),
  controls under 44 by 44 on a phone, text cut off or out of its box, and "undefined" and the like
  written or read out, and every shared part with axe-core. A new fault fails;
  `design/known-faults.json` holds the old ones and only shrinks. After screen work run `node design/tools/screens-check.mjs <screen>` and
  `node design/tools/parts-a11y.mjs --check` ([`design/README.md`](design/README.md), Checking the
  screens). Not checked, so for you and the review: a screen or state not in the list, text over a
  picture, a real phone's drawing, dark for the phone parts, and what the screen says.
- E2E: CI on a pull request runs none (the nightly full suite does, ADR 1170); locally run your area's specs (`pnpm --filter @composable-os/app exec playwright test
  <spec>`); one test per user journey (CONTRIBUTING.md, End-to-end tests).
- Every piece of work has an issue (ADR 1950): label it `building` when you start, and put "Closes #N"
  (or "Part of #N") in the PR's description. The repo is public: no customer names or unfixed weaknesses in either.
- Branch, open a PR against `main`, keep commits focused. Never commit account IDs, secrets or
  `.dev.vars`.
