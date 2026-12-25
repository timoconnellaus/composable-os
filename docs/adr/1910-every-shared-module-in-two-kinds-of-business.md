# ADR 1910: Every shared module is tried in two kinds of business

Status: accepted, 2026-12-25 (stage 78, step 18). Adds to
[ADR 0980](0980-general-and-domain-packs.md) (a general pack belongs to no industry) and
[ADR 1400](1400-a-products-own-words.md) (a product's own words).

## Context

A general pack's own tests run it alone, with no product. The Gym's product tests run it inside a
gym. Nothing ran it inside any other business, so a pack could lean on a gym's words, a gym's
packs or a gym's roles and pass everything. The Tradies product is in a private repository that
pins a release, so its tests see a change to a shared pack only after that change is published.

## Decision

1. **Each general pack has a journey**: a small piece of its real work, done through operations by
   the people who would do it (`products/src/testing/modules/<id>.ts`). A journey names no product
   and no word of a trade. A general pack without one fails `products/test/modules.test.ts`.
2. **Every journey runs on a gym and on a trades business**, each a real host in the products'
   suite, with every pack of the release installed whether or not the product lists it. The gym is
   the Gym product. The trades business is a made-up one that names no words of its own, because
   this repository is public and Tradies is not in it.
3. **Every answer is read for its words.** A term nobody filled in, or a word of another trade (a
   coach at a trades business, a plumber at a gym), fails the journey that got it. So do fifteen
   reads of what the host says about itself: its packs, objects, roles, permissions and settings.
   Descriptions are read only for a term nobody filled in (ADR 1400 decision 7: they are the
   platform's words, for the model), and another trade's words are allowed in the records of a pack
   that is about one trade.
4. **A product repository can run the same test on its own product**: `modulesTest` from
   `@composable-os/products/testing/modules`, in a test file of its own.

This runs with the runner's unit tests: on every pull request that changes a pack's logic, core, the
SDK or the runner, and every night. A pull request that changes only how things look (styles,
pictures, `.tsx` screens; ADR 1170) does not run it, because the test reads what the host answers
and not what a screen draws.

## What it does not do

- It reads what the host answers, not what a screen draws. The screens' words are held by the
  lint (`scripts/check-industry-words.mjs`) and by the blocks' own tests.
- It does not read refusals, or the emails, notices and tasks a journey causes. The fifteen reads
  are made as an admin only.
- It does not run the real Tradies product. That needs its repository to move to a release with
  this in it, and a check of its own there.
