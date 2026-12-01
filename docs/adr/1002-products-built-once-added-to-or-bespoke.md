# ADR 1002: Products, built once, added to, or bespoke

Status: accepted, 2026-12-01 (the owner's interview of that day, and his agreement to the spec
[`docs/stages/81-products.md`](../stages/81-products.md) the same day, as the coordinator relayed
it). Being built: stage 81 step 1, the host, is the first. Amends ADRs
[0400](0400-a-general-host-and-products.md) (products), [0618](0618-the-operators-commands-for-a-host-of-many-clients.md)
(the operator's settings) and [1000](1000-places-and-presets-how-a-business-sees-the-admin.md)
(presets; decision 3, words per client) once built, each with a dated note. Builds on ADRs
[0420](0420-packs-as-packages-as-built.md), [0422](0422-client-repos-and-one-command-as-built.md), [0617](0617-module-state-per-client-and-the-creator-checked-video-host.md)
and [0980](0980-general-and-domain-packs.md).

## Context

ADR 0400 said a product is "a named composition: which packs are on, the org's own extensions, its
names and its client apps". The code went another way. `ProductDefinition`
(`packages/product/src/index.ts`) holds a deployment's names: its Workers and resources, the
repository its releases come from, the billing page and the name people read. Two exist:
`products/crm` and `products/composable`, the hosted build that every client of the shared host
runs.

What makes the first client a gym is three settings on its registry row, each set by hand by the
operator and each its own copy: `COS_PACKS` (its packs), `COS_PRESET` (its menu, stage 79) and
`COS_PRODUCT_LABEL` (its name). So there is no gym to build once, nothing a second gym shares with
the first, and no line between a gym with something extra and a bespoke client.

The owner wants three cases (2026-12-01):

1. a kind of business (gyms) built once, like a SaaS product, and used by every gym;
2. one gym with something added (an extra pack, its own extension), still the gym;
3. a bespoke client, a one-off.

## Decision

1. **A product is what a business runs:** its packs, its menu (places, tabs, roles' menus, record
   tabs, Settings by place) and its words. The stage 79 preset becomes the product's menu. `gym`
   and `crm` are products, in this repository. "The gym product" is literal.
2. **What is deployed is a host.** Today's `ProductDefinition` (names of Workers and resources,
   update repository, billing page) is renamed the host definition. `crm` and `composable` are
   hosts. The ids written into published releases and deployment state are kept as they are.
3. **A client is a product plus its additions.** A client names its product once
   (`COS_PRODUCT`) and its additions separately: extra packs (`COS_ADDITIONS`) and its own
   extensions (`COS_ORG_EXTENSIONS`, as today). The host derives the client's packs from the two;
   `COS_PACKS` and `COS_PRESET` stop being settings. The client's own name stays a setting of
   its own.
4. **Additions only add.** An addition never removes, renames or reorders anything of the
   product: there is no setting that could. The host places what an addition offers where it
   suggests (`places.mine`, stage 79), inside the product's places or as new places after them.
   A product's change reaches every client of it at the next release, untouched.
5. **A client that needs to take away or rename is bespoke.** Its product is its own, defined in
   its own repository (`product.ts` gains its menu), checked there at deploy, and delivered to the
   host pinned by hash, as its own extensions are. On the shared host it is delivered by the fleet
   workflow the owner approves, with the client repository's release as an input; no credential
   for the shared host is ever in a client's repository (the owner, 2026-12-01). That is the one exception to ADR 1000 decision
   3: the structure is still code, reviewed in a repository, never edited in the app.
6. **Words belong to the product.** Stage 79 step 13 (a client's own words for places and tabs)
   is withdrawn (the owner, 2026-12-01). A client that needs other words is bespoke.
7. **A product never drops a pack in silence.** A pack a product stops listing is retired: every
   client that has it keeps it installed and updated until an operator uninstalls it, as an
   addition would be.

## Considered and rejected

- **Keep the three settings and add a "template" that fills them.** A template is a copy: change
  the gym and the copies do not follow. It is exactly the problem.
- **Let an addition hide or rename a product's place.** Then a modified gym is a fork that no
  longer takes the gym's changes, and nothing says so. Bespoke says so.
- **A bespoke client's menu as rows in the registry.** ADR 1000 rejected stored menus for drift
  and lost review; a repository keeps both.
- **Rename `@composable-os/product`, the npm package client repositories import.** It would break
  every client repository for a word. The package keeps its name; what it holds is renamed.

## Consequences

- One code change to the gym product (a pack for every gym) reaches every gym client: the next
  release derives each client's packs, and each client's host installs the new pack at its next
  request, as it installs a new release's packs today.
- A self sign-up (later, separate) needs only a product id, hostnames and a first admin: nothing
  else is set by hand.
- Moving the first client is a registry change (its product and its additions computed from its
  packs), made with a dry run that proves nothing it sees changes.
- A bespoke client on the shared host needs a delivery path through the fleet workflow, which is
  not built (stage 66 step 8 left it out).

## Amendment, 2026-12-02 (ADR 1090, the builder)
- **Decision 5 gains a self-serve form; decision 6 too.** A business on the shared host may make a
  product of its own in the builder (stage 87): it starts from a product (or from `blank`), and its
  first change to the menu or the words makes its own product, a copy of that product at that
  moment, which follows nothing after. It is data in the `Product` shape, checked by
  `checkProduct`, stored as published versions in the client's own database, and published by a
  person. A bespoke product in a client's repository (decision 5 as written) stays the way for a
  client with its own code and repository.
- **The registry is not written.** The host reads a client's product and packs from the registry
  and the client's published build together; a business's added packs are within what the host's
  release offers. Additions still only add, and a pack its own product stops listing is retired
  (decision 7).
- **Starting a product** (CRM, Gym, Nothing) is offered only while a business has published
  nothing; the operator makes invited businesses on `blank`, people and organisations only.
