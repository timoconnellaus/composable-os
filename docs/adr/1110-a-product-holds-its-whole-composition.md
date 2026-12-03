# ADR 1110: A product holds its whole composition

Status: accepted, 2026-12-03 (stage 88, [spec](../stages/88-product-composition.md)). Decisions 3,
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
