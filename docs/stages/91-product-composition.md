# Stage 91: The product as a whole composition

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Product, Host,
Client, Seed record, Shipped extension), ADRs [1160](../adr/1160-a-product-holds-its-whole-composition.md)
(the decisions this stage builds), [1002](../adr/1002-products-built-once-added-to-or-bespoke.md)
(products, built once, added to, or bespoke), [0980](../adr/0980-general-and-domain-packs.md)
(general and domain packs), [1080](../adr/1080-slices-object-roles-and-words-in-files.md) (words
in files), [1090](../adr/1090-the-builder.md) (the builder; its change list),
[0100](../adr/0100-stage-behaviour-and-object-contract-additions.md) (seed records) and
[1060](../adr/1060-a-clock-an-invocation-carries-into-a-tool-run.md) (the demo's carried clock);
stages [78](78-general-packs.md) (optional parts), [81](81-products.md) (products),
[82](82-rules-automations-pipelines.md) (the starting set), [86](86-slices-and-roles.md) (Part H,
message files and the glossary; bindings) and [87](87-the-builder.md) (the draft and its replay);
the architecture review `composability-report.md` (2026-12-03, approach 1); code:
`products/src/product.ts`, `products/src/check.ts`, `products/released.json`,
`products/test/products.test.ts`, `packages/core/src/extensions/shipped.ts`,
`packages/core/src/extensions/seed.ts`, `apps/runner/src/extensions/shipped-stamp.ts`,
`packages/core/src/build/draft.ts`, `packages/core/src/operations/demo.ts`,
`packages/demo-data/src/types.ts`, `packs/jobs/index.ts`.

Status: **spec agreed (owner, 2026-12-03).** ADR 1160 holds the decisions. Build may start.

## Goal

A new kind of business (trades, insurance, a law firm, a yoga studio) is mostly a folder:

```
products/trades/
  product.ts      packs, menu, glossary, features, bindings, starters, setup
  setup.ts        the set-up records and settings a business starts with
  messages/en.ts  the product's message overrides (stage 86 Part H)
  scenarios/       tests that walk a day of the business across its packs
packages/demo-data/src/trades/   its sample business
```

Someone composing a product writes that folder from packs that exist, runs `pnpm test`, and sees
every part of it checked against what the packs really declare: the places, the words, the
optional parts it switches on, how its objects' screens are ordered, its setup run on an empty
host, its demo loaded, and its scenarios walked. A business that starts on the product gets all of
it; a business already running on it gets what the product changes, by the rule below, without
losing its own edits.

The product still **names what packs offer and declares nothing** (ADR 1002). Setup makes records
of objects packs declare and sets settings packs declare; features switch parts packs declare;
bindings reorder patterns packs bind. Nothing in `products/` adds an object, a field, a behaviour
or a screen.

## What exists today (from the code, `main` at 2026-12-03)

- **`Product`** (`products/src/product.ts`) is `id`, `label`, `packs`, `retired`, `menu` and
  `words` (empty: "None yet"). `checkProduct` holds the menu to the catalog of packs the release
  carries; `checkHistory` holds `packs` to `products/released.json` (each product's packs ever
  listed). `products/test/products.test.ts` checks structure only. `gym` and `crm` ship.
- **Seeds.** An object may declare `seed` records (ADR 0100), inserted once when the object is
  first installed, with deterministic ids (`seedRecordId`), never re-applied. Jobs seeds two named
  pipelines, "Trades" and "Projects", with their stages (`packs/jobs/index.ts`), and its
  `defaultPipeline` setting defaults to "Trades". No product lists Jobs, and no client has it.
- **Install.** `installShippedExtensions` (`packages/core/src/extensions/shipped.ts`) installs
  each pack through `extension.install` as the system user, at a client's first request after a
  release or a change to its packs; `shipped-stamp.ts` records a finished run so the next isolate
  skips it.
- **Two lists of operation calls exist.** The demo (`packages/demo-data`, stage CO, ADR 1060) is
  "the operations that make it, in order, as plain data": steps with a `key`, an `op`, an `input`
  holding `{ $ref }` to earlier steps and `{ $find }` for records the host made, run by
  `demo.step` a budget at a time through the pipeline. The builder's draft (ADR 1090 decision 19,
  `packages/core/src/build/draft.ts`) is a list of recorded calls with ids carried from a dry run
  to the live run (`idsMapped`, `withIds`), dependencies between changes, and a dry run by
  simulation (`dryRunDraft`).
- **Starters** (stage 82, step 8 not built): the product lists starter rules, automations and
  Pipelines-pack pipelines; each client gets a copy (`core_starter`, with the shipped version's
  hash); a product change updates an untouched copy and only offers itself to an edited one.
- **Words** (stage 86 Part H, not built): `Product.words` becomes `Product.glossary`, and a
  product has `products/<id>/messages/en.ts`.
- **Demo data** exists for the gym only (`DEMO_DATASETS`).

## What the builder's replay gives install, and what it does not

The task was to see whether the builder's change list and replay can be reused at install. From
the code and ADR 1090:

- **Not the draft itself.** A builder change is a call of a *builder tool*, and since the owner's
  amendment of 2026-12-02 builder tools are the app's design only (records' shapes, views,
  dashboards, the menu, words, packs): `settings.update`, `extensionSettings.update`, `record.*`
  and `automation.*` are not builder tools. A product's setup is exactly those calls. The draft
  also lives in one client's database, is applied to a preview copy, and is published by a person
  (`build.publish` is human-only). Install has no person, no copy and no draft.
- **Not the reverses.** A builder tool declares how it is undone, for History. Setup is never
  undone: a business edits or deletes what setup made, as it would its own.
- **The demo's step format is the closer fit**, and setup uses it: `key`, `op`, `input` with
  `{ $ref }`; run in order through the pipeline as one actor; recorded per key so nothing runs
  twice.
- **Reused: the dry run.** The product check runs each product's setup by simulation
  (`dryRunDraft`'s path: ADR 0022's simulation with an overlay, ids carried) before a real run in
  the workerd test, so a setup that names a missing object, a wrong field or a refused value fails
  with the entry's key.

## Decided by the owner (2026-12-03)

The owner answered the interview of 2026-12-03 (`.kim/plans/2026-12-03-stage-91-the-product-as-a-full-composition.md`),
each question as recommended, and agreed the spec:

1. **Setup after a business has started** follows stage 82's starters: an untouched copy follows
   the product's change, an edited one is left, and a new entry reaches a running business only
   when the product marks it as an upgrade (Part C).
2. **Jobs' "Trades" and "Projects" pipelines move to products;** the pack keeps one plain
   pipeline so it still works as an addition. A pack seeds only what it cannot work without, in
   neutral words (Part D).
3. **An addition may switch a part on, never off** (Part E).
4. **Every product ships a demo and scenarios,** or fails the check; the CRM is on a short
   pending list (Parts G and H).

## The design

### Part A: what `Product` gains

```ts
export interface Product {
  id: string;
  label: string;
  packs: string[];
  retired?: string[];
  menu: Menu;                                   // stage 86 adds slices to it
  glossary?: Glossary;                          // stage 86 Part H (was `words`)
  starters?: Starters;                          // stage 82 step 8
  /** Switchable parts of each pack the product turns on (stage 78's `parts`). */
  features?: Readonly<Record<string, readonly string[]>>;
  /** How the product orders a pack's bindings: "<pack>.<object>" → its override, keyed by pattern inside. */
  bindings?: Readonly<Record<string, BindingOverride>>;
  /** The set-up records and settings a business starts with, in order. */
  setup?: readonly SetupEntry[];
}
```

The product's message file (`products/<id>/messages/en.ts`), its demo
(`packages/demo-data/src/<id>/`, keyed by the product's id) and its scenarios
(`products/<id>/scenarios/*.test.ts`) are found by convention, not named in the value.

**Glossary and messages** are stage 86 Part H's, built in its step 1, and not redesigned here.
This stage adds nothing to them but the compose-product skill's instructions for writing them.

**Starters** are stage 82's, built in its step 8. Setup (Part B) is everything else a product
starts a business with. The line: a starter is a thing with versions and an editor that a
business turns on and off (a rule, an automation, a Pipelines-pack pipeline); a setup entry is a
set-up record or a setting.

**Features** (Part D) and **bindings** (Part E) are the product's choices over what packs
declare. What a pack declares is stage 78's (parts) and stage 86's (bindings); this stage owns the
field on the product, its check, and its release history.

### Part B: setup

**The file.** `products/<id>/setup.ts` exports the product's setup, imported by `product.ts`:

```ts
export const setup = [
  { key: "pipeline:trades", record: { object: "jobs.pipeline",
      values: { name: "Trades", position: 1, description: "Work at a customer's site." } } },
  { key: "stage:trades:enquiry", record: { object: "jobs.stage",
      values: { name: "Enquiry", pipeline: { $ref: "pipeline:trades" }, type: "open", position: 1 } } },
  { key: "jobs:settings", settings: { pack: "jobs",
      values: { defaultPipeline: { $ref: "pipeline:trades" } } } },
  { key: "jobs:plain-pipeline", record: { object: "jobs.pipeline", seed: "jobs",
      values: { name: "Small jobs" } } },          // the pack's seed, renamed
  { key: "visit-reminder:on", call: { op: "x.jobs.setReminder", input: { hours: 24 } },
      upgrade: true },
] satisfies SetupEntry[];
```

**Three kinds of entry**, each run as one operation call:

| Kind | What | Runs as | After a release changes it |
| --- | --- | --- | --- |
| `record` | a record of a pack's or core's object; with `seed`, an update of that pack seed record instead of a new one | `record.create` (or `record.update` on `seedRecordId`) | updated where untouched (Part C) |
| `settings` | values of a pack's typed settings or core's settings | `extensionSettings.update` / `settings.update` | updated where untouched |
| `call` | any other allowed operation, for what has no record or setting shape | the named operation | never re-run; a new `call` reaches running businesses only with `upgrade` |

- **References.** A value may be `{ $ref: "<key>" }` (the id an earlier entry made) or
  `{ $seed: "<pack>.<object>.<seedKey>" }` (a pack seed record, by `seedRecordId`).
- **Who runs it.** The host, as the system user, through `invokeByName`, with the audit origin
  `product-setup` and the entry's key. Every behaviour, permission check and audit row is the
  host's own. Nothing writes a table.
- **What setup may call.** Not an outbound operation (anything that sends), and nothing about
  identity, approval policy, billing, or extension authoring (the builder's never list, widened).
  Starters' kinds (rules, automations, Pipelines-pack pipelines) are refused in setup: they are
  `starters`.
- **When it runs.** After `installShippedExtensions`, in the same run, once the client's packs
  are installed. The shipped stamp's list hash includes the client's product setup hash, so a
  release that changes setup runs it once per client at its next request, as a new pack is
  installed today. A failure writes no stamp, so the next request tries again; an entry that
  failed is retried, one that applied is not.
- **The ledger.** `core_product_setup` (migration 1870) has one row per entry key: its kind, the
  ids it made, the hash of the entry as shipped, the hash of the values it wrote, and its state
  (`applied`, `skipped`, `kept`, `failed` with the reason). It is the client's, exported and
  imported with its database. Stage 82 step 8's starters use the same table (kind `starter`) in
  place of a `core_starter` of their own, if stage 82 step 8 is built after this stage's step 2;
  whichever is built first makes the table.

### Part C: setup after a business has started (decision 1)

The same rule as stage 82's starters, so a business sees one behaviour:

| The business's copy | The product changes the entry | The product drops it | The product adds one |
| --- | --- | --- | --- |
| untouched (its values' hash matches the ledger) | updated in place | kept, marked `kept` | — |
| edited or deleted | left; the ledger notes the product's version | kept | — |
| (a new business) | — | — | applied |
| (a running business) | — | — | applied only when the entry has `upgrade: true`; else `skipped` |

- **A `call` entry** is never re-run when changed; a changed `call` is a new key.
- **`upgrade: true`** is a reviewed change: the entry must apply to a business that edited its
  setup (a `record` with `find` values that skips when one exists: "add the Inspection stage
  unless a stage of that name is in the pipeline"). The workerd test runs every upgrade entry
  against the product's demo with its setup edited.
- **A business moved onto a product** (`cos client product set`) is a running business: only
  upgrade entries apply.
- **A business's own product made in the builder** is copied with its starting product's setup
  ledger and takes no later setup changes, as it takes no later menu changes (ADR 1090 decision
  27). The builder does not edit `setup`: it is not the app's design.
- **History.** `products/released.json` grows from a list of packs per product to
  `{ packs, setup, features }`: each setup key with its shipped hash, and each pack's switched-on
  parts. `checkHistory` refuses a released `call` entry whose input changed (add a new key), and
  a released key reused for a different kind. The client kit's `products.json` keeps reading
  `packs`.

### Part D: pack seed or product setup (decision 2)

**The rule:** a pack seeds only what it cannot work without, in neutral words, so it works as an
addition with no product setup. Anything named for a kind of business is the product's setup.
`cos ext check` cannot judge a name, so the rule goes in the write-extension skill and the
stage 78 review list; the product check enforces the other half (setup names only objects and
seeds that exist).

**Jobs** (step 3): its seeds become one plain pipeline, "Jobs" (enquiry, quoted, accepted, in
progress, signed off, invoiced, lost: the stages the Trades seed has, without site visits in its
words), and `defaultPipeline` defaults to it. "Trades" and "Projects" move to the trades
product's setup (stage 89). The trades product may rename the plain pipeline through a `seed`
entry rather than add a third. No client has Jobs, so no data moves; Jobs' tests and e2e specs
read the plain pipeline.

### Part E: features (decision 3)

- `features: { <pack>: ["<part>"] }` (for instance `{ bookings: ["waitlist"] }`, were Bookings'
  waiting lists a part: today they are not, and no shipped pack declares a switchable part yet;
  stage 78's later steps declare the first) lists the **switchable** parts of each listed pack
  the product turns on (stage 78's `parts`, `switchable: true`: [stage 78, Declared parts](78-general-packs.md#declared-parts-step-5),
  ADR [1130](../adr/1130-neutral-identifiers-declared-parts-and-the-stock-pack.md); a part is
  never a whole object). A part with `needs` and no
  `switchable` turns on by itself and is never listed.
- **The check** refuses a pack the product does not list, and a name that is not a switchable
  part of that pack's manifest.
- **An addition may switch a part on, never off:** `COS_ADDITIONS` accepts `<pack>:<part>` beside
  pack ids, derived into the client's parts with the product's. That follows "additions only
  add" (ADR 1002 decision 4).
- **A product that stops listing a part** keeps it on for every running business that had it
  (as a retired pack is kept): `checkHistory` refuses a released part that is in neither
  `features` nor `retiredFeatures`. Turning a part off hides it and keeps its data (stage 78).
- **The host** passes a client's parts to the install, as it passes its packs.

### Part F: bindings

- `bindings: { "jobs.job": { board: { facts }, record: { tabs } } }`: per object, one
  `BindingOverride`, keyed by pattern inside (exported by `@composable-os/sdk`,
  `packages/sdk/src/bindings.ts`, stage 86 step 11, Part K). It carries order only (a queue's
  sort, filters, facts, tabs, sections: a listed subset reorders and may leave out an optional
  item, never add one). It does not reorder a queue's groups: they follow the pack's
  `queue.waiting` (amended 2026-12-03, with stage 86's amendment of that day). It has no wording: the product rewords a
  binding by overriding its message keys in `products/<id>/messages/en.ts`.
- **The check** refuses a key that is not an object of a listed pack, or a pattern the object
  does not bind, then calls `checkBindingOverride(objectSpec, override)` and reports its problems
  with the product's path.
- A place or tab may open a specific pattern as `<pack>.<object>:<pattern>`; the check accepts
  that form once stage 86 adds it to `PlaceItem`.
- The field is named `bindings`, not `screens`: a pack's `screens` (ADR 0660) are its blocks.

### Part G: the demo

- **One dataset per product,** keyed by the product's id, in `packages/demo-data/src/<id>/`. The
  demo job loads the client's product's dataset; a product without one shows no Load button.
- **The demo runs on top of setup.** A demo step may use `{ $setup: "<key>" }` for a record setup
  made (read from the ledger), so the demo does not make set-up records itself. The gym's demo
  moves anything that is the gym's setup out of its steps (step 6 lists them).
- **Required (decision 4):** the product check fails a product without a dataset,
  except those on `DEMO_PENDING` in `products/src/check.ts`, a list that only shrinks. The CRM is
  on it at first.

### Part H: scenarios

- **A scenario** is a Vitest test in `products/<id>/scenarios/`, run in workerd
  (`@cloudflare/vitest-pool-workers`), that walks one day of the business through operations as
  the people who do it: an enquiry becomes a quote, a visit, a sign-off and an invoice. It names
  operations, never tables, and asserts what each person would see (a Today item, a record's
  state, a message drafted).
- **The harness** (`@composable-os/products/testing`): `productHost(id, { demo?, edits? })` gives a
  host installed with the product's packs, parts and setup (and optionally its demo), and actors
  for an admin, a staff member of each pack role, and a customer. It is built on the core test
  helpers, not a second host.
- **The workerd product test** runs, for every product: its setup on an empty host (every entry
  applies, by simulation first, then for real), its setup twice (the second run changes nothing),
  each upgrade entry on its demo with setup edited, and its demo loaded on top.
- **Required (decision 4):** every product has at least one scenario, except those on
  `SCENARIOS_PENDING`, which only shrinks. These are not the e2e suite: a scenario tests the
  composition through operations in seconds; Playwright tests screens (CONTRIBUTING.md).

### Part I: variants

A variant (a yoga studio from the gym, an electrician from trades) is its own product with its
own id, history and clients. It shares by plain TypeScript: a product folder may export constants
(`products/gym/places.ts`, `products/gym/setup.ts`) and another product imports and spreads them.
There is no `extends` field, and the check reads each product as the value it is. A change to a
shared constant changes every product that imports it, which the check and scenarios of each then
test. Nothing shared lives outside a product folder until two products use it, then it moves to
`products/shared/`.

### Part J: where the check grows

| What | Where | When it runs |
| --- | --- | --- |
| features, bindings, setup's shape (kinds, keys unique, `$ref` earlier, `$seed` exists, objects and settings exist in the catalog, operations allowed), a demo and a scenario or pending | `checkProduct` (`products/src/check.ts`), the catalog gaining each pack's parts, bindings, settings and seed keys | `pnpm test` (Node), `cos ext check`'s product pass, the builder's product check |
| released setup keys, parts | `checkHistory` against `products/released.json` | `pnpm test`, `cos fleet upgrade` |
| setup and upgrade entries really apply, the demo loads, scenarios pass | `products/test/workerd/` and `products/<id>/scenarios/` (vitest-pool-workers) | `pnpm test` |

### Part K: the compose-product skill

`skills/compose-product/SKILL.md` (linked into `.claude/skills/`, named in `AGENTS.md`): how to
compose a product for a new kind of business, in order: a brief (the business's day, its objects
and their roles, the gaps by layer: pack, behaviour, product or nothing, as stage 89's domain
briefs are written), the packs and their parts, the menu and slices, the glossary and messages,
the bindings, the setup and its upgrade rule, the demo, the scenarios, and the checks it ends in
(`pnpm --filter @composable-os/products test`). It says what a product may not do (declare
anything; change a pack to suit it) and where that work goes instead (a pack, a behaviour,
ADR 0405). Written last, from composing the first new product.

## Out of scope

- What a pack declares as a part (stage 78) and what a binding holds (stage 86).
- New domain products themselves (trades, insurance, law): stage 89 writes their briefs and
  products; this stage gives them a place to go.
- Softening the builder's fork (a business's own product as a delta over its product): a later
  decision, as the review says.
- Setup that sends anything, or sets up identity, approval policy or billing.

## Acceptance criteria

1. `Product` has `features`, `bindings` and `setup`; `products/gym` and `products/crm` pass the
   check with each (gym's and CRM's setup may be empty).
2. A product whose setup names an object, field, setting or seed that does not exist, refers to a
   later key, repeats a key, or calls an outbound or never-allowed operation fails
   `checkProduct` with the entry's key.
3. A fixture product's setup runs on a new client after its packs install: every entry is
   `applied` in `core_product_setup`, the audit rows carry origin `product-setup`, and a second
   run changes nothing.
4. Each row of Part C's table is a test: untouched updated, edited left, dropped kept, new applied
   to a new business, skipped on a running one, applied on a running one with `upgrade`.
5. A client moved onto a product with `cos client product set` gets only upgrade entries.
6. `checkHistory` refuses a released `call` entry whose input changed and a released part dropped
   without `retiredFeatures`; `released.json` holds each product's setup hashes and parts.
7. Jobs seeds one plain pipeline; "Trades" and "Projects" are in no pack; Jobs' tests and e2e pass.
8. A product listing a part that is not switchable, or of a pack it does not list, fails the
   check; an addition `bookings:waitlist` turns the part on for that client only.
   *Amended 2026-12-03 (step 4, coordinator's answer):* no shipped pack declares a switchable
   part yet, so `bookings:waitlist` is illustrative. The criterion is met with fixture parts: the
   check's tests declare a switchable `waitlist` part on Bookings in a copy of the catalog
   (`products/test/features.test.ts`), and the install's test a fixture pack `ptlists` with a
   switchable `waitlist` part, which the addition `ptlists:waitlist` turns on for the client that
   adds it only (`apps/runner/test/product-parts.test.ts`).
9. A product binding an object not in its packs, a pattern the object lacks, or an override
   `checkBindingOverride` refuses fails the check.
10. The demo job loads the client's product's dataset; a demo step may name `{ $setup }`; a
    product with no dataset and not on `DEMO_PENDING` fails the check.
11. Gym and CRM each have a scenario that passes in workerd; a product with none, not on
    `SCENARIOS_PENDING`, fails the check.
12. `skills/compose-product/SKILL.md` exists, is linked and named in `AGENTS.md`, and a fresh
    session following it composes a fixture product that passes every check.
13. `docs/architecture.md`, `CONTEXT.md` and the docs site's products guide say what a product
    holds.

## Dependencies

- **Stage 81 step 4** (built): `released.json` and `checkHistory`.
- **Stage 86 step 1** (glossary, message files): built first. **Stage 86 step 11**
  (`BindingOverride` and `checkBindingOverride`, the binding contract): before step 5.
- **Stage 78's optional parts step** (step 5 today; `parts` with `switchable`): before step 4.
- **Stage 82 step 8** (starters): independent; shares the ledger (Part B).
- **Stage 89** (trades brief and product): before step 3's move lands in a product, and before
  step 8's skill is tested on a real new product.

## Migrations and numbers

Block **CY** in [`parallel-work.md`](../parallel-work.md): migrations 1870 to 1889, ADRs 1160 to
1169. ADR 1160 is written (this stage's decisions). Migration 1870 is step 2's
(`core_product_setup`). ADR 1161 is reserved for setup as built (step 2). A later step that needs
a number takes the next.

## Suggested build order

| # | Step | Needs | Where |
| --- | --- | --- | --- |
| 1 | Setup in the product, checked | stage 81 step 4 | `products/src` (type, check, catalog), `products/released.json`, `products/test` |
| 2 | Setup at install, the ledger and the upgrade rule | 1 | `packages/db` (1870), `packages/core` (`extensions/shipped.ts`, setup runner), `apps/runner` (stamp), `products/test/workerd` |
| 3 | Jobs' pipelines leave the pack | 2, stage 89's trades product | `packs/jobs`, `products/trades/setup.ts`, Jobs tests, e2e |
| 4 | Features: a product's parts | 1, stage 78's parts step | `products/src`, `packages/db` (`COS_ADDITIONS` parts), `packages/core` (install) |
| 5 | Bindings on the product | 1, stage 86 step 11 | `products/src` |
| 6 | A demo per product, on top of setup | 2 | `packages/demo-data`, `packages/core/src/operations/demo.ts`, `products/src` |
| 7 | Scenarios and the product test harness | 2 | `products/src/testing`, `products/<id>/scenarios`, `products/test/workerd` |
| 8 | The compose-product skill, docs and ADR notes | 2, 4, 5, 6, 7 | `skills/compose-product`, `AGENTS.md`, `docs/`, `apps/docs` |

**In parallel:** step 1, then 2; then 4, 5, 6 and 7 side by side as their needs are met; 3 when
the trades product exists; 8 last.

## Decided by this spec (open to override)

1. Setup uses the demo's step format, not the builder's draft (the section above says why).
2. Three entry kinds (`record`, `settings`, `call`), so the host can tell an untouched copy and
   update it; `call` is the escape and never updates.
3. Setup runs as the system user, origin `product-setup`, in the shipped install's run.
4. One ledger table for setup and stage 82's starters.
5. The demo is found by the product's id, not a field; scenarios by folder.
6. `released.json` changes shape; its readers change in step 1.
7. Variants are plain TypeScript; shared parts move to `products/shared/` only when two products
   use them.
8. The review's "journey tests" are called **scenarios** here: a **journey** is already stage 53's
   automatic sequence of messages and tasks (`CONTEXT.md`).

## Risks

- **The product becomes a second manifest.** The check refuses anything a product declares, and
  the skill says where that work goes instead.
- **Upgrade entries that surprise a running business.** Off unless marked, tested against an
  edited demo, and reviewed as code.
- **Feature combinations.** Each switchable part multiplies what a pack is tested in; stage 78
  keeps parts few and coarse, and every product's scenarios run on its own combination.

## Status

Spec agreed (owner, 2026-12-03). Each build step changes its own line here (CONTRIBUTING.md, Working in
parallel).

- **Step 1** — built — PR #671 — Setup in the product, checked: `Product.setup` (record, settings and call entries, `$ref`, `$seed`, `upgrade`), `checkSetup` in `checkProduct` over a catalog of packs' fields, seeds, settings and tools and core's operations, `released.json` as `{ packs, setup }` with `checkHistory` on setup keys; ADR 1160 note

- **Step 2** — built — PR #674 — Setup at install, the ledger and the upgrade rule: `core_product_setup` (migration 1870, a `$start` row per product for new or running), `beginProductSetup`, `runProductSetup` and `dryRunProductSetup` (`packages/core/src/extensions/product-setup.ts`, the builder's `simulatedCall`) run from cos-runner's `installShipped` after the packs, origin `product-setup` with the entry's key, the install record's hash carrying `productSetupHash`; workerd tests of every row of Part C in `apps/runner/test/product-setup.test.ts`; ADR 1161. Follow-up PR #681: an entry needing a pack the client lacks is skipped (`pack-missing`) and runs once the pack is installed, and a failed entry is retried with backoff (the install record's `retry`, five minutes doubling to six hours), never on every request (`apps/runner/test/product-setup-packs.test.ts`; ADR 1161 note)

- **Step 3** — not built — needs: step 2, the trades product (stage 89) — Jobs' pipelines leave
  the pack

- **Step 4** — built — PR #688 — Features: a product's parts: `Product.features` and `retiredFeatures`, checked against each pack's declared parts (the catalog's `parts`, `checkFeatures`); `released.json` holds each product's `features`, and `checkHistory` refuses a released part dropped without `retiredFeatures`; `COS_ADDITIONS` takes `<pack>:<part>` (`additionsOf`, `clientParts` in `packages/db/src/registry.ts`; the operator's checks in `cos client` read the release's switchable parts from `roles.json`); cos-runner's shipped list passes each pack the client's parts (`withParts`) and its install record's hash changes with them; a retired part stays on where it was on (`shippedFeatures`, in the boot install and `extension.install`); no shipped pack declares a switchable part yet, so the tests use fixture parts (criterion 8 amended); ADR 1160 note

- **Step 5** — not built — needs: step 1, stage 86 step 11 — Bindings on the product

- **Step 6** — built — PR #679 — A demo per product, on top of setup: datasets keyed by product id, `demo.status` and `demo.step` offer only the client's product's; `{ $setup: key }` read from `core_product_setup` and kept (Clear leaves it), made by the demo from the entry where setup made nothing (a running business, a deleted record); `checkProduct` requires a demo (`DEMO_PENDING`: crm) and holds each `$setup` to a record entry (`demoSetupKeys`); moved from the gym's demo into `products/gym/setup.ts`: knowledge sections Safety and Front desk, help topics Booking classes and Memberships and passes, content category News; workerd test in `apps/runner/test/demo-gym.test.ts`; ADR 1160 note

- **Step 7** — built — PR #682 — Scenarios and the product test harness: `productHost(id, { demo, edits, upgradesLater })` (`products/src/testing`, `@composable-os/products/testing`) installs the product's packs, dry-runs, runs and re-runs its setup (failing with the entry's key), and gives an admin, a member of staff, a holder of each pack role and customers, each calling operations through the pipeline; built on cos-runner's test host, whose setup file gives it its runtime (`apps/runner/test/products/`; core depends on the products package, so the harness cannot import core), and run in workerd by a run of their own on cos-runner's host (`apps/runner/vitest.products.config.ts`, `test:products`, part of the runner's `test`); scenarios `products/gym/scenarios/a-day-at-the-gym.test.ts` (Bookings, Memberships, Knowledge: timetable, a pass at the desk, a member's booking, the coach's procedure and ticks) and `products/crm/scenarios/an-enquiry-becomes-a-sale.test.ts` (Leads and Deals: a lead to a won deal); the product test `productTest` per product (`products/test/workerd/<id>.test.ts`, and the fixture's for its upgrade entry): setup new and twice, every set-up record edited, the demo on top, then the upgrade entries on that running business; `checkProduct` requires a scenario (`SCENARIOS_PENDING`, empty), the catalog gaining `scenarios`

- **Step 8** — not built — needs: step 2, step 4, step 5, step 6, step 7 — The compose-product
  skill, docs and ADR notes

## Questions for the owner

None open. The four questions were settled on 2026-12-03 (see "Decided by the owner").
