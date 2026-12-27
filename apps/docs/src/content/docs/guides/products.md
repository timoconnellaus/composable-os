---
title: "Products"
description: "What a product is (its packs, menu and words), how one is written and changed, how a client names one and adds to it, and a bespoke product in a client repository."
sidebar:
  order: 7
editUrl: false
---

A **product** is what one kind of business runs, built once in code
([ADR 1002](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/1002-products-built-once-added-to-or-bespoke.md), stage 81): "the gym product"
is one definition, `products/gym/product.ts`, and every gym client runs it. It holds:
- its **packs**, the packs the business runs;
- its **menu**, the admin as that kind of business sees it (stage 79's preset,
  [ADR 1000](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/1000-places-and-presets-how-a-business-sees-the-admin.md));
- its **words**: a `glossary` of its own words for the platform's terms (below).

A change to a product reaches every client of it at the next release. A client may have
**additions** (a pack the product does not list, a part, its own extensions), which only add. A
client that needs something taken away, renamed or reordered is **bespoke**: it has a product of
its own, in its own repository. Nothing of a product is copied onto a client.

The menu says:
- which **places** the menu has, in order;
- which tabs each place holds;
- which role sees which places;
- where each pack's set-up sits in Settings → Your business;
- the order and labels of a record page's tabs.

Packs offer screens and lists and **suggest** a place for each. The product's menu arranges them
in the business's words. Two products ship: `gym` (an owner's 14 places, a coach's 6) and `crm`.

## What the host does with it

`places.mine` builds each person's menu from:
- the client's product (its menu);
- the packs installed;
- the person's role and what they may open.

The side menu, a place's tab strip, search, Settings → Your business and a fixed-role
account's small shell all render that one answer. Some things drop out:
- a tab whose pack is not installed, or that the person may not open, is dropped;
- a place left with no tab is dropped;
- a pack role is given no record list.

Anything offered that the menu does not mention (an addition's screen, an organisation's own
extension's list) goes where it suggests: the product's place of that key, the place it `absorbs`
the key into, or a place of that key added after the product's.

With no product the menu is one place per suggested key, core's pages included:
- Today, Inbox, People and Organisations first;
- then the packs' places;
- Payments, Reports and Settings last.

## Writing one

A product is a file `products/<id>/product.ts`, made with `defineProduct` and listed in
`PRODUCTS` (`products/src/index.ts`). It is named for a kind of business, never for a client.

```ts
export const studio = defineProduct({
  id: "studio",
  label: "Studio",
  packs: ["bookings"],
  menu: {
    places: [
      { key: "today", label: "Today", icon: "sun", holds: [{ core: "today" }, { core: "tasks" }] },
      {
        key: "classes",
        label: "Classes",
        icon: "calendar-days",
        holds: [
          { screen: "bookings/classList" },
          { screen: "bookings/desk", label: "Book someone in" },
          { list: "bookings.class", label: "Timetable" },
        ],
      },
      { key: "settings", label: "Settings", icon: "settings", holds: [{ core: "settings" }] },
    ],
    menus: { admin: ["today", "classes", "settings"], coach: ["today", "classes"] },
    absorbs: { bookings: "classes" },
    settings: { classes: { packs: ["bookings"], lists: ["bookings.classtype"] } },
    leaves: [],
    recordTabs: {
      person: [{ key: "overview", label: "Overview" }, { key: "bookings", label: "Classes" }],
    },
  },
});
```

- **A tab** holds one of these:
  - a pack screen (`{ screen: "<pack>/<key>" }`);
  - a list (`{ list: "<pack>.<object>" }`, with `view` to open one of the pack's saved views);
  - a core page (`{ core: "people" }`, from `CORE_PAGES`).

  `label` replaces its own name. A tab of several `parts` shows them one under another on its first
  part's page (the gym's Today holds today's checklists under Today).
- **`menus`** gives each role's places by role key, in the order the role sees them:
  - `admin`, `member` and `viewer`;
  - a pack role's key (`staffmember`).

  A shipped product's menus follow its places' order (`checkProduct`); a bespoke product's may
  give their own.

  A pack role with no menu gets every place holding something it may open.
- **`settings`** files each pack's typed settings (`packs`) and set-up lists (`lists`) under a place
  of Settings → Your business.
- **`platform`** names the pages of Settings → Platform the product's admins see, in order, by
  their ids in `PLATFORM_PAGES` (ADR 1430). Left out, every page is shown; an empty list shows no
  Platform section. A page left out is hidden from Settings and search and still opens by its
  address for an admin: it changes no permission.
- **`packs`** (the product's) names the packs it runs; the menu answers for each. **`leaves`**
  names what they offer that is reached only by links and search.
- **`without`** names the host's own pages this kind of business does not have, by core page id
  (ADR 1440): the gym's is `["suggestedContacts"]`. The menu puts such a page in no place and
  search does not offer it. Its operations, permissions and data are unchanged, and no
  place may hold it.
- **`recordTabs`** orders and labels the tab keys core and packs name on a record page (U26).
- **`retired`** names the packs the product once listed and has dropped (stage 81 step 4). Every
  client that has one installed keeps it, updated by each release, until an operator uninstalls
  it; no client is given it anew, and its admin is not offered it.

## Its words

Beside the glossary below, `staffRoles` says what this kind of business calls the staff roles (a gym's
admin is its Owner), and `packRoleLines` gives one short line for each role its packs bring, by the
role's key. Both are read where an admin picks a role
([ADR 2461](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2461-managers-and-where-people-work.md)).

A word that depends on the kind of business is a **term**, named once by the platform with a
neutral word ([ADR 1400](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/1400-a-products-own-words.md); `TERMS` in
`@composable-os/sdk/messages`): `business`, `customer`, `staffmember`, `class`, `session`, `pass`.
A pack's label or message refers to the term and never spells the word out:

```ts
label: "{Term:staffmember}",                  // "Staff member"; "Coach" in a gym
label: "Listed for {term:customers}",         // "Listed for customers"; "members" in a gym
```

A product's `glossary` gives its own words for the terms it says differently, each for one and
for other. A term it leaves out keeps the platform's word:

```ts
glossary: {
  business: { one: "gym", other: "gyms" },
  customer: { one: "member", other: "members" },
  staffmember: { one: "coach", other: "coaches" },
},
```

The host fills each reference when it reads a label, for the product the request runs under, and
tells the assistant the product's words. Nothing is stored per client, so a change to a glossary
reaches every business of the product at the next release. `places.mine` answers the words in
force (`glossary`) for a screen's own messages (`useGlossary()`, `formatMessage`). A product gives
words and never a new term: the check refuses a key that is not a term. The menu's labels are the
product's own words already and are written out.

A whole line a pack leaves to the product, where a term is not enough, goes in `words` by
`<pack>.<key>` (the Gym's `pipelines.offersQuestion`). `screens.mine` gives them to the pack's
screen, which shows its own neutral line when the product gives none.

## Changing a product's packs

A change to a product is one change in code, and the next release carries it to every client of
it: each client's host derives its packs from the product at every request and installs a pack the
product gains at that client's next request, as it installs a new release's packs.

- **Adding a pack:** list it in `packs`, place what it offers in the menu, and add it to the
  product's `packs` in `products/released.json`, the record of every pack each product has listed.
- **Dropping a pack:** move it from `packs` to `retired`. A pack that is in `released.json` and in
  neither list fails the check: dropped silently, it would stay installed and no longer be updated
  in every client that has it. `released.json` is only ever added to.
- `cos fleet upgrade` refuses, before anything changes, a release that does not carry a client's
  product or one of its additions.

## Setup

A product's `setup` (ADR 1160) lists the set-up records and settings a business starts with, in
order, written in `products/<id>/setup.ts`. Each entry has a `key`, unique for ever, and is one of:

- `record`: a record of a listed pack's object (`object: "jobs.stage"`, `values`), or with `seed`
  that pack's seed record, renamed or changed; `find` names fields that find one the business
  already has;
- `settings`: values of a listed pack's settings (`pack: "jobs"`), or core's assistant name,
  currency, country and time zone (`pack: "core"`; never the organisation's name or logo);
- `call`: another operation, for what has no record or setting shape. Nothing that sends, and
  nothing about identity, approval policy, billing, extension authoring or starters.

A value may be `{ $ref: "<key>" }`, the record an earlier entry made, or
`{ $seed: "<pack>.<object>.<seedKey>" }`, a pack's seed record. `upgrade: true` marks an entry
that also reaches businesses already running; an upgrade that makes a record needs `find`. Each
key goes in the product's `setup` in `products/released.json` with its kind and hash (the check's
message gives the line). A released `call` never changes: change it under a new key. The gym's
setup (`products/gym/setup.ts`) makes the knowledge sections, help topics and news category every
gym starts with; the CRM has none yet.

**At install** the host runs the client's product's setup after its packs install, in the same
run: each entry as one operation call, as the system user, audited with origin `product-setup`
and the entry's key. The client's ledger (`core_product_setup`) keeps what each entry made and
the hashes of the entry and of the values it wrote, so nothing runs twice. A business is **new**
on its product when nothing was installed before its first install; then every entry applies.
Any other business (one running before a release added setup, one moved with
`cos client product set`, an imported one) is **running**. On a later release:

| The business's copy | The product changes the entry | The product drops it | The product adds one |
| --- | --- | --- | --- |
| untouched | updated in place | kept | - |
| edited or deleted | left | kept | - |
| a new business | - | - | applied |
| a running business | - | - | applied only with `upgrade: true` |

A changed `call` never runs again. An entry that needs a pack the client does not have (its own
pack list narrower than its product's) is skipped as `pack-missing`, not failed, and runs once the
pack is installed. An entry that fails is recorded with why and tried again later: the install is
recorded with a time to try again, five minutes after the first failed run, doubling to six hours,
or at once when a release or the client's packs change.

## Features

A pack may declare **switchable parts** (`parts` with `switchable: true`, stage 78 step 5, ADR
1130): fields, tools, views, screens and the rest that are off unless a product turns them on.
A product turns them on in `features`, by pack: `features: { bookings: ["waitlist"] }`. A part with
`needs` and no `switchable` turns on beside the packs it needs and is never listed. Each part goes
in the product's `features` in `products/released.json`. A part the product stops turning on moves
to `retiredFeatures`: it stays on for every business that has it on, and no business is given it
anew; dropped without that, it fails the check. No pack the release carries declares a switchable
part yet, so the gym and the CRM turn none on.

A client adds a part its product does not turn on as `<pack>:<part>` in `COS_ADDITIONS`
(`--add bookings:waitlist`, `cos client setting set <client> COS_ADDITIONS …`), for a pack the
client has. An addition turns a part on, never off. The host passes the client's parts (its
product's and its additions') to the install with its packs, and installs a pack again when they
change.

## Build

A business has Build (the builder at `/build`, ADR 1090) unless its product says `build: false`
([ADR 1420](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/1420-a-product-may-turn-build-off.md)); the gym does. The host then draws no
Build link for that product's businesses, answers `/build` and the builder's chat as not found,
refuses every `build.*` operation, and the Assistant hands nothing to Build. Saved views and
dashboards are unaffected: people make them from a list's views and from Dashboards, and the
Assistant makes them when asked. What a business published through Build stays live, and its draft
and history are kept in its database. `cos product copy` writes `build: false` into a client's
`product.ts` when the copied product has it; a bespoke product turns Build on by removing the
line. No addition turns Build on for one client of a shared product.

## The demo

Every product ships a demo: a business's worth of fictional records in
`packages/demo-data/src/<id>/`, keyed by the product's id (`DEMO_DATASETS`), loaded on a staging
client or in local development from Settings → Your business → General. A client is offered its
own product's demo only. The demo runs on top of setup: a step names a set-up record with
`{ $setup: "<key>" }` (`setup("<key>")` in the dataset), the record that `record` entry of the
product's setup made on this business, and makes no set-up record of its own. Where setup made
nothing (a business already running when the entry shipped, or one that deleted the record), the
demo makes the entry's record itself, as the entry says, and Clear removes it; what setup made,
Clear leaves. A product with no demo fails the check unless it is on `DEMO_PENDING`
(`products/src/check.ts`; the CRM), a list that only shrinks.

## Scenarios

Every product ships **scenarios**: tests in `products/<id>/scenarios/*.test.ts` that walk one day
of the business through operations across its packs, as the people who do it, and assert what
each would see (a record's state, a list, something to read). The gym's walks a class from the
timetable to the coach's ticks, with a pass sold at the desk and a procedure filed under a
section its setup made; the CRM's walks an enquiry from a lead to a won deal. A scenario names
operations, never tables, and runs in seconds; the Playwright suite tests screens.

A scenario starts from the harness, `@composable-os/products/testing`:

```ts
import { beforeAll, expect, it } from "vitest";
import { type ProductHost, productHost } from "../../src/testing/index.ts";

let gym: ProductHost;
beforeAll(async () => {
  gym = await productHost("gym"); // or productHost("gym", { demo: true, edits: { ... } })
}, 600_000);

it("lets a member book a class", async () => {
  const member = await gym.customer("member");
  // ... the owner makes a class as gym.admin, then:
  expect(await member.call("x.bookings.book", { classId })).toMatchObject({ result: "booked" });
});
```

`productHost` installs the product's packs on a host of the test file's own, runs its setup by
simulation, then for real, then again (any entry not applied, or changed by the second run, fails
with its key), applies the business's own `edits` to set-up records and loads the demo when asked.
It gives the people: `admin`, `staff` (a member of staff), `roles.<key>` (a member of staff
holding each pack role the packs declare, `roles.staffmember` in the gym) and `customer()` (a new person
with a customer account). Each calls operations with `call(op, input, { at })` and
`refused(op, input)`; `setupId(key)` is the record a setup entry made. One product host per file.

Scenarios and each product's **product test** (`products/test/workerd/<id>.test.ts`, one line:
`productTest("<id>")`) run in Node on cos-runner's test host (the local Postgres and S3: `node scripts/postgres.mjs`, `node scripts/s3.mjs`), which the harness is built on, as a run of their own
(`pnpm --filter @composable-os/runner test:products`; part of the runner's `test`). The product test sets up a new business, edits every
set-up record, loads the demo on top, and then gives that running business the setup's `upgrade`
entries: each must apply (or find the business's own and skip) and nothing else may change. A
product with no scenario fails the check unless it is on `SCENARIOS_PENDING` (empty; it only
shrinks).

## The check

**The check** (`checkProduct`, run by the package's tests over every pack the release carries)
fails when:
- something named does not exist;
- the menu names a pack the product does not list, or a listed pack's requirements are not listed;
- a retired pack is not carried, is still listed, or requires a pack neither listed nor retired;
- a pack in `products/released.json` is neither listed nor retired, or a listed or retired pack is
  not in it (`checkHistory`);
- something is held twice (U2);
- a role is unknown;
- a record page's tabs share a label;
- `platform` names something that is not a Platform page, or names a page twice;
- a listed pack's screen, list with a place, set-up list or settings are neither held nor left.
- a setup entry names an object, field, seed or setting that does not exist, refers to a later
  key, repeats a key, or calls an operation setup may not call;
- a setup key is not in `products/released.json`, was released as another kind, or is a released
  `call` that changed (`checkHistory`);
- a feature names a pack the product does not list, or a part that is not a switchable part of
  that pack; a part is both turned on and retired;
- a part in `products/released.json` is in neither `features` nor `retiredFeatures`, or a part
  turned on or retired is not in it (`checkHistory`);
- the product has no demo dataset and is not on `DEMO_PENDING`, is on it and has one, or its demo
  names (`{ $setup }`) what is not a `record` entry of its setup;
- the product has no scenario in `products/<id>/scenarios/` and is not on `SCENARIOS_PENDING`.

So a pack that adds a screen fails CI until each product listing it says where it goes. Never
loosen the check to get a build through: place the screen.

## A client's product and its additions

The setting `COS_PRODUCT` names a product by its id (`gym`, `crm`; stage 81 step 3); an id the
release does not have is refused. The host derives the client's packs (the product's, its
additions and the retired packs it has) and its menu from it.
- **A client on a host of many clients:** `cos client add <client> --product gym` when it is
  added; a running client changes product only by `cos client product set <client> gym`
  (stage 81 step 5), which refuses when anything the client sees would change.
  Each client's menu and packs follow its own product, never another client's. A client added
  before stage 81 reads its old `COS_PRESET` row until it is moved.
- **Additions:** `cos client add <client> --product gym --add offers`, or later
  `cos client setting set <client> COS_ADDITIONS offers`, write `COS_ADDITIONS`: packs the release carries
  beyond the product's, each with what it requires, or a part (`<pack>:<part>`). Additions only
  widen: one the product already has, one the release does not carry or a list missing a
  requirement is refused, and none is taken away. What an addition offers lands where it
  suggests. The client's own extensions (`COS_ORG_EXTENSIONS`) are additions too.
- **Its name:** `COS_CLIENT_NAME` (`--name`), the business's own name, defaults to the product's
  label (it was `COS_PRODUCT_LABEL`).
- **A single-client deployment:** its `COS_PRODUCT` var (`COS_PRESET` still read), else its host's
  default, `defaultProduct` in `hosts/<id>/host.ts` (`crm` for the CRM; `preset`, its old name,
  still read). Its packs follow too: `COS_PACKS="*"` installs that product's packs (stage 81 step 6).
- **A client repository's own account:** a bespoke product (below).
- **None set:** the menu is built from the packs' suggestions alone.

## A bespoke product in a client repository

A company whose menu must differ from every product's has a product of its own, in its own
repository (stage 81 step 6, ADR 1002). Its `product.ts` (`defineClientProduct`) may hold a
`menu`, the same shape as a product's:

```sh
pnpm cos product copy gym   # writes the gym's menu into product.ts and lists the gym's packs
```

The copy is the company's own: change its places, tabs, role menus (their order too) and record
tabs freely. The product's `glossary` is copied too, and is the company's own in the same way: a
business that says "client" where the gym says "member" changes the word there, and `cos deploy`
holds it to the platform's terms and pins it with the menu. `cos
product copy` reads the products of the release the repository is on (its client kit's
`products.json`), never a list built into `cos`; it refuses a product that release does not ship,
a release too old to carry products' menus, and a `product.ts` that has a menu already. `cos deploy` checks the menu before anything changes (`checkBespokeProduct`: its shape,
nothing held twice, and every pack it names listed in `packs` and carried by the release, or one of
the repository's own extensions, whose lists and screens must exist), pins it by hash in the BLOBS
bucket beside the own extensions (`product-definitions/<sha256>.json`) and names it on the host
(`COS_PRODUCT_DEFINITION`). The host reads it at its first request, checks it against the hash and
its shape, and builds every menu from it; one refused leaves the host with no product, never
another's. Take the menu out of `product.ts` and the next deploy clears it: the menu is built from
the packs' suggestions again. On the shared host this is stage 81 step 7, not built yet.

Nothing of a product is stored per client, its words included: changing a menu or its words is a
change to the product and a release. A business whose words differ needs a product of its own
(bespoke, ADR 1002).


This guide is [docs/guides/products.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/guides/products.md), written by hand beside the code.
