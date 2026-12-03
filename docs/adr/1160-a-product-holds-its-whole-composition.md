# ADR 1160: A product holds its whole composition

Status: accepted, 2026-12-03 (stage 91, [spec](../stages/91-product-composition.md)). Decisions 3,
4, 5 and 7 are the owner's, from his interview of 2026-12-03 (each as recommended); the rest are
the spec's. Amends ADRs
[1002](1002-products-built-once-added-to-or-bespoke.md) (what a product holds) and
[0100](0100-stage-behaviour-and-object-contract-additions.md) (what a pack seeds), each with a
dated note once built. Builds on ADRs [0980](0980-general-and-domain-packs.md),
[1080](1080-slices-object-roles-and-words-in-files.md), [1090](1090-the-builder.md) and
[1060](1060-a-clock-an-invocation-carries-into-a-tool-run.md), and on stages 78, 82 and 86.

## Context

The owner is moving Composable OS from businesses customising their own software to composed,
domain-complete products (gym, CRM, and next trades, insurance and law). A product today holds
its packs, its menu and empty words. What else makes a kind of business (its seeded pipelines and
set-up records, settings, which optional parts of a pack it uses, how its screens are ordered,
sample data and tests of a day's work) lives inside packs, in a client's database, or nowhere.
Jobs, for example, seeds "Trades" and "Projects" pipelines in the pack, so a law product has
nowhere to put "Matters".

## Decision

1. **A product holds its whole composition**, in `products/<id>/`: packs, menu, glossary and
   messages (stage 86), starters (stage 82), and from this ADR `features`, `bindings` and
   `setup` on `Product`, a demo dataset keyed by its id, and scenario tests in
   `products/<id>/scenarios/`. It still names what packs offer and declares nothing.
2. **Setup is a list of entries run once per business as operation calls**, by the host as the
   system user (audit origin `product-setup`) after its packs install, recorded per key in the
   client's `core_product_setup`. Three kinds: `record`, `settings` and `call`. It never sends,
   and never touches identity, approval policy, billing or extension authoring. It uses the demo
   data's step format (`key`, `op`, `input`, `{ $ref }`), not the builder's draft: builder tools
   are the app's design only (ADR 1090 as amended), and install has no person and no preview copy.
3. **Setup after a business has started** follows stage 82's starters: an untouched copy follows
   the product, an edited one is left, a dropped entry leaves what it made, and a new entry
   reaches a running business only when marked `upgrade`. A changed `call` is a new key.
4. **A pack seeds only what it cannot work without, in neutral words;** anything named for a kind
   of business is a product's setup. Jobs keeps one plain pipeline; "Trades" and "Projects" move
   to the trades product.
5. **A product switches on a pack's switchable parts** (`features`); an addition may switch one
   on, never off; a part a product stops listing stays on where it was on, as a retired pack does.
6. **A product orders a pack's bindings** (`bindings`, a `BindingOverride` per object and
   pattern, stage 86); it rewords them only through its message file.
7. **Every product has a demo and at least one scenario**, or is on a pending list that only
   shrinks.
8. **Variants are plain TypeScript**: shared constants imported between product folders; no
   `extends`.
9. **The check grows where products are checked:** `checkProduct` and `checkHistory`
   (`released.json` gains setup hashes and parts), plus a workerd test that runs every product's
   setup, upgrades, demo and scenarios.

## Considered and rejected

- **Reuse the builder's draft and Publish at install.** Its tools exclude settings, records and
  automations; it needs a preview copy and a person to publish.
- **More seeds in packs** (a third Jobs seed for law). Every product would get every other
  product's seeds.
- **Re-run all of setup on every release.** It would overwrite what a business edited.
- **A product that `extends` another.** An inheritance model to check, for reuse that imports
  already give (ADR 0980 rejected a parent pack for the same reason).
- **Setup as SQL or table rows.** Operations first: every write goes through the registry.

## Consequences

- A new kind of business is mostly a folder, checked as a whole.
- `released.json` changes shape; its readers change with it.
- Each switchable part adds a combination to test; parts stay few (stage 78).
- Stage 82's starters and setup share one ledger table.

## Notes

- **2026-12-03, stage 91 step 1 (setup in the product, checked).** Built as the spec says, with
  these choices the spec left open or that differ from it:
  - A `record` entry is of a **pack's** object only: `record.create` refuses core's objects
    (people, organisations), so a core record a product needs is a `call` of its own create
    operation.
  - Core's settings are a `settings` entry with `pack: "core"`, limited to the assistant's name,
    the currency, the country and the time zone: the organisation's name and logo are the
    business's own.
  - `released.json` keeps, per setup key, its kind and the hash of the entry (`setupEntryHash`,
    its kind and body, not its key or `upgrade`). A record's or settings' hash is updated with the
    entry (an untouched copy follows it, decision 3); a `call`'s never changes. Its `features`
    are added by step 4, with the parts.
  - What a `call` may not run is `setupRefusal` (`products/src/setup.ts`): the risk classes
    `read`, `destructive`, `outbound` and `extension`; operations not called directly; the
    operations a record or settings entry runs as; and core's areas of identity, approval policy,
    billing, extension authoring, starters, sending and the outside world, by namespace.
  - The catalog carries core's operations, passed to `catalogOf` by the caller (core depends on
    the products package, so the products tests import its registry by path).
- **2026-12-03, stage 91 step 2 (setup at install, the ledger and the upgrade rule).** Built;
  what the spec left open (how a business is known to be new, what "untouched" is measured
  against, the audit origin, the dry run's deferred entries) is ADR
  [1161](1161-product-setup-as-built.md).
- **2026-12-03, stage 91 step 6 (a demo per product, on top of setup).** Built as Part G says, with
  these choices the spec left open:
  - A dataset is keyed by its product's id (`DEMO_DATASETS`); `demo.status` offers a client its
    product's dataset, and any other still loaded here so it can be cleared; `demo.step` refuses
    another product's.
  - `{ $setup: key }` names a `record` entry of the product's setup. The demo job reads the id from
    the client's ledger and keeps it as used, never made, so Clear leaves it. **Where setup made
    nothing** (a running business the entry was not an upgrade for, such as a staging client
    loaded before this release, or a business that deleted the record), the demo makes the record
    from the entry itself (its `find` honoured, a `seed` entry's record used as it is) and Clear
    removes it. So a set-up record is written once, in the product, and the demo loads on every
    business of its product.
  - The check reads each dataset's `$setup` keys (`demoSetupKeys`, the catalog's `demos`) and
    refuses one naming no `record` entry; it refuses a product with no dataset unless on
    `DEMO_PENDING`, and one on it that has a dataset.
  - What moved from the gym's demo into the gym's setup (`products/gym/setup.ts`): the knowledge
    sections Safety and Front desk, the help topics Booking classes and Memberships and passes,
    and the content category News: the set-up records every gym starts with, in a gym's words.
    The rooms, class types, coaches, plans, pass types, duties, course themes and the rest stay
    the demo's: they are one business's, with its prices and names.
- **2026-12-03, stage 91 step 4 (features, a product's parts).** Built as Part E says, with these
  choices the spec left open:
  - A part the product drops goes in `retiredFeatures` (by pack, as `features`); a part may not be
    both. The install turns a retired part on only where the client has it on now
    (`shippedFeatures`, packages/core/src/extensions/host.ts), in the boot's install and in an
    admin's `extension.install` alike, so no business is given it anew.
  - A client's parts are derived where its packs are, from its product and `COS_ADDITIONS`
    (`clientParts`, packages/db/src/registry.ts), and cos-runner's shipped list gives them to every
    pack of a client with a product (`withParts`); a client with no product gets none set, so the
    install keeps what each pack had. They are part of the install record's list hash.
  - An addition `<pack>:<part>` is refused by `cos client` for a pack the client does not have, a
    part the product turns on already, and a name the release's `roles.json` does not list as a
    switchable part of that pack; taking it out is refused as taking out a pack is.
  - No pack the release carries declares a switchable part yet (stage 78 step 5 built the
    mechanism; its later steps declare the first), so the gym and the CRM turn none on, and the
    tests use fixture parts.
