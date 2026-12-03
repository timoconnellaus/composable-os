# Stage 78, General packs: settling steps 3 to 13

Goal: the general packs install in another kind of business (first: the agreed trades brief) with
no gym residue in ids, tool names or what the assistant reads, **before the gym holds data** in
them (ADR 0980 decision 6: an object move or a rename after that has no migration path).

## Decided by the owner (2026-12-03)

| # | Decision |
| --- | --- |
| 1 | **No Bookings split now.** Bookings keeps classes and appointments. The agreed trades brief needs neither half (its visits are Jobs'); insurance and law are unagreed drafts. A later split needs the object-move migration |
| 2 | **Rename the gym words now** (coach and everything that names it), before the first client. `class`, `classtype` and `booking` stay: neutral words |
| 3 | The neutral identifier for the coach is **`staffmember`** (`practitioner` already means stage 43's outside caller kind) |
| 4 | **Memberships keeps `requires: ["bookings"]`** until a business asks; dropping it later moves no data |
| 5 | **Jobs stays one general pack.** Whether a matter or a claim is a job waits for stage 89 |
| 6 | **Stock leaves Shop as a new general `stock` pack**: stock places (warehouse, each van), parts, transfers, counts, receipts, purchase orders and suppliers. Anything with the `stock` behaviour is counted per place; neither Shop nor Stock requires the other |

## Decided by this spec (best practice, or already agreed)

- **Tier** declared and checked; Programs domain, everything else general, Jobs and Stock included.
- **Optional parts:** a pack's `parts: { <name>: { needs?, switchable?, …contents } }`. A part with
  `needs` is on whenever those packs are installed; a `switchable` part is on only when the product
  lists it (stage 91's `Product.features`). Automations' `onlyWith` stays as shorthand. Room for
  pattern bindings (stage 86) beside screens.
- **Name a capability, not another pack's object**, where two packs would otherwise require each
  other: Offers reads what a discount covers from installed `sellable` objects; Rostering names no
  other pack's role (each pack's coach part brings Rostering's team tools as a part needing
  Rostering); Stock counts any `stock` object.
- Per-client wording (old step 9) is **superseded** by ADR 1002: words are the product's.

**The spec as listed below was agreed (owner, 2026-12-03).**

## Build steps

| # | Step | Needs |
| --- | --- | --- |
| 3 | Rename the coach words: object, fields, tool inputs, `coachDay`, permission, the role key in Bookings, Programs and Rostering; Shop's `atTheGym` view | step 2 |
| 4 | Tier declared and checked (Courses' dated exception until step 6) | step 2 |
| 5 | Optional parts (`parts`, `needs`, `switchable`), reconciled when the other pack arrives | step 1 |
| 6 | Courses without Programs and Content | step 5 |
| 7 | Programs without Bookings (owner decision, when a coach-only business appears) | step 5 |
| 8 | Offers: what a discount covers from installed sellable objects | step 1 |
| 9 | Superseded (words are the product's) | |
| 10 | Neutral strings and descriptions; the gym product's glossary gives the words back | step 3, stage 86 words |
| 11 | Site, docs and skills | steps 3, 4, 14 |
| 12 | Data-only import (noted) | owner decision |
| 13 | Routine mail's tie declared by the kind | step 2 |
| 14 | The Stock pack: places (warehouse, vans with who holds them), parts, transfers, counts, receipts | steps 4, 5, stage 37 step 14 |
| 15 | Shop's stock moves to Stock: suppliers, reorder, purchase orders; Shop's variant counted at Stock's places when Stock is in | step 14 |
| 16 | Jobs' material line takes a part off the crew's van (a Jobs part needing Stock) | steps 5, 14 |
| 17 | Rostering names no other pack's role | steps 3, 5 |

**Before the first client (stage 66 step 9):** steps 3 and 15 (the gym lists Shop; once it holds
stock, moving it is a migration).

## Open (other approaches)

- How a product turns switchable parts on: stage 91 (worker 1), against step 5's `parts`.
- Whether a matter or claim is a Jobs job: stage 89 (worker 4).
- Memberships' tax code is the gym's (`GYM_DUES`): the product's set-up (stage 91), not the pack.
