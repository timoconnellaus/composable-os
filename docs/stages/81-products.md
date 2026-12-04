# Stage 81: Products, built once, added to, or bespoke

Read first: [`AGENTS.md`](../../AGENTS.md), ADRs
[1002](../adr/1002-products-built-once-added-to-or-bespoke.md) (the decisions this stage builds,
proposed), [0400](../adr/0400-a-general-host-and-products.md) (products),
[1000](../adr/1000-places-and-presets-how-a-business-sees-the-admin.md) (places and presets),
[0618](../adr/0618-the-operators-commands-for-a-host-of-many-clients.md) (the operator's commands),
[0422](../adr/0422-client-repos-and-one-command-as-built.md) (client repositories) and
[0980](../adr/0980-general-and-domain-packs.md) (general packs); stages
[66](66-one-host-many-clients.md) and [79](79-places-and-presets.md); code: `packages/product`,
`products/`, `packages/presets`, `packages/core/src/preset.ts`, `packages/core/src/places.ts`,
`packages/db/src/registry.ts`, `packages/db/src/client-environment-build.ts`,
`apps/runner/src/extensions/shipped-list.ts` and `shipped-stamp.ts`,
`apps/app/src/server/operations.ts` (`installShipped`), `packages/create-composable-os/src/fleet/`
(`clients.ts`, `settings.ts`, `update.ts`, `run.ts`), `packages/create-composable-os/src/client-repo.ts`
(`deploy`) and `scripts/fleet-operate.mjs`.

Status: **spec agreed (owner, 2026-12-01)**: the owner answered "Agreed: start building" on the
merged proposal, as the coordinator relayed it. Its five questions were settled the same day
(below, each with who settled it).

## Goal

A kind of business is built once and every client of that kind runs it: "the gym product" is one
definition in code, and a change to it reaches every gym at the next release. One gym can have
something added (an extra pack, its own extension) and stay the gym. A client that needs something
taken away or renamed is bespoke, with a product of its own in its own repository. The first
client is the gym product, and what is built for it becomes the gym product.

## What exists today (from the code, `main` at 2026-12-01)

- **A "product" today is a deployment's names.** `ProductDefinition` (`packages/product/src/index.ts`)
  holds `id`, `label`, `names` (the app and runner Workers, the gatekeeper prefix, the database and
  the resource prefix), `packs`, `updateRepository`, `billingUrl`, `strings.name` and, since stage
  79 step 4, `preset`. Two are defined: `products/crm/product.ts` (packs `deals`, `leads`,
  `lifecycle`; preset `crm`) and `products/composable/product.ts` (the hosted build a host of many
  clients is installed as: every pack, `HOSTED_PACKS_LEFT_OUT` empty). `products/active.ts` picks
  the one a build is for (`COS_PRODUCT`, `packages/product/src/node.ts`). ADR 0400's own words
  ("a product is a named composition: which packs are on, the org's own extensions, its names and
  its client apps") are closer to this stage than the code is.
- **Its id is written into what is published and installed.** A release's manifest carries
  `product` and `productLabel` (`packages/release/src/manifest.ts`), its files are named
  `composable-os-<product>-<version>` (`releaseFilePrefix`), a deployment's state records the
  product and `assertSameProduct` refuses another's release (`packages/release/src/deploy.ts`).
- **A release carries every pack in the repository** (`releasePacks`, ADR 0420 as amended). A
  product's `packs` decide only what its own single-client deployments install by default
  (`COS_PACKS="*"`, `productPacks`).
- **A client of the shared host is three hand-set settings.** In the registry
  (`CLIENT_SETTINGS`, `OPERATOR_SETTINGS`, `packages/db/src/registry.ts`):
  - `COS_PACKS`, required at `cos client add`, an explicit list, "only wider" (a pack taken out
    stays installed and is no longer updated), checked against the release's packs and what each
    requires (`packsProblems`, `cos client setting set`);
  - `COS_PRESET`, the menu (`gym`, `crm`), inherited from the deployment when unset;
  - `COS_PRODUCT_LABEL`, the name the client's people read, `--label` at add.

  The client's environment carries each (`buildClientEnvironment`); the client scope carries the
  label and the preset (`packages/core/src/client-scope.ts`), and core reads the preset per request
  (`currentPreset`, `packages/core/src/preset.ts`).
- **Packs are installed lazily, per client.** No command installs a pack. At a client's first
  staff or API request in an isolate, cos-app asks cos-runner to install the shipped list
  (`installShipped`), waits at most 2 seconds and goes on; a first install takes seconds per pack.
  A finished install is recorded in the client's own database (`shipped_install`, keyed by a hash
  of the list and the client), so the next isolate checks it in one read. A changed `COS_PACKS`
  changes the hash and installs the new pack at the client's next request. `cos client add` only
  migrates the database; `cos fleet upgrade` pauses every client, migrates each one in turn
  (a bookmark first), uploads the Workers once and resumes.
- **The menu is a preset in code.** `packages/presets` holds `gym` (12 packs covered, an owner's 14
  places, a coach's 6, Settings by place, record tabs) and `crm`, each checked by `checkPreset`
  against every carried pack in CI. `places.mine` builds a person's menu from the client's preset,
  its installed packs and the person's role, and places whatever the preset does not mention where
  it suggests.
- **A client repository** (`cos create`, ADR 0422) has `product.ts`, `defineClientProduct`: its
  id, label, platform release and version, `packs`, web and mobile apps, names and environments.
  `cos deploy` deploys it to its own Cloudflare account only (`client-repo.ts`, `deploy`): its own
  extensions are checked, bundled, pinned by hash in R2 and named by `COS_ORG_EXTENSIONS`. Its
  `product.ts` cannot say what its menu is. **A hosted client's repository deploying to the shared
  host is not built**: stage 66 step 8 left it out, and on a host of many clients
  `COS_ORG_EXTENSIONS` is refused to the operator ("written by its repository's deploy").
- **The registry row has a tier** (`standard` or `bespoke`, `--tier` at add) and a repository
  (`--repository`), recorded and read by nothing that decides anything yet.
- **The first client** is the gym that stage 66 decision 3 made the standard: on the shared host
  as client `ghetto` (docs/deploying.md), with its packs, its label and (from stage 79) the `gym`
  preset set by hand.

## Decided by the owner (2026-12-01)

The plan "Products: built once, added to, or bespoke", agreed in the interview, and his answers:

1. **Call it a product.** "The gym product" becomes literally true. What `product` means today for
   the shared host is renamed (to the host, or something like it).
2. **Additions only add.** Anything else is bespoke.
3. **The first client is the gym product with additions.** It is the first gym, and what is built
   for it becomes the gym product.
4. **Write the spec.**

Decided the same day: **stage 79 step 13 (a client's own words) is withdrawn; wording belongs to
the product.** Recorded in stage 79 by another session.

### The spec's questions, settled (2026-12-01)

As the coordinator relayed them: question 3 answered by the owner; questions 1, 2, 4 and 5 settled
by the coordinator as the spec recommended, the owner told of each.

| # | Question | Settled | By |
| --- | --- | --- | --- |
| Q1 | The client's name | It stays a setting, `COS_CLIENT_NAME` (`--name`), the product's label its default | the coordinator, the owner told |
| Q2 | Can an addition be taken away? | No: additions only widen, as `COS_PACKS` does; taking one away is a later, explicit uninstall | the coordinator, the owner told |
| Q3 | Who delivers a bespoke client to the shared host? | The fleet workflow the owner already approves, taking the client repository's release as an input; no credential for the shared host in a client's repository | the owner |
| Q4 | A pack a product drops | It is retired: kept installed and updated for every client that has it, until an operator uninstalls it | the coordinator, the owner told |
| Q5 | The rename's word | Host (`HostDefinition`, `hosts/`, `--host`), the ids written into published releases and deployment state kept as they are | the coordinator, the owner told |

Not changing (the plan): packs stay general and never know which product they are in; the host
still decides each person's menu from their role and what they may open.

## The design in one page

```
 product (code)                     client (registry row)              host (deployed)
 products/gym/product.ts            ghetto                              hosts/composable
   packs: 12                          COS_PRODUCT    = gym                 names, update repo,
   menu: places, tabs, roles,         COS_ADDITIONS  = (packs, if any)     billing page
         record tabs, Settings        COS_ORG_EXTENSIONS = (own, if any)   carries every pack
   words                              COS_CLIENT_NAME = its name           and every product
            │                                    │
            └───────────── the host derives ─────┘
                 packs   = product.packs ∪ additions ∪ retired-but-installed
                 menu    = product.menu, additions placed where they suggest
```

- **A product** is one definition in code: its packs, its menu (the stage 79 preset: places,
  tabs, each role's menu, record tabs, Settings by place, what it leaves to search) and its words.
  `gym` and `crm` are products, in `products/<id>/product.ts` (moved from `packages/presets`, which
  becomes the products package). `checkPreset` becomes `checkProduct`: a product's packs are the
  packs its menu covers, each with what it requires.
- **A host** is what is deployed: today's `ProductDefinition`, renamed `HostDefinition`, in
  `hosts/<id>/host.ts`: `crm` and `composable`. It carries no packs (every release carries every
  pack). A single-client host names its default product (`crm`'s is `crm`).
- **A client** names its product once and its additions apart. The host derives its packs and its
  menu; nothing else of the product is copied onto the client.
- **Additions only add**, by construction: an addition is a pack id or the client's own extension,
  and there is no setting that removes, renames or reorders. What an addition offers is placed by
  `places.mine` where it suggests, as an uncovered pack is today; a record tab key the product
  does not order follows the product's tabs (stage 79 step 9).
- **A change to a product** is one change in code. The next release derives every client's packs
  from it, and each client's host installs a new pack at its next request, exactly as a new
  release's pack is installed today. A pack the product drops is retired: kept installed and
  updated for every client that has it.
- **A bespoke client** has its own repository whose `product.ts` defines its product, menu
  included (started from a copy of the gym's), checked at `cos deploy` and delivered to the host
  pinned by hash, as its own extensions are. On its own account that works with today's
  `cos deploy`; on the shared host it needs the hosted repository deploy (step 7).
- **The first client moves in one fleet run** (`cos client product set ghetto gym`, dry run
  first), which writes its product and additions from its current packs and refuses if anything it
  sees would change.

## Out of scope

- **Self sign-up** (a gym signing itself up with no operator). This stage keeps adding a client to
  "a product id, hostnames and a first admin", so a sign-up flow later calls the same function and
  needs nothing set by hand. The rest (who may create a client, hostnames on the fly, billing) is
  its own stage.
- **Taking an addition away.** As `COS_PACKS` today: additions only widen (Q2).
- **A client's own words, or any per-client structure** (stage 79 step 13, withdrawn).
- **What is inside each place** (stage 80).
- **A second product** (tradies, a clinic): the format allows it; none is written here.

## Acceptance criteria

1. **Step 1, the host.** `ProductDefinition`, `defineProduct`, `products/<id>/product.ts`,
   `@composable-os/products`, `products/active`, `COS_PRODUCT` (the build's choice) and `--product`
   are renamed `HostDefinition`, `defineHost`, `hosts/<id>/host.ts`, `@composable-os/hosts`,
   `hosts/active`, `COS_HOST` and `--host` (`--product` still accepted for one release, with a
   warning). The ids written into published releases and deployment state (`product` in the
   manifest and the state, `composable-os-<id>-<version>`) keep their values and their field names,
   so every published release still verifies and every deployment still updates; a test installs
   and upgrades from a release built before the rename. `pnpm lint` refuses the old names outside
   the wire fields (`scripts/check-stray-names.mjs`). No behaviour changes: the full suite passes.
2. **Step 2, products in code.** `packages/presets` becomes the products package: `defineProduct`
   (id, label, packs, menu, words), `products/gym/product.ts` and `products/crm/product.ts` hold
   what the `gym` and `crm` presets hold plus their packs. `checkProduct` fails on a pack the menu
   covers and the product does not list (and the reverse), a pack whose requirements are missing,
   and everything `checkPreset` fails on today. `currentPreset` becomes `currentProduct`; every
   test of stage 79 passes unchanged in what it proves.
3. **Step 3, a client is a product plus additions.** The registry's client settings gain
   `COS_PRODUCT` (a product of the release, required at `cos client add --product <id>`),
   `COS_ADDITIONS` (packs the release carries, not in the product, with what they require; only
   wider) and `COS_CLIENT_NAME` (was `COS_PRODUCT_LABEL`, `--name`; `--label` still accepted for one
   release). `COS_PACKS` and `COS_PRESET` are no longer settings: the client's environment derives
   `COS_PACKS` from its product and additions, and its scope carries its product. A two-client
   test: gym-a (gym) and gym-b (gym plus `offers`) get the same gym menu, gym-b's Discounts landing
   where Offers suggests, and gym-b alone gets Offers installed.
4. **Step 4, a release changes a product.** A product that gains a pack installs it for every
   client of the product at its next request; one that drops a pack keeps it installed and updated
   for every client that has it (`retired`) and the check refuses a drop that is not marked so.
   `cos fleet upgrade`'s check refuses an update whose release lacks a client's product or one of
   its additions, before anything changes. A test with many clients (as many as the two-client
   suite allows, and a count of statements per client) shows the install is one per client, at
   its own request, and reads the same number of statements as today.
5. **Step 5, the first client moves.** `cos client product set <id> <product> --dry-run` prints the
   client's packs, menu and name before and after, and refuses when any differs except by an
   addition it lists; without `--dry-run` it writes `COS_PRODUCT` and `COS_ADDITIONS` and removes
   `COS_PACKS` and `COS_PRESET` in one registry write. `scripts/fleet-operate.mjs` maps it, confirm
   required. On the staging fleet, run by the owner, the first client's menu and packs are the same
   before and after (shown by `places.mine` and its installed list, compared by the command).
6. **Step 6, single-client hosts and a bespoke product in its own account.** A single-client host
   takes its default product (`crm` for the CRM); its `COS_PRODUCT` var overrides it. A client
   repository's `product.ts` may define its product's menu (`defineClientProduct({ …, menu })`,
   started with `cos product copy gym`); `cos deploy` checks it against the release's packs and the
   repository's own extensions, pins it by hash beside them and names it, and the host reads it.
   Without a menu, the repository's product is its packs with a menu from their suggestions, as
   today.
7. **Step 7, a bespoke client on the shared host.** The fleet workflow (`scripts/fleet-operate.mjs`,
   a new command, confirm required) takes a client repository's published release as an input,
   checks it against the repository the client's registry row names, and delivers its own
   extensions and its product to that client on the shared host through the operator's Worker
   (Q3). No credential for the shared host is in a client's repository. The host refuses a product
   or extensions from any other repository.
8. **Step 8, docs and the ADR notes.** ADRs 0400, 0618 and 1000 carry dated notes; ADR 1002 says
   what was built; `docs/architecture.md`, `CONTEXT.md` (Product, Host, Addition, Bespoke),
   `docs/deploying.md`, the presets guide (renamed products), the skills that name products and the
   generated docs are true; `SITE.md` is checked.

## Dependencies

- Stage 79 steps 3 to 12 (built): the presets, `COS_PRESET`, `places.mine`. Step 13 is withdrawn.
- Stage 66 step 9 (the first client on the fleet) and this stage's step 5 should be one run: if
  the first client goes live before step 5, step 5 moves it on live too.
- Stage 78 (general packs): its step 9 (per-client wording) contradicts the owner's decision of
  2026-12-01 that wording belongs to the product, and its step 10 (neutral strings, the gym
  preset's words) becomes the gym product's words. Both need the same note stage 79 step 13 is
  getting; this spec does not edit stage 78.
- Stage 75 (screen versions) and stage 77 (own admin screens) deliver a client's own code to the
  shared host too; step 7 should use the same path, whichever lands first.

## Migrations and numbers

Block CJ (`docs/parallel-work.md`): migrations 1590 to 1609, ADRs 1010 to 1019; ADR 1002 is this
stage's (block CI, next free after 1001). No client database migration is expected: products are
code and the new settings are rows of the registry's existing settings table. Step 5's move is a
registry write made by a command, not a migration, because it needs the product definitions.

## Suggested build order

Step 1 first and alone: it touches about 120 files and nothing else should be in flight on them.
Then 2, 3, 4 and 5 in order (the move needs the settings and the release behaviour). Step 6 can
follow step 3. Step 7 waits for stage 75's way of delivering a client's code.

| # | Step | Kind |
| --- | --- | --- |
| 1 | The host: the rename | every package that names a product |
| 2 | Products in code | products package, core |
| 3 | A client is a product plus additions | registry, operator commands, host |
| 4 | A release changes a product | host, `cos fleet upgrade` |
| 5 | The first client moves | operator commands, fleet workflow |
| 6 | Single-client hosts and a bespoke product in its own account | `cos deploy`, host |
| 7 | A bespoke client on the shared host | `cos deploy`, operator's Worker |
| 8 | Docs and the ADR notes | docs |

## The answers in detail

### What a product holds, and where today's product goes

| Today | After |
| --- | --- |
| `ProductDefinition` (`packages/product`): id, label, names, packs, updateRepository, billingUrl, strings.name, preset | `HostDefinition` (same package): id, label, names, updateRepository, billingUrl, strings.name, `defaultProduct` (single-client hosts). No packs, no preset |
| `products/crm/product.ts`, `products/composable/product.ts` | `hosts/crm/host.ts`, `hosts/composable/host.ts` |
| `Preset` (`packages/presets`): places, menus, settings, absorbs, covers, leaves, recordTabs | `Product` (products package): id, label, **packs** (was `covers`, with requirements), **menu** (places, menus, settings, absorbs, leaves, recordTabs), **words** |
| `packages/presets/src/gym.ts`, `crm.ts` | `products/gym/product.ts`, `products/crm/product.ts` |
| `ClientProductDefinition` (a client repository) | unchanged, plus an optional `menu`: a bespoke product |

**The rename's blast radius, counted on `main`** (excluding generated docs and the lock file):
`@composable-os/products` is imported in 54 files, 36 of them for `products/active`;
`ProductDefinition` appears on 118 lines in 19 files; `defineProduct(` in 11 files; the build's
`COS_PRODUCT` in 13 files; `--product` in about 20 files, most of them docs and tests;
`HOSTED_PRODUCT` in 6. About 120 files in all, mechanical. **Kept as they are**, because they are
written into what is already published and installed: the release manifest's `product` and
`productLabel` fields, a deployment state's `product`, `assertSameProduct`, and release file names
`composable-os-<id>-<version>`. Renaming those would make every published release fail to verify
and every installed deployment refuse its next update, for a word. The npm package
`@composable-os/product`, which every client repository imports for `defineClientProduct`, keeps
its name for the same reason.

### How a client names its product and its additions

| Setting | Today | After |
| --- | --- | --- |
| `COS_PACKS` | required, explicit list, only wider | **not a setting**: derived by `buildClientEnvironment` from the product and the additions, so cos-runner's shipped list and the install record read it unchanged |
| `COS_PRESET` | the menu, inherited when unset | **not a setting**: the product's menu |
| `COS_PRODUCT_LABEL` | the client's name | **kept, renamed `COS_CLIENT_NAME`**: it is the business's own name ("the gym's name on its mail"), not the product's. The product's label is only the default |
| — | — | `COS_PRODUCT`: required, one of the release's products |
| — | — | `COS_ADDITIONS`: packs the release carries, beyond the product's, with what they require; only wider |
| `COS_ORG_EXTENSIONS` | the client's own extensions, written by its repository's deploy | unchanged; an addition too |

The plan said the three settings go away. Two do; **the name cannot**, because a gym called
something is not the gym product's name. Commands: `cos client add <id> --product gym [--add
<pack>]… [--name <name>]`, `cos client product set <id> <product>`, `cos client addition add <id>
<pack>`, `cos client setting set <id> COS_CLIENT_NAME …`. The fleet workflow maps each, confirm
required as today.

### How "additions only add" is held

- **By the host, by construction.** The settings can only name a product and add to it: no setting
  removes a product's pack, hides a place, renames a tab or reorders anything. `places.mine`
  already places an uncovered pack's screens and lists where they suggest (inside the product's
  place of that key, or the one the product absorbs it into, else a new place after the product's),
  and a record tab key the product does not order follows its tabs. An own extension cannot take the
  id of a pack its product lists (`cos deploy` refuses it today).
- **At the command.** `COS_ADDITIONS` refuses a pack the product has (nothing to add), one the
  release does not carry, and a list missing a requirement; it only widens.
- **At build.** `checkProduct` holds every product to every carried pack (step 2). A client's
  combination is not known at build; `cos fleet upgrade`'s check (which already runs every
  client's own extensions against the new contracts) also refuses a release that lacks a client's
  product or additions (step 4).
- **What an addition can still do:** add fields to the product's records, add sections to a record
  tab, run automations on the product's records. That is adding, and it is what an own extension
  is for; none of it changes what the product shows or calls things.

### A release that changes a product, and how far it scales

Packs are already installed lazily per client: the release changes nothing about how. When the gym
product gains a pack, each gym client's derived `COS_PACKS` changes, its install record's hash no
longer matches, and its next staff or API request installs the pack in the background (seconds,
the request waits at most 2 seconds). Each client's database is its own Durable Object, so
clients install side by side with no shared lock. That holds for hundreds of clients; the cost
grows with requests, not with the fleet. Two things to know:

- **A client nobody opens installs nothing** until someone does. Nothing of the new pack can run
  for it meanwhile, so nothing is wrong, but a client is not "on" the new pack until visited.
  Step 4 adds an optional warm-up after `cos fleet upgrade` resumes: one request per client, in
  turn.
- **`cos fleet upgrade` migrates clients one at a time** (pause, bookmark, migrate each, upload,
  resume): that, not pack installs, is what grows with the fleet, and every client waits paused
  for all of it. A restore took 1.1 to 1.4 seconds on Cloudflare (stage 66 step 2); a migrate per
  client is not measured yet. Unchanged here, but worth measuring before the fleet has dozens of
  clients.

A pack the product drops is retired: the product lists it under `retired`, every client that has
it installed keeps it in its derived list (installed and updated) until an operator uninstalls it,
and `checkProduct` refuses a pack that simply disappears from a product. Without this, dropping a
pack would leave it installed and no longer updated in every gym, the same trap "only wider"
avoids for `COS_PACKS` today.

### A bespoke client's repository

Its `product.ts` (`defineClientProduct`) gains an optional `menu`, the same shape as a product's,
started by `cos product copy gym` (which writes the gym's menu into the file, to change freely).
`cos deploy` checks it with `checkProduct` against the release's packs (`packs.json`) and the
repository's own extensions, then pins it by hash in R2 beside its extensions and names it
(`COS_PRODUCT_DEFINITION`, as `COS_ORG_EXTENSIONS`). The host reads it, checks it again against
what is installed, and builds menus from it. This is the one place a menu is data at run time,
and it is still code: written in a repository, reviewed, checked twice, never edited in the app
(ADR 1002 decision 5 amends ADR 1000 decision 3).

- **On its own account:** today's `cos deploy` with the menu added (step 6).
- **On the shared host:** delivered by the fleet workflow the owner already approves, with the
  client repository's release as an input (step 7, Q3): stage 66 step 8 left this path out. The
  registry already records the repository a client's code may come from; no credential for the
  shared host is in the client's repository.

### Moving the first client with nothing it sees changing

The gym product is built from the first client (the owner's answer 3): its packs are the 12 the
`gym` preset covers, its menu is that preset. `cos client product set ghetto gym --dry-run` reads
its row and shows, before and after: its packs (derived), its menu (`places.mine` for an admin and
a coach, computed from both), its name. It refuses unless they are equal apart from additions,
which it lists: a pack the client has beyond the gym's becomes an addition; a gym pack the client
lacks makes it refuse (either the gym product is wrong, or the client would change). The real run
writes the new settings and removes the old ones in one registry write; the host serves the change
within its 10-second refresh, and the install record's hash is the same, so nothing is installed.

### Self sign-up later

Not built, not blocked. After this stage a client is "a product id, its hostnames and a first
admin": `addClient` takes exactly that. A sign-up flow later needs a way to create a client
without the operator (the registry is the operator's alone today, ADR 0618), hostnames on the fly
and billing; none of it depends on anything here beyond the product id.

### Single-client deployments (the CRM)

The CRM host (`hosts/crm`) names `crm` as its default product; its deployment derives its packs
from it, as `COS_PACKS="*"` does from `product.packs` today, and its menu from the product, as
`preset: "crm"` does today. A `COS_PRODUCT` var on the deployment overrides it. Nothing the CRM
shows changes.

## Decided by this spec, open to override

- **The renamed thing is the host** (`HostDefinition`, `hosts/`, `--host`), and the wire ids keep
  their names (above).
- **The client's name stays a setting** (`COS_CLIENT_NAME`), because it is the business's name.
- **A product's packs are its menu's covered packs.** One list, so a product cannot list a pack its
  menu does not place, or place one it does not list.
- **A dropped pack is retired, never silently removed.**
- **The products package is the presets package renamed;** products live in `products/<id>/`,
  hosts in `hosts/<id>/`.
- **A bespoke product's menu reaches the host pinned by hash**, as its extensions do.

## Risks

- **The rename is wide.** About 120 files: done alone, first, with nothing else open on them, and
  proven by installing and upgrading from a release built before it.
- **A client nobody opens stays without a new pack** until visited (the warm-up is optional).
- **Two products could drift from their clients' expectations at a release.** The upgrade's check
  refuses a release that lacks a client's product or additions; a product's own change is reviewed
  as code, like any pack.
- **Bespoke on the shared host is a new way in for a client's code.** It goes through the fleet
  workflow (Q3) and waits for stage 75's delivery path, rather than inventing a third.
- **The first client's move** is the first registry change to a real client's packs: the dry run
  must show equality, and the owner runs it, staging first.

## Status

Spec proposed (2026-12-01). Each build step changes its own line here (CONTRIBUTING.md, Working in parallel).

- **Step 1** — built — PR #601 — The host: the rename. `HostDefinition`, `defineHost`,
  `hosts/<id>/host.ts`, `@composable-os/hosts`, `hosts/active`, `COS_HOST`, `--host`; the old
  flag, variable and export still read for one release with a warning; the wire ids kept; seven
  stray-name rules. No migration, no ADR beyond 1002

- **Step 2** — built — PR #612 — Products in code: `@composable-os/products` at `products/`
  (`defineProduct`, `Product` with `packs`, `menu`, `words`), `products/gym` and `products/crm`,
  `checkProduct` (a menu naming an unlisted pack, a missing requirement), `currentProduct`. No
  migration, no ADR. Runner main module 7,640 KiB of 7,680

- **Step 3** — built — PR #613 — A client is a product plus additions: `COS_PRODUCT` (required at
  `cos client add --product`), `COS_ADDITIONS` (only wider), `COS_CLIENT_NAME` (`--name`; migration
  1590 renames `COS_PRODUCT_LABEL` rows), `COS_PACKS` derived (`clientPacks`), the scope's
  `product`; export/import and the fleet workflow carry them. No ADR. Runner main module 7,641 KiB
  of 7,680

- **Step 4** — built — PR #615 — A release changes a product: `retired` packs (`COS_RETIRED_PACKS`,
  derived; updated where installed, installed nowhere else), `products/released.json` and
  `checkHistory`, the client kit's `products.json` and `cos fleet upgrade`'s product check, a
  two-client test counting each client's statements. No migration, no ADR. Runner main module
  7,642 KiB of 7,680

- **Step 5** — built — PR #627 — The first client moves: `cos client product set <id> <product>`
  (before and after compared, refused on any difference; `setClientProduct` in one registry batch)
  and the fleet workflow's `client-product-set`; the staging run, moving the first client, is the
  owner's. No migration, no ADR. Runner main module 7,390 KiB of 7,680

- **Step 6** — built — PR #723 — Single-client hosts and a bespoke product in its own account:
  `defaultProduct` on a host (`preset` still read) and `COS_PACKS="*"` as the deployment's
  product's packs; `menu` in a client repository's `product.ts`, `cos product copy <product>`,
  `checkBespokeProduct` at `cos deploy`, pinned by hash in BLOBS (`product-definitions/`) and named
  by `COS_PRODUCT_DEFINITION`, read and checked by `setDeployedProduct`; a role's menu gives its places' order
  (`places.mine`), and a bespoke one may differ from its places'. No migration, no ADR

- **Step 7** — not built — needs: step 6, stage 75 step 1 — A bespoke client on the shared host

- **Step 8** — built — PR #PRNUM — Docs and the ADR notes: dated notes on ADRs 0400, 0618 and 1000,
  ADR 1002's "As built"; `CONTEXT.md` (Product rewritten, Addition and Bespoke added),
  `docs/architecture.md` (`hosts/` in the layout), the presets guide renamed
  `docs/guides/products.md`, the skills and the generated docs. `SITE.md` checked: no claim
  changes. No migration, no ADR

## Questions for the owner

None open. The five questions this spec asked were settled on 2026-12-01: see "The spec's
questions, settled" under the owner's decisions (Q1 to Q5, each with who settled it).
