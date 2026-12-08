# Stage 92: Products in repositories of their own

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTRIBUTING.md`](../../CONTRIBUTING.md) (How CI is
laid out), ADRs [1180](../adr/1180-products-in-repositories-of-their-own.md) (the decisions this
stage builds), [1002](../adr/1002-products-built-once-added-to-or-bespoke.md) (products and hosts),
[1160](../adr/1160-a-product-holds-its-whole-composition.md) and
[1161](../adr/1161-product-setup-as-built.md) (what a product holds),
[0420](../adr/0420-packs-as-packages-as-built.md) and
[0422](../adr/0422-client-repos-and-one-command-as-built.md) (packs, client repositories, the client
kit), [0610](../adr/0610-three-homes-for-a-client-hosted-by-default.md),
[0611](../adr/0611-one-host-a-database-per-client.md) and
[1101](../adr/1101-postgres-the-only-database.md) (one fleet, now one for each group of products), [1170](../adr/1170-a-quick-check-on-pull-requests-the-full-suite-nightly.md)
(CI); stages [81](81-products.md), [91](91-product-composition.md) and [67](67-postgres.md); code:
`products/`, `hosts/`, `packages/product`, `packages/demo-data`, `packages/core/src/product.ts`,
`packages/core/src/operations/demo.ts`, `packages/db/src/registry.ts`,
`apps/runner/src/extensions/shipped-list.ts`, `apps/runner/test/products/`,
`packages/create-composable-os/src/` (`client-repo.ts`, `main.ts`, `fleet/`), `scripts/release/`,
`.github/workflows/`, `apps/docs/scripts/extract.mjs`.

Status: **spec agreed (owner, 2026-12-08).** He answered the spec's questions in his interview of
the same day (below, "Decided by the owner", decisions 7 to 11). ADR 1180 holds the decisions.
Build may start.

## Goal

Three repositories, each with one job:

| Repository | Visibility | Holds | Releases |
| --- | --- | --- | --- |
| `timoconnellaus/composable-os`, the platform | public | packages, apps, packs, the CLI, skills, the fixture product and the fixture host | npm packages; its source at a tag |
| `Composable-OS/crm` | public | the CRM product, its demo and scenarios, `hosts/crm` | the CRM host |
| `Composable-OS/products` | private | the gym and trades products, their demos and scenarios, the domain briefs, `hosts/composable`, the fleet's workflows | the fleet's host |

The platform names no product but its fixture. A product repository is built like a client
repository: it pins a released platform version, adds its products and its host, checks and tests
them, builds its host's release, and (the private one) deploys the fleet. `main` of the platform is
never broken on the way, and the first gym client's way to deploy keeps working.

## What exists today (from the code, `main` at 2026-12-08)

### What would move

- **Products** (`products/`, package `@composable-os/products`, private, not on npm):
  `gym/product.ts`, `gym/setup.ts`, `gym/scenarios/a-day-at-the-gym.test.ts`,
  `crm/product.ts`, `crm/scenarios/an-enquiry-becomes-a-sale.test.ts`, their product tests
  `test/workerd/gym.test.ts` and `crm.test.ts`, and `released.json` (both products' history in one
  file). The same package holds the framework every product uses: `src/` (`Product`,
  `checkProduct`, `checkHistory`, `checkBespokeProduct`, `catalogOf`, setup, `core-pages.ts`) and
  `src/testing/` (the product harness, `productTest`).
- **The demo gym**: `packages/demo-data/src/gym/`, 8 files, 2,519 lines, and
  `test/gym.test.ts`. The rest of `packages/demo-data` (the step types, `build.ts`, `random.ts`,
  `time.ts`) is the framework every dataset uses. The package is private, not on npm.
- **Hosts** (`hosts/`, package `@composable-os/hosts`, private): `crm/host.ts` (names `crm-*`,
  `defaultProduct: "crm"`), `composable/host.ts` (the fleet: names `composable-*`, every pack),
  `index.ts` (`hosts`, `DEFAULT_HOST = crm`, `FLEET_HOST = composable`) and `active.ts` (the
  module a build replaces; it points at `crm`). Both hosts name `updateRepository:
  "timoconnellaus/composable-os"`.
- **The parked control plane**, `hosts/crm/apps/control` (`@composable-os/control`): 50 files,
  22,819 lines of TypeScript, SQL and scripts (23,023 with its configs), depending on
  `@composable-os/core`, `hosts` and `release` from the workspace, none of them published. ADR 1101
  decision 7 parked it; stage 67 left it out and named its removal, with the namespace placement,
  as COS-69. This stage deletes it (decision 9, Part J).
- **The domain briefs**: `docs/domains/` (`README.md`, `trades.md`, `insurance.md`, `law.md`; 488
  lines).
- **Skills for products**: `skills/product-gym` and `skills/product-tradies`, linked from
  `.claude/skills/` and listed in `skills/README.md`.
- **The fleet's workflows**: `.github/workflows/fleet-operate.yml` and `fleet-staging-check.yml`,
  with `scripts/fleet-operate.mjs`, `scripts/fleet-staging-check.mjs` and their tests. They hold the
  fleet's environments (`fleet`, `fleet-live`, `fleet-check`) and secrets, and run `cos` from a
  release published by this repository (`--require-gh`).

### Every place the platform names a product or the catalogue

A search of every file outside `products/`, `hosts/` and `packages/demo-data/` (Markdown and
generated docs pages left out) for the catalogue (`PRODUCTS`, `PRODUCT_IDS`, `productById`,
`releasedProducts`, the `gym` and `crm` exports), the demo datasets, the host list
(`@composable-os/hosts`, `DEFAULT_HOST`, `FLEET_HOST`, `hosts/crm`) and `gym` or `crm` written as a
product id (in `COS_PRODUCT`, `COS_PRESET`, `--product`, `clientPacks(`, `product:`) finds **50
files**, after two false matches are taken out (`packages/agent-voice` has a `DEFAULT_HOST` of its
own). The brief's quick count of about 40 left out the tooling that reads the host list. Grouped:

1. **The host's own code reads the catalogue: 4 files,** and 4 more inside the packages that move
   in part. `packages/core/src/product.ts` (`productById`, and the host's `defaultProduct`),
   `packages/core/src/operations/demo.ts` (the datasets, through `packages/demo-data/src/index.ts`'s
   `DEMO_DATASETS`), `packages/db/src/registry.ts` (`PRODUCT_IDS`, `productById`: a client's packs
   and parts, and the check on `COS_PRODUCT`; its three derivations already take a `ProductLookup`
   with `productById` as the default) and `apps/runner/src/extensions/shipped-list.ts`
   (`productById`). Inside: `products/src/index.ts` (imports `gym` and `crm`, builds `PRODUCTS`),
   `products/src/testing/index.ts` and `suite.ts` (`productById`), and
   `packages/demo-data/src/index.ts` (imports the gym's dataset).
2. **The CLI and the release's client kit read the catalogue: 4 files.**
   `packages/create-composable-os/src/client-repo.ts` (`PRODUCTS`, for `cos product copy`),
   `fleet/clients.ts` and `fleet/settings.ts` (`PRODUCT_IDS`, `productById`, for `cos client add
   --product` and the setting checks), `scripts/release/client-kit.ts` (`releasedProducts`, written
   as the kit's `products.json`). The CLI is published (`@composable-os/cli`), so today it carries
   the catalogue compiled in.
3. **Tooling reads the host list or names a host: 14 files.** `packages/create-composable-os/src/main.ts`
   and `app.ts` (and `client-repo.ts`, counted in group 2) (`hosts`, `DEFAULT_HOST`: `cos install`, `cos create`'s release),
   `packages/client-gen/src/node/cli.ts`, `apps/runner/scripts/bundle.mjs`, `scripts/deploy.mjs`,
   `scripts/release/build-release.ts` (`--hosts all`), `changelog.ts`, `check-npm-packages.ts`
   (`--release crm`), `push-checks-image.ts` (`FLEET_HOST`), `apps/docs/scripts/extract.mjs` (the
   docs site's solution pages come from `hosts`), `scripts/fleet-operate.mjs` and
   `scripts/fleet-staging-check.mjs` (`--product crm`); `scripts/release/manifest-lib.ts` and
   `scripts/check-stray-names.mjs` name `hosts/crm` in a comment and a rule's message.
4. **Tests name gym or crm as a product or host: 28 files**, plus the products package's own.
   - app: `apps/app/test/places.test.ts`; e2e `places.spec.ts` and `record-tabs.spec.ts` (the dev
     server runs `hosts/crm`, so they assert the CRM's menu);
   - runner: `test/demo-gym.test.ts`, `s81-6.test.ts`, `shipped-list.test.ts`;
     `test-two-clients/products.test.ts`, `scopes.test.ts`, `shipped-stamp.test.ts`;
   - core: `places.test.ts`, `presets.test.ts`, `record-tabs.test.ts`, `s81-6.test.ts` (the gym's
     14 places and the coach's menu are asserted here);
   - CLI: `fleet.test.ts`, `fleet-settings.test.ts`, `hosted-product.test.ts`, `s81-6.test.ts`;
   - db: `test/client-environment.test.ts`, `testing/two-clients.ts`
     (`TWO_CLIENT_PRESETS = { a: "gym", b: "crm" }`);
   - `packages/client-gen/test/generate.test.ts` and `targets.test.ts` (`product: "gym" | "crm"` as a
     generated client's label), `packages/product/test/packs.test.ts` (imports `hosts/crm/host.ts`);
   - scripts: `check-stray-names.test.mjs`, `fleet-operate.test.mjs`, `fleet-staging-check.test.mjs`;
     release: `test/hosted-product.test.ts`, `manifest-lib.test.ts`, `checks-image.test.ts`.
   - In `products/test/`: `products.test.ts`, `bespoke.test.ts`, `setup.test.ts` and
     `fixtures/fixture-product.ts` use `gym` or `crm` (the fixture is "the CRM with Jobs" and
     imports `products/crm/product.ts`); `apps/runner/test/product-setup.test.ts` and
     `product-setup-packs.test.ts` use the fixture by relative path; `packages/demo-data/test/gym.test.ts`.

Not counted above and needing no change: **38 files import `host` from `@composable-os/hosts/active`**
(names, the update repository, the billing page). They keep doing so; only what the module points
at changes.

Also wired to the products' paths: `apps/runner/vitest.products.config.ts` (globs
`products/*/scenarios` and `products/test/workerd`), `turbo.json`
(`@composable-os/products#test`'s inputs), `pnpm-workspace.yaml` (`hosts`, `products`,
`hosts/*/apps/*`), `biome.json`, the six packages that depend on `@composable-os/products` (core,
db, runner, app, the CLI, the release scripts), and `scripts/check-generated.mjs`
(`products/test/__snapshots__/expanded-objects.json`, which reads packs, not products, and stays).

**48 Markdown files** name `products/gym`, `products/crm`, `hosts/composable`, `hosts/crm`, the demo
gym or `docs/domains`; most are ADRs and stage specs, which are records and keep their words.

### How a client repository consumes the platform today

- **Published to npm** (`scripts/release/npm-packages.ts`): `@composable-os/client`, `sdk`,
  `product` (`defineClientProduct`, `defineHost`), one `@composable-os/pack-<id>` per pack,
  `@composable-os/cli` (bundled) and `create-composable-os`, every one at the release's version. The
  CLI is on npm at `0.1.0-beta.26`; `@composable-os/product` shows `0.1.0-beta.7` as its latest,
  so not every package has been published at every version (publishing is behind the
  `NPM_PUBLISH` variable). Not published: core, db, auth, the apps, the gatekeepers, `products`,
  `demo-data`, `hosts`, `release`.
- **Published to GitHub releases** (`release.yml`): for each host in `hosts/index.ts`, a bundle
  `composable-os-<host>-<version>.tar.gz` and its manifest (the built Workers, the migrations, the
  client kit; the manifest names its `commit`), one `SHA256SUMS`, a build attestation. The latest
  is `v0.1.0-beta.26` (2026-12-02).
- **`cos create`** writes `product.ts` (`defineClientProduct({ id, label, platform: { version,
  release, repository }, packs, web })`), a `package.json` with `@composable-os/cli`, `product` and
  `sdk` at the version, `AGENTS.md`, `skills/`, `apps/web` and `extensions/`, all from the client
  kit of the release `platform.release` names at `platform.repository`.
- **`cos deploy`** never builds the host: it deploys the verified release's Workers as they are,
  with the client's names, packs, own extensions and bespoke product given as deploy-time
  settings. **A client repository cannot build a host, and cannot give one a product it did not
  ship with.**
- **The client kit** carries `packs.json`, `products.json` (each product's packs, retired packs and
  parts; no menu), the template, the skills, the blocks, the contract and `roles.json`.

### What a product repository needs that a client repository does not have

1. **A build of the host with its own products compiled in.** The host's Workers are bundled from
   the workspace (`build-release.ts`, `apps/runner/scripts/bundle.mjs`, the app's Vite build), which
   no npm package carries. `COS_HOST` can already point at a `host.ts` outside the repository
   (`packages/product/src/node.ts`, `hostFile`); nothing does the same for the catalogue.
2. **Its own release:** reproducible, with `SHA256SUMS`, a manifest and, for the fleet, a way
   `cos fleet install` and `cos fleet upgrade` can fetch and verify it from a private repository.
3. **The operator's Worker** (`apps/operator`) built into the fleet's release: it is platform code
   and comes with the host's source.
4. **`checkProduct` and `checkHistory` outside the platform.** The catalog they check against is
   made by `products/test/carried.ts` from every `packs/<id>` and core's registry, by path; a
   repository without the source has neither. `released.json` is one file for both products.
5. **The product tests and scenarios in workerd.** The harness
   (`@composable-os/products/testing`) is given its runtime by cos-runner's test setup
   (`apps/runner/test/products/harness.ts`, `runtime.ts`), and runs under the runner's vitest
   config (`vitest.products.config.ts`), which globs this repository's `products/`.
6. **The fleet's workflows,** environments and secrets, and the fleet's install and upgrade
   commands pointed at its own releases rather than the platform's (`updateRepository`).

## Decided by the owner (2026-12-08)

From the interview "Products in a private repo" of 2026-12-08, his change the same day (decision 4),
and his answers to this spec's questions and agreement to it the same day (decisions 7 to 11):

1. **These move to a private repository:** the product definitions (the gym now; trades, still to
   be written, is written there and never in public), their demo data and scenario tests, the
   domain briefs (`docs/domains`: trades, insurance, law), and the fleet's host definition
   (`hosts/composable`), so the fleet is built and deployed from the private repository.
2. **Packs stay in the public repository,** including Programs. He was offered moving domain packs
   and did not choose it.
3. **The private repository is built like a client repository:** it depends on the published
   platform packages, adds the products, and builds and deploys the fleet. Delivering a product to a
   running host as pinned data (ADR 1002 decision 5) was offered and not chosen.
4. **The CRM moves to its own repository, and that repository is public.** It holds the CRM product,
   its demo data and scenarios, and `hosts/crm`'s host definition, and is built the same way as the
   private one: the public worked example of a product repository. The platform keeps only a small
   fixture product. He was first offered, and accepted, keeping the CRM in the platform repository
   as its test subject, then changed it the same day: "we should move the crm to it's own repo too
   I think - but make it public".
5. **It is done now,** beside the Postgres move (stage 67), not after it.
6. **The gym product as it is today stays readable in the public repository's history;** history
   is not rewritten.
7. **A product repository is for a group of products that are deployed together.** "There might be
   separate deployments though - so it's one repo for a group of products. Tradies and gym will go
   together. Insurance coming soon will need its own. As insurance will be deployed to a different AWS
   account" (his answer to this spec's first question).
   `Composable-OS/products` is the gym and trades group and its fleet. A later group (insurance)
   gets a repository and a deployment of its own, made the same way. He was offered a repository
   for each product and did not choose it.
8. **A product repository builds its host from the platform's source at a released version,**
   checked against that release's manifest (Part C). The host's Workers are not npm packages, and
   publishing the some forty workspace packages they need was not chosen; "depends on the
   published platform packages" (decision 3) holds for everything a person writes in a product
   repository (types, checks, the CLI, the SDK, packs). A git submodule was rejected (ADR 1180).
9. **The parked stage 10 control plane is deleted in this stage:** "Delete it now as part of this
   stage". The spec had recommended leaving it parked until COS-69; he did not take that. With it
   go everything that exists only for it and, since nothing else then deploys a host into a
   Workers for Platforms dispatch namespace, the deploy engine's namespace path, which is what
   COS-69 was to remove. COS-69 is superseded by step 8 (Part J).
10. **The fleet's release is verified by checksums only,** inside the same private repository and
    behind its reviewed environments. No new GitHub plan: the `Composable-OS` organisation is on
    GitHub Free, where build attestations in a private repository are not available. The cost,
    plainly: trust in what the fleet runs rests on who can push to and release from
    `Composable-OS/products`, not on a signature anyone can check.
11. **The CRM repository is licensed FSL-1.1-ALv2 with the CLA,** the same as the platform. MIT, as
    blocks are, was offered and not chosen.

Standing decisions: one fleet for every product (ADR 1101) is narrowed by decision 7 to one fleet for each group of products; the public repository is
licensed FSL-1.1; a client's repository is ours while it is hosted (ADR 0610). The repositories
`Composable-OS/crm` (public) and `Composable-OS/products` (private) exist, empty, in the
`Composable-OS` organisation; filling them is step 4 and step 5. The platform stays
`timoconnellaus/composable-os`; whether and when it moves into the organisation is not decided
(Part I).

## The design

### Part A: the catalogue is a build input

- **One module, `@composable-os/products/catalogue`,** exports the build's `products` (by id) and
  `demos` (each product's dataset, by product id). Every reader in group 1 reads it: `productById`,
  `PRODUCT_IDS` and `releasedProducts` are read from it, and `DEMO_DATASETS` is `demos`.
  `products/src/index.ts` no longer imports a product.
- **`COS_PRODUCTS` names the catalogue a build is for** (a path to a `catalogue.ts`), as `COS_HOST`
  names the host: `productsAlias()` beside `hostAlias()` in `packages/product/src/node.ts`, used by
  the runner's bundle, the app's Vite config, the vitest configs and `build-release.ts`. Unset, the
  platform's own: `products/catalogue.ts`, which lists the fixture only once step 6 is done.
- **A host's `defaultProduct` must be in its build's catalogue;** `build-release.ts` refuses
  otherwise.
- **The demo data splits:** `packages/demo-data` keeps the framework; a product's dataset is in its
  own folder (`products/<id>/demo/`), and `products/<id>/` is the whole product (ADR 1160's
  convention, the demo moved in beside it).

### Part B: the CLI and the kit read products from the release

- **`products.json` carries each product whole** (its packs, retired packs, parts, menu, setup keys
  and label), so `cos client add --product`, the setting checks and `cos product copy` read the
  release the command works against, never a catalogue compiled into the CLI. `fleet/clients.ts`
  and `fleet/settings.ts` pass the registry a `ProductLookup` built from it (the parameter exists).
  An older kit without menus is still read for packs; `cos product copy` then says the release is
  too old.
- **`catalog.json`** in the kit: what a product may name (every carried pack's `PackFacts`, core's
  operation facts, `CORE_PAGES` and the rest of `core-pages.ts`), written by the release from what
  `carried.ts` reads today. `checkProduct` takes it as it takes a `Catalog` now.
- **The CLI's host list goes.** `cos install`, `cos create` and `client generate` take the host and
  its repository from `--repo` and the release's manifest (which carries the host definition); with
  no `--repo`, `cos install` and `cos create` use the CRM repository, written once in the CLI as
  the public example.

### Part C: building, checking and testing a product repository

A product repository looks like this:

```
package.json            @composable-os/cli, product, products, demo-data, sdk at one platform version
platform.json           { "version": "0.2.0" }: the platform its host is built from
hosts/<id>/host.ts      its host (names, updateRepository: this repository)
products/catalogue.ts   export const products = { ... }; export const demos = { ... }
products/<id>/          product.ts, setup.ts, demo/, scenarios/, messages/
products/released.json  this repository's products' history
.github/workflows/      check, nightly, release (and, private only, the fleet's)
```

- **`cos product check`**: `checkProduct` for each product against the version's `catalog.json`,
  `checkHistory` against `products/released.json`, the demo's `$setup` keys and each product's
  scenarios present (ADR 1160 decision 7). Needs npm only; runs on every pull request there.
- **`cos product test`**: fetches the platform's source at the commit the version's manifest names,
  checks the commit (the manifest's SHA-256 against `SHA256SUMS` and the attestation, as an install
  does), installs it, and runs the runner's products suite with `COS_PRODUCTS` and the scenario
  globs pointed at this repository: every product's `productTest` and its scenarios in workerd.
  The source is cached by commit.
- **`cos release build --version <v>`**: the same source, `COS_HOST` and `COS_PRODUCTS` pointed at
  this repository, `build-release.ts` for its one host, twice, hashes compared. The manifest gains
  `platform: { version, commit }`. The bundle's name is unchanged
  (`composable-os-<host>-<version>`), so deployments' state and `assertSameProduct` read it as
  before: the fleet stays host `composable`, the CRM host `crm`.
- **`--platform-source <dir>`** on the last two, for the platform's own CI and for running a
  product repository against an unreleased platform (Part E).
- **The fleet's release is checked by its checksums** (decision 10). The private repository's
  release workflow builds it, twice, and publishes it as a release of `Composable-OS/products` with
  `SHA256SUMS` and no attestation. Its fleet workflow, in the same repository and behind the same
  reviewed environments, fetches it with that repository's token and checks every file against
  `SHA256SUMS`: `cos fleet install` and `upgrade` gain `--checksums-only`, refused unless the
  release is in the repository the run is in (`GITHUB_REPOSITORY`). `--require-gh` stays for a
  public release. The CRM repository is public and keeps attestations as the platform has them.
- **Versions.** A product repository's release has its own version; it moves when its products,
  its host or its platform version change.

### Part D: the fixture product and the fixture host

What the platform's tests use in place of the gym and the CRM. Each item is something only the
gym or the CRM covers today:

- **`products/fixture`**: packs with pack roles and record tabs (Bookings, Memberships, Deals,
  Leads, Jobs: role menus as the gym's coach has, a record tab as the CRM's contact page), a menu
  with places, tabs, Settings by place and a role's own menu; setup with every entry kind,
  `$ref`, `$seed` and an upgrade entry (today's fixture, standing alone); a switchable part
  (fixture parts, as stage 91 step 4's tests); a retired pack and a released part in its
  `released.json`; a small demo with a `$setup` reference, a failed charge and a payment; one
  scenario across two packs. Its label is "Fixture". It is not sold and never deployed.
- **Variants for tests** are defined in the test that needs them, with ids `fixture-<name>`
  (`fixture-b` for the second of the two-client tests in place of `crm`).
- **`hosts/fixture/host.ts`**: the platform's default host (`hosts/active.ts`), names `fixture-*`,
  `defaultProduct: "fixture"`, `updateRepository` the platform. Local development, the e2e
  suite, the release tests and the install test run it. The fleet's code (`cos fleet`, `cos client`,
  the operator's Worker, the two-client suite) is tested on it too: a fleet is a host, not a
  product.
- **The 28 test files of group 4** move from `gym` and `crm` to `fixture` and `fixture-b`. What
  they asserted about the gym's own menu (14 places, the coach's 6) moves with the gym to its own
  repository's product test.

### Part E: what the platform's CI loses, and what replaces it

Lost when the gym and the CRM leave: their product tests and scenarios (`test:products`), the gym
and CRM structure tests (`products/test/products.test.ts`), the demo gym's load, clear and refusal
tests (`demo-gym.test.ts`, `packages/demo-data/test/gym.test.ts`), the CRM release bundle that
`check-npm-packages.ts` makes a client repository from and `install-test.yml` installs, and the
gym-shaped assertions in the 28 files.

Replaced by:

- **The fixture,** on every pull request, through the same tests (Part D), and the fixture host's
  bundle in the npm-packages job and the install test.
- **The CRM repository's scenarios against the platform's `main`, every night,** in the full suite
  (`nightly.yml`, ADR 1170): a job checks out `Composable-OS/crm` at its `main` and runs
  `cos product check` and `cos product test --platform-source .`. A failure opens the
  `nightly-failure` issue as any other. It also runs before a release, in `release.yml`'s suite.
  It is **not a check on pull requests**: one repository's red `main` would block every platform
  pull request, and ADR 1170 keeps pull requests to the quick check.
- **The private repository's scenarios against the platform's `main`, every night,** run there
  (`schedule`), checking out the public platform at `main`; a failure opens an issue in the private
  repository, which the coordinator reads. The platform never holds a token to the private
  repository.

### Part F: what else changes

- **`hosts/active.ts`** points at `hosts/fixture`. `hosts/index.ts` lists the fixture only;
  `FLEET_HOST` goes (the fleet is the private repository's host).
- **The release** (`release.yml`, `build-release.ts --hosts all`) builds the fixture host for its
  own checks and publishes no host bundle a business runs; it publishes the npm packages (now with
  `@composable-os/products` and `@composable-os/demo-data`) and a release whose manifest and
  `catalog.json` name the commit. `updateRepository` for the CRM is the CRM repository, for the
  fleet the private one.
- **The docs site:** `extract.mjs` stops reading `hosts/index.ts` for solution pages
  (`solutions/crm.md` goes); the products guide uses the fixture and links to the CRM repository as
  the worked example; `reference/cli.md` gains the new commands; the generated pages are
  regenerated.
- **The marketing site:** `SITE.md`'s gym page (`/solutions/gyms/`) stays: it sells to gyms and names
  pieces, which are packs, not the gym product's definition. The developer commands it names gain
  `cos product check|test` and `cos release build` (AGENTS.md, The site).
- **The demo gym for staging and local development:** staging is the fleet, which gets the gym's
  demo from the private repository's release. Local development in the platform gets the fixture's
  demo; `COS_DEV_PACKS` stays.
- **Skills:** `product-gym` and `product-tradies` move to the private repository (with the gym's and
  trades' files they describe). `write-extension`, `start-client-app` and `import-programs` keep
  the gym as an example business and drop the gym product's paths and `cos product copy gym`.
- **Stage specs and ADRs** keep their words (records). `docs/architecture.md`, `CONTEXT.md`,
  `docs/deploying.md` (the fleet's runbook, which names its client's settings, moves to the private
  repository, leaving the general part) and `docs/handoff.md` say what is true.
- **Stage 91 step 3** (Jobs' pipelines leave the pack) is split: the pack's change is the
  platform's, the trades product's setup is the private repository's.

### Part G: the order of moving

`main` stays green at every step, because everything leaves only after it works elsewhere:

1. Steps 1 to 3 change the platform with the gym and the CRM still in it: the catalogue becomes a
   build input whose default lists gym, crm and the fixture; the tests move to the fixture; the
   new commands and packages are released (a beta).
2. Steps 4 and 5 fill the two repositories from that release, copying the files with their
   current content (not `git filter-repo`: history stays in the platform). Each builds its host,
   and the private one's release is installed on the staging fleet by the owner, proving the same
   host id, names and clients carry over.
3. Step 6 removes them from the platform, sets the fixture as the only product, and turns on the
   guard. Nothing in the platform imports what it removes by then.

**The first gym client's deploys.** Its own repository names `release: "crm"` at the platform
repository on an older beta, with Ticketing, and deploys into its own Cloudflare account. Releases
already published are never deleted, and the npm packages it installs are pinned, so its
`cos deploy` keeps working unchanged. Stage 67 already holds that host on the last release before
the Postgres switch and moves the gym onto the fleet as a fresh install; from then its host comes
from the private repository's release. If it upgrades before that, its `platform.repository`
becomes the CRM repository (release `crm`): `cos upgrade` says so when the platform has no `crm`
bundle at the version asked for.

**Beside stage 67.** This stage touches `packages/db` only in `registry.ts`'s product lookup (Part B)
and no migration; stage 67 step 10 rewrites the registry for Postgres. Whichever lands second
merges the other. Step 6 lands before stage 67's switch (step 14), or the switch carries the
fixture and not the gym, so the switch is proved on the fixture and on the private repository's
nightly.

### Part H: kept out of the public repository from now on

- Any product but the fixture: its definition, setup, words, demo, scenarios and history.
- Any host but the fixture: a deployment's names, its update repository, its billing page.
- Domain briefs and product skills.
- The fleet's workflows, environments, its clients' ids and settings in examples, and its runbook.
- Not kept out: packs (Programs included), blocks, the platform's skills, the marketing site's
  solution pages, and words like "gym" in a pack's docs or tests.

**The guard,** `scripts/check-products.mjs` in `pnpm lint` and CI's Documents check, refuses:

1. a directory under `products/` other than `src`, `test` and `fixture` (and the files
   `catalogue.ts`, `released.json`, `package.json`, `tsconfig.json`, `vitest.config.ts`);
2. a directory under `hosts/` other than `fixture`;
3. `defineProduct(`, `defineHost(` or a catalogue entry whose `id` is not `fixture` or `fixture-<name>`
   (a test's variant, not allowed in `products/catalogue.ts`);
4. a product id other than those in `COS_PRODUCT`, `COS_PRESET`, `--product`, `clientPacks(`,
   `setDeployedProduct(`, a demo's dataset key or `released.json`;
5. a folder under `packages/demo-data/src/` or a `demo/` outside `products/fixture`;
6. `docs/domains/` and a `skills/product-*` folder.

Historical Markdown (ADRs, stage specs) is not checked, as the name lint does not check it. A test
of the guard holds each rule with a planted file.

### Part I: what names the platform's repository

Not decided here: whether and when `timoconnellaus/composable-os` moves into the `Composable-OS`
organisation. What a move would change, found in the code (251 files name it, most of them
generated docs pages with an "edit this page" link):

- **Release identity.** `updateRepository` in `hosts/crm/host.ts` and `hosts/composable/host.ts`
  (which this stage moves out and points at their own repositories), and the fixture host's; the
  release's `repository` in each manifest (`build-release.ts` reads `GITHUB_REPOSITORY`, else
  `updateRepository`; `scripts/release/test/testdata/golden-manifest.json`); the build attestation,
  which the CLI checks was made by that repository's release workflow.
- **Every client repository's `platform.repository`** (written by `cos create` and `cos init`), and
  every deployment's state, which names where its updates come from. GitHub redirects a moved
  repository's web and API addresses, so old values would keep resolving, but the attestation
  names the repository it was made in.
- **npm.** `REPOSITORY` in `scripts/release/npm-packages.ts` and `repository` in
  `packages/create-composable-os/package.json`; npm's trusted publisher for each package names the
  repository and workflow, and would be changed on npm by hand.
- **Links.** `apps/marketing/src/links.ts` (`REPO_URL`), `apps/docs/astro.config.mjs` and
  `docs.config.mjs` (the docs site's links, written into every generated page), `README.md`,
  `NOTICE`, `packages/create-composable-os/README.md`, `docs/deploying.md` and links in some stage
  specs and ADRs.
- **Tests and scripts.** `scripts/fleet-staging-check.mjs` (`productDefinition`'s default
  repository), which moves to `Composable-OS/products` with the fleet.
- **This stage's nightly** checks out `Composable-OS/crm`, and the private repository's checks out
  the platform by name; each names the other once.

### Part J: the stage 10 control plane deleted (decision 9)

Nothing in it is deployed, and nothing else imports it. It is deleted in step 8, which needs no
other step and touches no file another step does (except the two noted below), so it runs first
and alone. **COS-69 is superseded by step 8.** What it removes, from the code on 2026-12-08:

- **The control plane:** `hosts/crm/apps/control`, 50 files, 22,819 lines of TypeScript, SQL and
  scripts (23,023 with its configs): two Workers (`crm-control`, `crm-dispatch`), its own D1
  migration, 5 unit test files and 1 Playwright spec. `pnpm-workspace.yaml`'s `hosts/*/apps/*` and
  the lockfile's entries with it.
- **CI:** the `e2e-control` job in `.github/workflows/ci.yml` and its place in the e2e gathering
  job's `needs` and result line, and the lanes comment that names it.
- **The namespace path in `packages/release`:**
  - `src/deploy.ts`: `dispatchNamespace` and `tags` in the deployment state, `hostnameMode:
    "dispatch"`, the script client that addresses a namespace (`forNamespace`), and the 10 places
    `namespaced` changes an upload (no versions API, no containers, no crons, no Workflows, no
    workers.dev or domains, script tags);
  - `src/cloudflare.ts`: the client's `namespace` option and `forNamespace`, the namespace scripts
    path and its refusal of what a namespace cannot do, `getDispatchNamespace`,
    `createDispatchNamespace` and `deleteScriptsByTag` (none called outside the control plane);
  - `src/testing/fake-cloudflare.ts`: the fake namespace (35 lines name it);
  - `test/namespace.test.ts` (129 lines), and the `"dispatch"` case of `test/basics.test.ts`.
- **The deployment-to-control-plane channel (ADR 0250),** which exists only to reach the control
  plane: `packages/release/src/channel.ts` (142 lines), `packages/core/src/ai/hosted-admin.ts` (161
  lines) and its tests (`packages/core/test/ai-hosted.test.ts`, 340 lines,
  `apps/runner/test/ai-hosted.test.ts`), the app's branch that picks it (`apps/app/src/server/ai.ts`,
  `isHosted`), and the `COS_CONTROL_URL` and `COS_CONTROL_KEY` vars (`apps/app/wrangler.jsonc`,
  `packages/db/src/client-env-names.ts`).
- **Docs:** `docs/saas-go-live.md` (202 lines); `docs/architecture.md`'s control plane diagram and
  bullets (the hosted section's control plane, the layout line `apps/control/`, the "what is not
  decided" bullet about it); the "Hosted platform AI" row of `docs/parallel-work.md`'s reserved
  areas; the control plane's rows in `docs/cloudflare-costs.md` (3); `CONTEXT.md`'s `crm-control`
  entry and the generated glossary page; `docs/handoff.md`'s line; the comment in
  `scripts/release/manifest-lib.ts`.
- **Dated notes,** no rewrite: ADRs 0210 and 1101, and `docs/stages/10-saas.md`. The stage 10 spec
  and ADRs 0210 to 0215 stay as records.

**Stays,** because it is shared and used without the control plane: the deploy engine itself
(`installRelease`, `runUpdate`, `runRollback`, `healthSmoke`, the kill switch, `d1ApiMigrations`
until stage 67 replaces it), `CloudflareClient`, `gateway.ts` (a self-hosted deployment's AI
Gateway), `listReleases` and `fetchVerifiedRelease`, the fixture release and `FakeCloudflare`
without the namespace, `@composable-os/core/cron`, and core's entitlements and support grants (Out
of scope).

**Could not be settled from the code:** `COS_TENANT_ID` (`apps/app/wrangler.jsonc`,
`apps/runner/wrangler.jsonc`, `client-env-names.ts`) tags a hosted tenant's Platform AI calls (ADR
0213). It was set by the control plane; whether the fleet reads it for its own clients was not
established. Step 8 deletes it only if nothing on the fleet's path reads it, and says which in its
Status line.

**Where it meets other work.** `packages/db/src/client-env-names.ts` is in `packages/db`, and
`packages/release/src/deploy.ts` is rewritten by stage 67 step 12 (the deploy engine on Postgres):
step 8 lands before stage 67 step 12, or after it on top of it, coordinated with that branch. The
stage 67 spec's line naming COS-69 is that stage's to correct.

## Out of scope

- Moving packs (the owner's decision 2) or the gatekeepers.
- Publishing the host's packages to npm (decision 8).
- The trades product itself (stage 89 and stage 91 step 3), written in the private repository.
- A bespoke client on the shared host (stage 81 step 7).
- Core's entitlements (ADR 0211) and support grants (ADR 0212). The control plane wrote their rows,
  but they are core's and used without it (stage 87's monthly limit reads the entitlements; the
  support operations are core's), and their tables are in the schema stage 67 is rewriting.
- The stage 10 spec and ADRs 0210 to 0215: they stay as records, with dated notes.

## Acceptance criteria

1. No file in the platform imports a product by path or by name; the host's runtime reads
   `@composable-os/products/catalogue`, and `COS_PRODUCTS` replaces it in every build and test
   config, as `COS_HOST` does the host.
2. A CLI built with the fixture's catalogue adds a client of product `gym`, checks its additions
   and copies the gym's menu, from a release whose `products.json` carries the gym.
3. The release's client kit carries `catalog.json`, and `checkProduct` over it gives the same
   issues as over `carriedCatalog()` for the fixture and for a broken copy of it.
4. The fixture product passes `checkProduct`, `checkHistory`, its product test and its scenario,
   and covers each item in Part D; the 28 test files pass on the fixture and `fixture-b`.
5. `@composable-os/products` and `@composable-os/demo-data` are in the npm packages job, and the fresh
   client repository check also makes a fresh product repository and runs `cos product check` and
   `cos product test` in it.
6. `cos release build` in the CRM repository makes a bundle whose manifest names the platform
   version and commit, built twice with equal hashes; `cos install` installs it into the fake
   account as the CRM host did, and the install test passes against it.
7. The private repository's release is installed on the staging fleet by the owner, and its
   clients keep their product, packs, parts and setup ledger (`cos client product set --dry-run`
   shows no difference).
8. After step 6, `products/`, `hosts/`, `packages/demo-data`, `docs/domains/`, `skills/` and
   `.github/workflows/` hold nothing of section H, and `pnpm lint` fails on each planted case of
   the guard.
9. The platform's nightly runs the CRM repository's check and scenarios against `main`; the
   private repository's nightly runs its own against the platform's `main`.
10. The first gym client's repository deploys with `cos deploy --env staging` as before (a dry run
    in its own repository, run by the owner).
11. `docs/architecture.md`, `CONTEXT.md`, the docs site, `SITE.md` and the skills say what is true;
    ADRs 0400, 0422, 1002 and 1160 carry dated notes.
12. After step 8, `hosts/crm/apps/control`, `docs/saas-go-live.md`, `packages/release/test/namespace.test.ts`
    and the `e2e-control` CI job are gone; no file outside the historical records names
    `@composable-os/control`, `crm-control` or `crm-dispatch`; `pnpm install`, `pnpm lint`,
    `pnpm typecheck` and every unit shard pass.
13. `DeploymentState` has no `dispatchNamespace` or `tags`, `hostnameMode` has no `"dispatch"`,
    `CloudflareClient` has no namespace, and the fake has none; every other `packages/release` test,
    the CLI's install, upgrade, rollback and fleet tests and the app's updater tests pass unchanged.
14. `channel.ts`, `hosted-admin.ts` and `COS_CONTROL_URL` and `COS_CONTROL_KEY` are gone, Settings →
    AI on a single-client host and on the fleet behaves as before (their tests pass), and step 8's
    Status line says what it found for `COS_TENANT_ID`.
15. ADRs 0210 and 1101 and `docs/stages/10-saas.md` carry dated notes that the control plane and
    the namespace path were deleted by stage 92 step 8; COS-69 is closed as superseded.
16. A fleet release of `Composable-OS/products` is installed and upgraded with `--checksums-only`
    from its own workflow; the same flag is refused for a release of another repository, and a
    changed file is refused by its checksum.

## Dependencies

- **Stage 91 steps 1, 2, 4, 6 and 7** (built): setup, parts, the demo per product, the harness.
- **Stage 67**: none to start; see Part G for the order around its switch.
- **The owner:** the two repositories (made), their environments and secrets in the private one
  (the fleet's), and the staging upgrade in step 5.

## Migrations and numbers

Block **DA** in [`parallel-work.md`](../parallel-work.md): migrations 1890 to 1909 (none expected),
ADRs 1180 to 1189. ADR 1180 is written (this stage's decisions). A step that needs a number takes
the next.

## Suggested build order

| # | Step | Needs | Where |
| --- | --- | --- | --- |
| 1 | The catalogue is a build input; the CLI and the kit read products from the release | the owner's agreement | `products/src`, `products/catalogue.ts`, `packages/product/src/node.ts`, `packages/core/src/product.ts`, `operations/demo.ts`, `packages/demo-data`, `packages/db/src/registry.ts` (lookup only), `apps/runner`, `apps/app/vite.config.ts`, `packages/create-composable-os/src`, `scripts/release/client-kit.ts` |
| 2 | The fixture product and the fixture host; tests moved to them | 1 | `products/fixture`, `hosts/fixture`, `hosts/active.ts`, the 28 test files, `products/test`, e2e |
| 3 | Product repositories' commands and packages: `cos product check`, `cos product test`, `cos release build`, the manifest's `platform`, `products` and `demo-data` on npm; a beta released | 1, 2 | `packages/create-composable-os`, `scripts/release`, `release.yml` |
| 4 | The CRM repository filled: product, demo, scenarios, host, history, workflows; its first release | 3 | `Composable-OS/crm` |
| 5 | The private repository filled: gym, its demo and scenarios, domain briefs, product skills, `hosts/composable`, the fleet's workflows and scripts; its first release on the staging fleet | 3, the owner's environments and secrets in the private repository | `Composable-OS/products` |
| 6 | Removed from the platform; the fixture alone; the guard; the nightly runs the CRM repository | 4, 5, the private repository's release on the staging fleet | `products/`, `hosts/`, `packages/demo-data`, `docs/domains`, `skills/`, `.github/workflows`, `scripts/check-products.mjs`, `nightly.yml` |
| 7 | Docs, the docs site, the site, skills and ADR notes | 6 | `docs/`, `CONTEXT.md`, `apps/docs`, `apps/marketing`, `skills/` |
| 8 | The stage 10 control plane deleted, with the namespace path and the control channel (Part J; supersedes COS-69) | — | `hosts/crm/apps/control`, `.github/workflows/ci.yml`, `packages/release`, `packages/core/src/ai/hosted-admin.ts`, `apps/app/src/server/ai.ts`, `apps/app/wrangler.jsonc`, `packages/db/src/client-env-names.ts`, `docs/` |

**In parallel:** 8 first and alone (it needs nothing, and is done before others change
`packages/release`), and before stage 67 step 12; then 1, then 2 and 3 side by side; 4 and 5 side by side; 6; 7. The `--checksums-only`
flag (Part C, decision 10) is step 3's.

## Decided by this spec, open to override

Agreed with the spec (owner, 2026-12-08). Item 2 of the first draft, the build from the
platform's tagged source, is now the owner's decision 8.

1. **The catalogue is one aliased module** (`COS_PRODUCTS`), the way `COS_HOST` already works,
   rather than a registry products add themselves to at run time: the host is built for its
   products, which is decision 3.
2. **The CLI reads products from the release** (`products.json` widened, `catalog.json` added), so
   the published CLI holds no product.
3. **The platform keeps a fixture host and a fixture product,** with test variants `fixture-<name>`.
4. **The CRM repository's scenarios run nightly and before a release, not on pull requests** (Part
   E).
5. **A product repository releases with its own version,** and its manifest names its platform.
6. **The demo moves into the product's folder** (`products/<id>/demo/`), so a product is one folder.
7. **Each repository keeps its own `released.json`.** The gym's and the CRM's history leave with
   them.
8. **The fleet's workflows and runbook move to the private repository** with the fleet's host; the
   fake-Cloudflare tests of `cos fleet` and `cos client` stay in the platform.
9. **The marketing site's gym page stays,** and the docs site's generated solution pages go.
10. **The files are copied into the new repositories, not extracted with their history:** the history
    stays readable in the platform (decision 6), and a filtered history in the private repository
    would add nothing the platform does not show.

## Risks

- **A platform change breaks the gym and the fixture does not notice,** until the private
  repository's nightly. The fixture covers each mechanism the gym uses (Part D); a gap found is added
  to the fixture.
- **Three repositories drift apart.** Each pins a platform version; the nightlies run each against
  `main`, so a break is seen within a day, not at the next upgrade.
- **The fleet's release carries no signature** (decision 10). Anyone who can push to and release
  from `Composable-OS/products` can change what the fleet runs; its reviewed environments and who
  holds write access are the whole defence.
- **Stage 67 and this stage both change the registry and the CI layout.** Part G says how they meet.

## Status

Spec agreed (owner, 2026-12-08). Each build step changes its own line here (CONTRIBUTING.md,
Working in parallel).

- **Step 1** — built — PR #816 — The catalogue is a build input; the CLI and the kit read products from the release:
  `products/catalogue.ts` and `COS_PRODUCTS` (`productsAlias`, `loadCatalogue`, `defaultProductProblem`
  in packages/product), read by the host through `@composable-os/products/built`; the gym's demo in
  `products/gym/demo/`; `products.json` whole and `catalog.json` in the kit (`products/src/kit.ts`);
  `cos client` and `cos product copy` read the release's products. No migration or ADR. Left for
  step 3: the CLI's host list (Part B's third bullet), and the published CLI holds only the fixture
  once step 6 empties the catalogue.

- **Step 2** — built — PR #821 — The fixture product and the fixture host; tests moved to them:
  `products/fixture` (six packs, Offers retired, a menu with a coach's own, Settings by place,
  record tabs, setup with every entry kind and an upgrade entry, a demo and a scenario) and
  `hosts/fixture` (`fixture-*`, defaultProduct `fixture`); `hosts/active.ts` points at it and
  `BUILD_HOST` (the build, `bundle.mjs`, `deploy.mjs`, which refuses it but on a dry run) is it.
  `fixture-b` is in `products/test/catalogue.ts` (`TEST_CATALOGUE` in
  `@composable-os/config/vitest`); the two-client presets are `fixture` and `fixture-b`. Group 4's
  test files moved; the gym's and the CRM's own assertions stay in `products/test` until step 6.
  Local dev's runner installs the fixture's Deals, Leads and Lifecycle at boot, the rest as org
  extensions (`scripts/dev-setup.mjs`). Left for step 3: `DEFAULT_HOST` (the CLI's install
  default) is still `crm`, and `cos install --host` lists the fixture. No migration or ADR.

- **Step 3** — built — PR #825 — Product repositories' commands and packages: `cos product check` (the pinned release's `catalog.json`, `products/released.json`, demos' setup keys, scenarios), `cos product test` (the platform's source at the commit the pinned release's verified manifest names, cached by commit; the runner's products suite on the repository's products, `COS_PRODUCT_REPOSITORY`), `cos release build` (`build-release.ts` for the repository's host and catalogue, twice, sums compared; `--commit`, `--platform-version`), all with `--platform-source` (`packages/create-composable-os/src/product-repo.ts`, `platform.json`); every manifest names `platform: { version, commit }` and its `host` definition; `--checksums-only` (SHA256SUMS only, token downloads, refused unless `GITHUB_REPOSITORY` is the release's); `@composable-os/products` (without `./built`, `./catalogue`; `./testing/suite` exported) and `@composable-os/demo-data` on npm; `check-npm-packages.ts` makes a fresh product repository and runs both commands. No migration or ADR. The beta is not released by this PR (a tag is the coordinator's). Left open: the CLI still reads its compiled host list (`cos install`, `cos create`, `client generate`, `DEFAULT_HOST` `crm`); the manifest now carries the host for step 6 to read; `apps/client-db-proof/scripts/deploy.mjs` still reads `.product`; the site's developer commands (SITE.md row 9) are step 7's.

- **Step 4** — not built — needs: step 3 — The CRM repository filled, and its first release

- **Step 5** — not built — needs: step 3, the owner's environments and secrets in the private repository — The private repository filled, and its first release on the staging fleet

- **Step 6** — not built — needs: step 4, step 5, the private repository's release on the staging fleet — Removed from the platform; the fixture alone; the guard; the nightly runs the CRM repository

- **Step 7** — not built — needs: step 6 — Docs, the docs site, the site, skills and ADR notes

- **Step 8** — built — PR #812 — The stage 10 control plane deleted, with the namespace path and the control channel (supersedes COS-69): `hosts/crm/apps/control`, its CI job and `docs/saas-go-live.md` gone; `DeploymentState` without `dispatchNamespace`, `tags` or `hostnameMode: "dispatch"`, `CloudflareClient` and the fake without a namespace; `channel.ts`, `hosted-admin.ts`, `COS_CONTROL_URL` and `COS_CONTROL_KEY` gone, Settings → AI always the Cloudflare API; no migration, no ADR (ADR 0250 amended). The two `ai-hosted` test files keep their Platform AI tests; only the channel's are deleted.
  `COS_TENANT_ID` kept: the code a fleet runs reads it (`platformConfig` in `packages/core/src/ai/platform.ts`, Platform AI's tenant tag, and `aiEnvView`), and Platform AI's other vars are the fleet's shared ones (`client-env-names.ts`); but nothing sets it on the fleet's path (the deploy engine, `cos fleet`, `cos client`), and a fleet's client environment leaves it out as the host's, so Platform AI cannot be on for a fleet's client as built. Deleting it would be deleting Platform AI's tag (ADR 0213), not the control plane's.

## Questions for the owner

None open. The owner answered all of them on 2026-12-08:

1. One repository for each group of products deployed together: decision 7 (and ADR 1180's
   amendment, ADR 1101's).
2. The build from the platform's tagged source, checked against the release's manifest: decision
   8, moved there from "Decided by this spec".
3. The parked control plane: deleted in this stage, decision 9, Part J and step 8 (not left parked
   as the spec had recommended).
4. The fleet's release verified by checksums only, no new GitHub plan: decision 10, Part C, the
   Risks.
5. The CRM repository's licence, FSL-1.1-ALv2 with the CLA: decision 11.
