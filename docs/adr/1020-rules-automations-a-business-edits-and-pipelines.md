# ADR 1020: Rules, automations a business edits, and pipelines

Status: accepted, 2026-12-01 (the owner's interview of that day, and his agreement to the spec the
same day; the spec is
[`docs/stages/82-rules-automations-pipelines.md`](../stages/82-rules-automations-pipelines.md),
agreed). Amends ADRs [0800](0800-journeys-as-a-host-primitive.md) (journeys) and
[0802](0802-journey-signals-declared-by-shipped-packs-recorded-in-the-write.md) (signals) once
built, each with a dated note; supersedes stage 53's steps 4 and 5 and its decision 9 (four
starter journeys shipped switched off, seeded in every database). Builds on ADRs
[0130](0130-automation-runtime.md), [0590](0590-routine-mail.md),
[0675](0675-consent-to-be-contacted.md), [0676](0676-quiet-hours-and-urgent-messages.md),
[0874](0874-today-get-the-host-items-and-a-pack-roles-today.md),
[1000](1000-places-and-presets-how-a-business-sees-the-admin.md) and
[1002](1002-products-built-once-added-to-or-bespoke.md).

## Context

A gym needs to see who is slipping away and act on it: a member who has not come in for two weeks,
who comes half as often as they used to, whose payments fail; an enquiry nobody followed up. The
owner wants no built-in journey: three pieces the gym edits (rules, automations, pipelines), with
a starting set the product ships.

The code has parts of it. Stage 53 built journeys as a host primitive (a gym's data, one Person
at a time, versions a person publishes, entries with `next_at`) but not their engine or screens.
Signals keep the last time a Person had each moment, with no count. Code automations run a pack's
code in a Workflow per run, and nobody can create one as data. Deals has pipelines as records;
Lifecycle has one fixed stage per person. The consent register, the stop link and quiet hours
exist (stage 30). Nothing counts visits, keeps a person's usual rate or counts failed payments,
and no rule exists.

## Decision

1. **Packs offer measures, in six shapes, and never SQL.** `daysSince`, `countIn`, `usualRate`,
   `state`, `figure`, `answer`, declared in a shipped pack's manifest. The host owns each shape's
   query, so it can compile any rule, explain any match and bound its cost.
2. **What a measure needs is kept per person in the write's own batch**, like signals: a per-day
   tally for counted signals (taken off when a state is left), a failed-in-a-row count on the
   subscription, a Person's latest answer to a question marked a fact. "Days since" is computed at
   read time from the last time. Not a nightly recomputation per person, and not pack-specific
   queries over the packs' own tables.
3. **A rule is data compiled to one set query**: who it looks at, then all or any of up to eight
   conditions, no formulas. Matches are stored with their reason; a daily run catches time passing
   and a per-person run within a minute catches writes. Starts and stops matching are recorded and
   are Whens. A rule's first run is a baseline that fires nothing.
4. **A business's automations are journeys, widened, and code automations stay as they are.** Two
   runtimes on purpose: a business's automation is a document the host interprets per Person on
   the minute tick, with waits as rows; a pack's code automation runs code in a Workflow. The
   screens call the first an Automation; the code keeps `journey`.
5. **Packs offer Whens, Ifs and Thens; the business stores which and in what order.** Whens are
   signals and host events (a rule starting or stopping to match, an enquiry, a birthday, a person
   adding someone); Ifs are rules and measures; Thens are the host's (send, wait, task, nudge, stop
   if) and operations a pack marks `then`, never destructive, outbound or bulk-write, with inputs
   that are picked records or fixed choices.
6. **The guard rails are the host's send decision, not the editor's.** Marketing only with a
   recorded yes (a missing yes skips; nobody approves around it); an unsubscribe in every message;
   a cap per person across all automations (3 a week, 1 a day, lower only); quiet hours on every
   channel; nothing goes out on its own until a human admin turns automatic messages on once; the
   last month replayed before an automation that sends is switched on; and per automation, send or
   a draft on Today that a person sends.
7. **Pipelines are a general pack** of pipelines, stages and cards (one open card per person per
   pipeline), worked by hand: an automation adds a card, never moves one. A pipeline may be marked
   "everyone is on this": every person has a card on it, made in the Person's own write, and it
   never closes. "On pipeline X at stage Y" is a condition in rules and in list filters. Deals is
   unchanged. **Lifecycle is such a pipeline** (the owner, 2026-12-01: one mechanism, not two): the
   CRM product ships it as a starter, its data carried over, and the Lifecycle pack is retired.
8. **A nudge is a Today item about one Person** that closes itself when its reason ends; it is not
   a task.
9. **The starting set belongs to the product.** A product lists starter rules, automations and
   pipelines; each client gets a copy it edits or deletes. A starter's first version is published
   by the product (its words are reviewed code). A product change updates an untouched copy that
   sends nothing, is offered (never applied) to one that sends on its own or was edited, and never
   revives a deleted one. Stage 53's seeded drafts are removed where untouched.

## Considered and rejected

- **One runtime for both kinds of automation.** On Workflows, a gym's automation is a Workflow per
  member per automation asleep for weeks, every send reviewed under Balanced (stage 53 and ADR 0242
  rejected the same). On the tick, a pack's automation would mean interpreting its code.
- **A rule as a saved view's filter.** Filters are over fields; "under half their usual" and "no
  visit in 14 days" are over activity, and a filter has no reason, no history and no starts or stops.
- **Measures as SQL a pack writes** (as `todayItems` do). A rule combines measures from several
  packs; the host could neither compile, explain nor bound arbitrary SQL joined together.
- **Recomputing every figure per person every night.** Writes for everyone whether anything
  happened, and stale between runs; "days since" needs no stored figure.
- **Pipelines as Deals or as Lifecycle's field.** Deals' card is a sales opportunity with money
  and won or lost; Lifecycle's field gives a person one stage, so never two boards.
- **Lifecycle kept beside Pipelines.** Two ways to say where a person stands, one fixed and one
  edited; a pipeline everyone is on says the same with one mechanism.
- **Shipping the business's automations as pack code.** Then the gym could not edit them, which is
  the owner's first decision.
- **Applying a product's change to a starter that already messages members.** Words would reach
  members that nobody at the gym saw.

## Consequences

- A gym's whole retention and follow-up set-up is data it edits, with the product's starting set,
  and nothing it edits can bypass consent, the cap or quiet hours.
- Stage 53's engine and screens are built here, in the owner's shape; its text and push steps stay.
- The host gains a per-person activity history (tallies), kept 26 weeks, in no `rec_*` view or
  export, erased with the Person.
- The daily rule run is a new fixed cost per client, bounded by rows-read tests.
- The CRM product moves from the Lifecycle pack to a Lifecycle pipeline, with each person's stage
  and its date carried over; Leads' `convert` moves the card as it moved the field.
