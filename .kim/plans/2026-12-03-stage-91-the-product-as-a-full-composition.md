# Stage 91: the product as a full composition

**Goal.** A new kind of business is mostly a `products/<id>/` folder: its packs and menu (today), plus its words, its setup, which optional parts of each pack it uses, how its objects' screens are ordered, its demo business and scenario tests. All checked and released with the platform. A product still *names what packs offer; it declares nothing* (ADR 1002).

## What a product folder holds

```
products/trades/
  product.ts      packs, menu, glossary, features, bindings, starters, setup
  messages/en.ts  the product's message overrides (stage 86 Part H)
  setup.ts        set-up records and settings a business starts with
  scenarios/      tests that walk a day of the business across its packs
packages/demo-data/src/trades/   its sample business (keyed by product id)
```

## Built on, not redesigned

- **Words:** stage 86 Part H's `glossary` and message files.
- **Starters:** stage 82's starting set (rules, automations, Pipelines-pack pipelines, copied per client with `core_starter`).
- **Bindings:** `bindings: { "<pack>.<object>": { <pattern>: BindingOverride } }`. Order only, no wording; the type and `checkBindingOverride` are stage 86's (worker 2).
- **Features:** `features: { <pack>: [switchable part names] }`. Parts are declared by packs in stage 78 (worker 3).

## Decided without asking

- **Setup entries** are a small union, each run as an operation call by the host (audit origin `product-setup`) through the pipeline: `record` (a set-up record; refs to earlier entries and to pack seeds), `settings` (a pack's or core's settings), `call` (any other allowed operation, run once). No table writes. Outbound, identity and approval-policy operations are refused.
- **The builder's replay is not reused at install.** It is for the app's design only (ADR 1090 amendment), lives in a draft with a preview copy, and a person publishes it. Reused: its id carrying and dry-run simulation, for the check.
- **A ledger per client** (`core_product_setup`) records each entry's key, what it made and the hash of the values it wrote.
- **Variants are plain TypeScript** imports of shared constants. No `extends`.
- **The check grows** in `products/src/check.ts` (static) plus a workerd test running every product's setup and scenarios on an empty host; `released.json` records setup keys and features.
- **A business's own product from the builder** takes no later setup changes, as it takes no later menu changes (ADR 1090).
- **`compose-product` skill**: the last build step, written from the first new product.

## Decided by the owner (2026-12-03, each as recommended)

1. Setup after a business has started follows stage 82's starters: untouched copies update, edited ones are left; a new entry reaches running businesses only when marked as an upgrade.
2. Jobs' Trades and Projects pipelines move to products; the pack keeps one plain pipeline so it still works as an addition.
3. An addition may switch a part on, never off.
4. Every product ships a demo and scenario tests, or fails the check; the CRM gets a short grace list.
5. The spec (`docs/stages/91-product-composition.md`) is agreed; build may start.
