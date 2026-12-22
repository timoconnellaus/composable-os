# ADR 1380: A trade's settings and price list in Jobs

Status: accepted, 2026-12-22.

Amends [ADR 0756](0756-the-jobs-pack.md) (Jobs gains a trade's settings, a price list and a fixed
price record). Records what [stage 104](../stages/104-tradies-first-version.md) step 1 built, from
the plan the owner walked through on 2026-12-22
(`.kim/plans/2026-12-22-tradies-walkthrough.md`, "The settings that let each business choose").

## Context

The owner's direction is that the trades product is for every trade and every way a trade business
works, chosen by each business through defaults and settings. Jobs had one setting (the pipeline a
new job goes in), two ways to charge and three seeded rates. Nothing said which trade a business
is, whether other businesses order work from it, how it prices a common job, or what deposit it
asks for.

Three facts of the platform shaped the answer:

- a setting is text, a number, a switch or a choice, never a list;
- the host hides records from a role by object, not by field, and a crew account reads visit
  types and no price;
- a product's setup runs when its packs install, before a business has said its trade.

## Decision

1. **How a business works is Jobs' typed settings** (`packs/jobs/settings.ts`), checked by the
   host as every setting is. Each default is what a new business starts with: no trade, no work
   ordered by other businesses, a 2 hour window, a first contact by text, a quote valid 30 days, a
   10% deposit, one invoice at the end, work off the quote waiting for the customer, a call-out
   that includes the first half hour, no out-of-hours prices. Money is in the base currency
   before tax, as a currency field is. A setting about money or what a customer is told is a
   person's to change.
2. **The kinds of business that order work are one switch each** (agencies, strata managers,
   builders, insurers, facilities managers) under one switch that turns ordered work on. A
   business with it off has customers' jobs only.
3. **A type of work is a visit type.** It gains how it is priced (`pricing`: call-out then by the
   hour, a fixed price, or quote first) and the words for who does it (`doneBy`). Who may do it
   stays Rostering's qualification for the visit type; `doneBy` is words only.
4. **A fixed price is its own record** (`jobs.price`), one for each visit type, because a crew
   account reads visit types and must read no price. Hourly prices stay the rates.
5. **The trades are data in the pack** (`packs/jobs/trades.ts`): each with the word for its
   people, one and several, and a starter list of types of work with no prices. The pack seeds
   none of it. Giving a new business its trade's list is product setup's, once a setup step can
   depend on an answer.
6. **A deposit's legal limit is words, not a rule.** `depositLimit` says the limit for home
   building work in a state whose figure was read from that state's own page (NSW, Queensland,
   WA). A screen shows it and warns; nothing refuses a deposit, because whether the limit applies
   depends on the job (the owner, 2026-12-22).

## Considered

- **A fixed price as a field of the visit type.** Simpler, and a crew account would read it.
- **A tool that adds a trade's starter list**, with a key on the visit type so it could run twice.
  Built and taken out the same day: it was a fourth way to seed starter content beside product
  setup, the saved texts' starters and the Pipelines pack's.
- **The word for a worker worked out on each screen from the settings.** Not built. A product's
  and a business's words need one way to reach every screen and every message the host sends
  (stage 104, "The words a business chooses").

## Consequences

- The settings exist before what uses them: pricing a job from them is step 2, quotes and
  deposits step 5, work orders step 3. Until then they are stored and shown, and change nothing.
- The Jobs settings page is not built: it waits for a product's words.
- A business that wants a price list entry that is not a type of work (a part, a common extra)
  has nowhere to put it yet; quotes (step 5) decide whether the fixed price record grows a kind.
