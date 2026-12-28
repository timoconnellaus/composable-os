# ADR 0641: Agreement points: a pack marks the place, a person attaches the documents

Status: accepted, 2026-11-23 (stage 44, build step 1; the declaration is inert until step 3).
Extends [ADR 0404](0404-behaviours-are-the-vocabulary.md) (behaviours are the vocabulary) and
[ADR 0435](0435-sellable-what-may-be-bought-and-what-a-paid-line-grants.md) (`sellable`). Stage
44's spec, "The `agreements` behaviour".

## Context
Where agreement is needed differs by business: one gym has one waiver for everything, another a
waiver for kids' classes only. A pack cannot know a business's documents, and it must not hook
the writes that buy or book (ADR 0405). The business decides what is needed; the pack only knows
the places it could be.

## Decision
- **An object declares an agreement point**: `agreements: { point, label, suggests?, enter?,
  person? }` in the SDK (`packages/sdk/src/agreements.ts`), carried on the registry's object
  definition. `point` is a lowercase word objects may share; `label` is what the admin shows;
  `suggests` lists kinds the admin offers first. Without `enter` the point is checked where the
  object is bought, so the object must be `sellable`; with `enter` (states of the object's
  `states`) it is checked when a caller's record enters them, for the Person its `person`
  relation names. The contract check (`checkObjectAgreements`) refuses anything else.
- **Documents are attached by a person.** `agreement.attach` and `agreement.detach` (with
  `agreements:manage`, `actors: ["human"]`) add and remove `core_agreement_point` rows; only a
  `live` document is attached (a trigger refuses it otherwise) and only to a point an installed
  object declares (`agreement.points` lists them). `agreement.retire` detaches it everywhere.
  Each bumps `core_agreement_rev` (ADR 0640). Nothing is attached by default.
- **Inert in step 1.** Nothing asks a point yet: step 2 adds `agreementsDue`, step 3 the checks in
  the orders pipeline, `startSubscription` and the transition engine, and the points on
  Memberships, Bookings, Ticketing and Courses. Until then attaching changes what is recorded,
  never what anyone may do.

## Proof
`packages/core/test/agreements.test.ts`: a fixture pack's point listed with its label and
suggestions; attach refused for a draft (by the operation and the database) and for an undeclared
point; attach, detach and retire and their counter bumps; the contract check refusing a bad name,
an `enter` on an object without states, and a missing person relation.

## Amended 2026-11-23: `agreementsDue` and its guard (stage 44, build step 2)
- **The one question** is `agreementsDue(db, { point, participant, payer, now })` in
  `packages/core/src/agreements/due.ts`: it reads `core_agreement_rev` first, then the live
  documents attached to the point with a version in force, and returns each one the Person it is
  for (the participant, or the payer for a `payer` document; a `dependants` document only for a
  minor) has no counting acceptance of (ADR 0642), with why (never agreed, agree again, asked
  again, a guardian must agree). Nothing else decides it: the Person tab, the customer's
  `me.agreements.due`, the due list and step 3's checks all ask here.
- **The guard**: `core_write_guard` is made again with the kind `agreements` (migration 0851,
  every earlier kind carried forward); its row carries the counter read, and the trigger aborts
  the batch (`core_agreements_changed`, a `conflict` with rule `agreements_changed`) when the
  counter moved before the commit. `requireNothingDue` refuses with `rule: "agreements_due"` and
  the due documents, or returns the guard for the caller's batch; every acceptance carries it.
  Step 3 wires it into the orders pipeline, subscription start and the transition engine.

Amended again 2026-11-23 (the review of PR #274): the counter also moves when someone becomes or
stops being a minor, a family link starts or ends, and a Person goes to or from the Trash, is
merged or is erased (triggers in migration 0851; ADR 0642's amendment lists them).

## Amended 2026-11-23: the points are asked (stage 44 step 3, [ADR 0644](0644-enforcement-nobody-pays-or-books-without-what-is-due.md))
`createOrder`, `startSubscription` and the transition engine ask the points (`agreements/enforce.ts`)
and carry the guard. Shipped points: `membership` (`memberships.plan`, `memberships.passtype`, and
`memberships.pass` with `enter: ["active"]` for a pass staff give by hand), `booking`
(`bookings.booking`, `enter: ["booked", "waiting"]`), `event` (`ticketing.tickettype`) and `course`
(`courses.course`, `courses.bundle`, `courses.plan`). A point that goes away on a pack upgrade is
still the reconciler's work named in the spec (not built here).

Amended 2026-12-04 (stage 35 step 6, [ADR 0736](0736-accepting-a-quote-is-an-agreement-acceptance.md)):
the platform declares a point of its own on a base record, `quote` on Quote ("Accepting a quote"),
and `agreementPoints` lists base objects' points beside installed packs'. Its documents (the
business's quote terms) are agreed to once per quote, by its link, never once per person: asking
about every point (`me.agreements.due`, the `agree` attention) leaves it out
(`PER_DOCUMENT_POINTS` in `agreements/due.ts`).

## Note, 2026-12-25: two points of the host's own (stage 169)

`door` (before getting in) and `door_alone` (before getting in when nobody is on) are points no pack
declares. The host asks them itself ([ADR 2291](2291-may-they-come-in-now.md)).

## Amended 2026-12-26: who is asked, and where (stage 178)

A document attached to a point is asked only of the people its rule names (members, visitors, guests,
people who only watch) and only at its locations. With no rule it is asked of everyone, everywhere,
as before. A document may be part of another: it is asked wherever that one is, and signed with it
([ADR 2380](2380-a-waiver-ends-on-a-day-and-its-rules-sit-beside-it.md)).
