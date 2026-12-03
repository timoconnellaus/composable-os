# AGENTS.md

Composable OS: a platform for composing products on a trusted host on Cloudflare. A product (its
packs, menu and words) is in `products/<id>/product.ts` (`products/gym`, `products/crm`); what is
deployed is a host, in `hosts/<id>/host.ts` (ADR 1002). Start with [`docs/architecture.md`](docs/architecture.md), use the
vocabulary in [`CONTEXT.md`](CONTEXT.md), and respect the decisions in [`docs/adr/`](docs/adr/).

## Working in a stage

- Each stage runs as: **interview** (agree how it works) → **spec** in `docs/stages/NN-name.md` → a
  **build session** in its own worktree → review → merge.
- A stage is not built until its interview has settled the questions listed at the end of its spec
  and the spec's status says "spec agreed".
- You will be pointed at a stage spec in `docs/stages/`. Build what it says. Its acceptance criteria
  are the definition of done.
- Record what a build step built in the spec's Status section, not in `docs/roadmap.md` or
  `docs/parallel-work.md` (CONTRIBUTING.md, Working in parallel), changing your step's own line
  to the format given there.
- Read current progress with `pnpm stage:status` (every stage's steps built, what can be built
  next, and what each waits on; `--next` lists the steps ready to build), not from the roadmap.
- If the spec turns out to be wrong or ambiguous, don't silently diverge. Stop and ask, or record the
  deviation and why in the PR description.
- A new significant decision gets an ADR (`docs/adr/NNNN-title.md`, next free number). If a decision
  changes, amend the old ADR with a dated note rather than deleting it.
- Keep `docs/architecture.md` and `CONTEXT.md` true when you change what they describe.

## Skills

Step-by-step instructions for common work are in [`skills/`](skills/), one folder each with a
`SKILL.md` (plain Markdown, for any agent; linked into `.claude/skills/`). Skills taken from other
projects are not in `skills/`: they are copied unchanged into `.claude/skills/` (`UPSTREAMS.md`).
Read the skill in full before starting the work it names.

- Writing a new extension, a new kind of record, or fields on other objects:
  [`skills/write-extension/SKILL.md`](skills/write-extension/SKILL.md).
- Adding tools, automations or dashboards to an extension:
  [`skills/add-automations-tools-dashboards/SKILL.md`](skills/add-automations-tools-dashboards/SKILL.md).
- Starting a company's own product (a client repo, its packs, the first deploy):
  [`skills/start-client-app/SKILL.md`](skills/start-client-app/SKILL.md).
- Adding a ready-made screen (a block) to a client app:
  [`skills/add-block/SKILL.md`](skills/add-block/SKILL.md).
- Loading a company's existing posts into its host: [`skills/import-content/SKILL.md`](skills/import-content/SKILL.md).
- Moving a studio's courses, videos and students from a course platform:
  [`skills/import-courses/SKILL.md`](skills/import-courses/SKILL.md).
- Moving a gym's exercise bank, programs and past training:
  [`skills/import-programs/SKILL.md`](skills/import-programs/SKILL.md).

- Any work on the site (`apps/marketing`): the `landing-page-generator` skill
  ([`.claude/skills/landing-page-generator/SKILL.md`](.claude/skills/landing-page-generator/SKILL.md),
  vendored, see `UPSTREAMS.md`). It ends in its three checks on the built page.

The first two end in `pnpm cos ext check packs/<id>` and `pnpm cos ext test packs/<id>`: the
checks the host runs on an extension, and its tests. When the platform, the contract or a skill
lacks what the work needs, changing it properly is part of the work; a shortcut or workaround in
extension code is never acceptable (ADR 0405).

## Rules that hold everywhere

- **Operations first.** Anything a user can do is an operation in the registry (`packages/core`) with
  zod schemas, a model-facing description, a permission and a risk class. UI, MCP and extension code
  call operations. They never write to D1 directly.
- **Core vs extension schema.** Core tables are `core_*` and change only via migrations in
  `packages/db`. Never touch `x_*` tables from migrations.
- **No ambient authority for extension code.** Dynamic workers run with `globalOutbound: null` and
  get only host modules. External access goes only through gatekeepers.
- **Identity and policy are not AI-configurable.** Auth secrets are env-only. Loosening approval
  policy is human-admin-only.
- **Code asks for a model role, never a model id.**
- **A name that depends on the host is written once,** in `hosts/<id>/host.ts` (for a
  client product, its repository's `product.ts`: `cos deploy` names its host from it at the first
  install and sets its label, issue #155). Packages
  name Workers and resources `cos-*`; a release, the installer and the UI read the host's names
  from its definition. `pnpm lint` fails on a retired name (`scripts/check-stray-names.mjs`).
- **Every operation declares its audiences.** `staff` is the default. Opening an operation to
  `customer` or `public` is a reviewed change (ADR 0402).
- **Rules live in the host.** Prices, places and what a customer may see are enforced by
  behaviours and the visibility seam, never by a block or a client app (ADRs 0401, 0404).
- **Client code never opens the database.** A client app reaches the host through the typed client
  only (ADR 0403).
- **A new behaviour is platform work.** A pack composes behaviours and does not hook writes.
- **Web and native share logic, not screens.**
- **Screens follow [`docs/ui-rules.md`](docs/ui-rules.md).** A PR that adds or changes a screen names
  the rules it applies; a finding no rule covers adds a rule, with the owner's agreement.
- **Screens meet [`docs/screen-standards.md`](docs/screen-standards.md).** Every screen is one of five
  kinds (library, editor, day's-work screen, record page, set-up page); a PR that adds or changes a
  screen names its kind and meets that kind's standard, or says which line it leaves out and why.
  Primitives (a button, a field, a picker, a sheet, colours, type) always come from the shared
  parts: never hand-write one; add the part when it is missing. Which patterns a screen uses is a
  design choice, made in a mockup the owner agrees before the build; a generic screen (the table,
  form or record page made from an object's fields) is used only for set-up lists and only where
  the mockup chose it (ADR 1081, U33, U34). `pnpm lint` refuses a hand-written `<select>`,
  `<textarea>`, `<table>`, `<input>` or `<button>` in a web block or the app, and a hand-written
  `<label>`, error line (`role="alert"`, or words in the destructive colour) or `aria-pressed` button
  (`scripts/check-shared-parts.mjs`; the parts are listed in `packages/ui/README.md`), and a
  block whose `dependsOn` does not match its imports.
  It also refuses a money, date or clock formatter written in screen code (`style: "currency"`,
  `Intl.DateTimeFormat`, `toLocaleDateString`, `toLocaleTimeString`): use the display helpers
  (`packages/sdk/src/display.ts`, from `@composable-os/client`; `scripts/check-display.mjs`).
  Times are the business's and no screen names a time zone (ADR 1083, U34.9): the helpers read
  the page's zone, a day or a time is picked with `date-time-picker` (the lint refuses an
  `<input>` or `Input` of type date, time or datetime-local), and the same check refuses the
  device's clock (`getHours()`, `viewerTimeZone()`), a day sliced off `toISOString()` and a zone
  said to the reader ("Times are in …", "(UTC)").
  It also refuses an id, slug or code shown as words in screen code (`{order.id}`, `title ?? id`,
  an id in a title, label or toast) and link words such as "View order" where the record's name
  belongs: show its name, adding it to the operation's output when the screen lacks it
  (`scripts/check-shown-ids.mjs`; U14, U34.1, R5).
- Vendored code (see `UPSTREAMS.md`) is edited deliberately. Note local changes in `UPSTREAMS.md`.

## The site

- **Keep the site current.** [`apps/marketing/SITE.md`](apps/marketing/SITE.md) says what
  composableos.dev claims, section by section; read it, not the page's source, to see whether
  your change touches the site. When a change adds or alters something the site describes (a pack
  or piece it lists, something marked "in design" that is now built, a connection, the commands in
  the developer section, what the offer covers), update the site and `SITE.md` in the same PR.
- **Use the skill.** Site work follows `landing-page-generator`: one goal and one call to action,
  only proof that can be sourced, and its three checks on the built page
  (`apps/marketing/README.md`). The angle and the look are in ADR 0465.

## The docs site

- **Keep the docs true in the same PR.** [`apps/docs`](apps/docs/README.md) (docs.composableos.dev,
  ADR 0930) is generated from the code. A PR that adds or changes a pack, a block or an operation
  updates the pack's `packs/<id>/docs/overview.md` (or the capability's `docs/overview.md`, or the
  guide in `docs/guides/` it touches) in the same PR, then runs
  `pnpm --filter @composable-os/docs generate` and commits what it writes.
- **Screens have pictures.** Each block is drawn with dummy data by [`apps/screens`](apps/screens/README.md).
  A PR that adds a block adds its preview (`apps/screens/previews/<block>.tsx`); a PR that changes
  a block, its pack's `client/` or a preview runs `pnpm --filter @composable-os/screens shoot` and
  commits the pictures. The docs check fails on a missing or stale picture.
- **Reference pages are never edited by hand**: everything under `apps/docs/src/content/docs/`,
  `apps/docs/src/sidebar.json` and `apps/docs/public/llms.txt` is the generator's. CI fails when
  they are stale, when a pack has no overview (and is not on the pending list in
  `apps/docs/docs.config.mjs`), or when a link is broken. A new pack gets its overview in the PR
  that adds it.
- **Only what is built**, plainly: an overview describes what the code does, with no status badges
  or caveats; what is not built is at most a line saying so.

## Tooling

- pnpm + Turborepo. Run `pnpm lint`, `pnpm typecheck` and `pnpm test` before pushing.
- Biome formats and lints. Don't add ESLint or Prettier.
- Tests run in workerd via `@cloudflare/vitest-pool-workers`. Prefer integration tests against real
  bindings over mocks.
- TypeScript strict. No `any` without a comment saying why.
- Generate Worker `Env` types with `wrangler types`. Don't hand-write them.
- E2E: locally run only the specs for the area you changed
  (`pnpm --filter @composable-os/app exec playwright test <spec>`); CI runs them all. A new stage
  adds one e2e test per user journey, not one per screen; tag a test `@phone` only when its phone
  layout differs (see `CONTRIBUTING.md`, End-to-end tests).

## Git

- Work on a branch, open a PR against `main`, and keep commits focused.
- Don't commit account IDs, secrets or `.dev.vars`.
