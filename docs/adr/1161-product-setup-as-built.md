# ADR 1161: A product's setup at install, as built

Status: accepted, 2026-12-03 (stage 91 step 2, [spec](../stages/91-product-composition.md),
Parts B and C). Builds ADR [1160](1160-a-product-holds-its-whole-composition.md) decisions 2 and 3;
the choices below are the spec's or were left open by it.

## Context

ADR 1160 decides that a product's setup runs once per business as operation calls, by the host as
the system user after its packs install, recorded per key in the client's `core_product_setup`,
and that after a business has started an untouched copy follows the product, an edited one is
left, and a new entry reaches it only as an upgrade. Building it needed four things the ADR did
not say: how the host knows a business is new, what "untouched" is measured against, how the
audit names a setup call, and how the dry run copes with records the simulation cannot hold.

## Decision

1. **New or running is decided once per product, before the packs install**, and kept in the
   ledger as a row of kind `start`, key `$start` (no entry key starts with `$`):
   `beginProductSetup` answers `new` for a database with no extension installed, no record of a
   shipped install and no product's setup, else `running`. A new business stays new until a run
   of its setup finishes with nothing failed; then it is running. A client moved onto a product
   (`cos client product set`), one a release first gives setup, and an imported database are
   running: only upgrade entries apply to them.
2. **The ledger is keyed by product and key**, so a client moved between products keeps each
   product's rows apart. Columns: `kind`, `made` (the record and the fields it wrote, the pack
   and the settings it set, or the id a call answered), `entry_hash` (the entry as applied),
   `shipped_hash` (as the product last shipped it), `values_hash`, `state` (`new`, `running`,
   `applied`, `skipped`, `kept`, `failed`) and `reason`. Migration 1870. Stage 82's starters
   take kind `starter` when built.
3. **Untouched means the values read back are unchanged.** After an entry writes, the host reads
   the fields (or settings) it wrote through `record.get`, `settings.get` or
   `extensionSettings.list` and keeps their hash. A later release that changes the entry reads
   them again: the same hash is untouched (updated in place, both hashes moved on); another, or
   a record gone, is edited (left, `shipped_hash` notes the product's version). A `call` never
   runs again. A dropped entry is marked `kept`. A `skipped` entry stays skipped, unless it was
   skipped as not an upgrade and the product now marks it one.
4. **A setup call is audited as a system job:** `{ surface: "system", automationId:
   "product-setup", setupKey }`, actor `human`, the system user, as the shipped install calls
   `extension.install`. A new origin field (`setupKey`), not a new surface, so every reader of
   the origin's surface is unchanged. Settings written by the system user record no `updated_by`
   (it has no `core_user` row), as other system writes do.
5. **When it runs:** cos-runner's `installShipped`, after `installShippedExtensions`, in the same
   run. Its install record's list hash includes `productSetupHash` (the product's id and each
   entry's key, hash and upgrade flag), so a release that changes setup runs it once per client,
   and every client runs it once at the release that brings this (marking it running). A run
   with a failed entry writes no install record, so the next request tries the failed entry
   again; applied entries are not re-run.
6. **The dry run is the builder's simulation**, `simulatedCall` (extracted from `dryRunDraft`,
   ADR 1090) over one overlay, ids carried from entry to entry, nothing written. The overlay
   holds core's records only, so an entry that names, through `$ref`, a pack record an earlier
   entry would make cannot be simulated: it is `deferred`, as the builder defers the same case to
   Publish, and the real run that follows in the test checks it.

## Considered and rejected

- **A marker in `core_meta`.** One more place for the client's state; the ledger is already the
  client's, exported and imported with it, and per product.
- **Comparing the business's copy with the entry's input.** A value is stored as the host
  normalises it (a relation, a number); reading back what was written compares like with like.
- **A new origin surface `product-setup`.** Every switch on the surface would need a case.

## Consequences

- Every client gets a `$start` row for its product at the first install after this release, so
  setup a product adds later reaches running clients only as upgrades.
- The workerd test of setup lives with the runner's tests (`apps/runner/test/product-setup.test.ts`),
  where the packs really install; step 7's harness moves product tests to the products package.

## Notes

- **2026-12-03, a step 2 follow-up.** A client's packs can be narrower than its product's (a
  client still named by its old preset with its own `COS_PACKS` row, a deployment's own
  `COS_PACKS`). Its setup entries for a pack it lacks failed, and a failed entry held back the
  install record (decision 5), so setup ran again at every new isolate's first request, failing
  each time. Two changes:
  - **An entry needing a pack the client does not have is skipped, not failed** (state `skipped`,
    reason `pack-missing: <packs>`). Which packs an entry needs is `setupPacks` (its object's,
    its settings', its tool's, its `$seed`s'); an entry that refers to a skipped one waits with
    it. It runs at the first run after the pack is installed (a change to the client's packs
    changes the install's list hash), even on a running business, which took it when it came.
    The product check cannot refuse the combination up front: it knows the product, not a
    client's packs, and on a host of many clients a client's packs are derived from its product
    (stage 81), so the narrower list is a legacy or single-deployment case the install handles.
  - **A failed entry no longer withholds the install record.** The record is written with a time
    to try again (`retry`: five minutes after the first failed run, doubling with each failed run
    on the same list, at most six hours); until then the record answers, as for a clean install.
    A release or a change to the client's packs or product changes the list and runs it at once.
    A pack's own failed install still writes no record, as before.
