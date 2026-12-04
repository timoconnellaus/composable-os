# Stage 89: Archetypes

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Behaviour, Stage
behaviour, Object role, Pack, Product), ADRs
[0980](../adr/0980-general-and-domain-packs.md) (decision 3: no parent pack),
[0404](../adr/0404-behaviours-are-the-vocabulary.md) (behaviours),
[1002](../adr/1002-products-built-once-added-to-or-bespoke.md) (additions only add),
[1080](../adr/1080-slices-object-roles-and-words-in-files.md) (object roles) and
[1140](../adr/1140-archetypes-shapes-an-object-spreads.md) (this stage's decisions); the domain
briefs in [`docs/domains/`](../domains/README.md) (trades agreed; insurance and law drafts); code:
`packages/sdk/src/contract.ts` (`ObjectSpec`), `packages/sdk/src/manifest.ts`
(`validateManifest`), `packs/deals/index.ts`, `packs/jobs/index.ts`, `packs/memberships/index.ts`,
`packs/courses/index.ts`; stage specs [82](82-rules-automations-pipelines.md) (the Pipelines pack)
and [86](86-slices-and-roles.md) (roles).

Status: **spec agreed (owner, 2026-12-03).** He answered its four questions in the interview "Trades,
insurance and law: what each must do first" and answered "Agreed" to the spec as written the same
day.

## Goal

A pack author writing a new object of a familiar shape (a work order, a policy, a matter) starts
from that shape's parts already right: the fields, the behaviours, the record tabs, the role and
the screen it is drawn with. They write one line, `...archetypes.staged(...)`, and add what is
their own. A feature that works across shapes (the person page listing everything a person holds,
anyone on a record and as what) is written once against the archetype's parts and works for every
object that took it.

Nothing is inherited at run time. An archetype is an SDK function returning part of a manifest; the
manifest after spreading is exactly what the pack could have written by hand, and the host never
knows more than a mark saying which archetype an object took. ADR 0980 decision 3 (no parent pack,
no base table) stands.

## What exists today (from the code, `main` at 2026-12-03)

The same shapes are written out by hand, more than once:

- **Staged** (a record moving through pipelines of stages an admin edits). `deals` and `jobs`
  each declare a `pipeline` object, a `stage` object (name, position, type open/won/lost, required
  fields) and a staged record (`stage`, `pipeline`, read-only `status`, `closedAt`, `lostReason`,
  `owner`, the `stages` behaviour with `closedDate`, `status`, `requiredByType: { lost:
  ["lostReason"] }` and `defaultGroupSetting`, a board view grouped by stage, an "open" view and a
  "mine" view). Stage 82 step 3 (the Pipelines pack, not built) is specified as a third copy:
  "Pipelines takes Deals' model ... and puts a person on the card."
- **Held** (something a person holds for a period). `memberships.membership`,
  `memberships.pass` and `courses.enrolment` each have a holder (`person` on a membership,
  `holder` on an enrolment), what is held (a plan, a pass type, a course or bundle), `from` and an
  end, a status with states, a reason it was given or ended, and record tabs on the person and on
  what is held. All three are logs (stage 86's table) made by buying or by "Give a …" on the
  person.
- **Scheduled** (a booked time staff work). `bookings.class` and `bookings.appointment` (one
  person, `staffed` on the record itself, `occupies` its room) and `jobs.visit` (a crew: each place
  a shift, `staffed` with `timesFrom`) each have a start, an end, a time zone, a kind (class type,
  service, visit type), a state with cancelling, and the calendar view.
- **Parties** (people on a record, each with a role). Only `deals.participant` (a deal, a person,
  a role: decision maker, champion, influencer, user, other). The trades brief needs agency,
  property manager, landlord and tenant on a job; the insurance and law drafts need the same on a
  claim and a matter.

## Decided by the owner (2026-12-03)

ADR [1140](../adr/1140-archetypes-shapes-an-object-spreads.md) and ADR
[1141](../adr/1141-parties-a-core-record-on-any-object.md) are the record. In short:

1. **Four first: staged, held, scheduled and parties.** Staged, held and parties as recommended;
   he added scheduled (a booked time staff work: a class, an appointment, a visit), which the
   recommendation had left out as mostly two behaviours already.
2. **Parties are core**: one parties record across the platform, and an object declares which roles
   it has, as notes, files and tasks are core. Deals' participants move onto it.
3. **One version, with a snapshot test.** Every object's expanded manifest is committed, so an
   archetype change shows the exact diff for each object in review. No archetype versions.
4. **Only add.** An object adds fields, states and tabs; the archetype's own parts stay as they
   are, and words change through the glossary.

The coordinator's rule for this round, from the owner's setting insurance and law aside: an
archetype is extracted only where two real, agreed examples exist; a shape resting only on the
insurance or law drafts is provisional and not a build step.

## The design

### What an archetype is

```ts
// packages/sdk/src/archetypes/held.ts
export function held(opts: HeldOptions): ArchetypePart { … }

// a pack
objects: {
  membership: adopt(archetypes.held({ of: "memberships.plan", holder: "person" }), {
    label: "Membership",
    fields: { uses: { type: "number", label: "Classes per period", readOnly: true } },
    allowance: { … },
  }),
}
```

- **An archetype** is a function in `packages/sdk/src/archetypes/<name>.ts`, exported from
  `@composable-os/sdk` as `archetypes.<name>`. It returns an `ArchetypePart`: fields, behaviours
  (as their declarations), record tabs, views, the object role and the screen binding, and, where
  the shape needs them, the set-up objects that go with it (a staged object's pipeline and stage).
  Its options are the few things that differ by domain (what is held, which relation is the
  customer); everything else is fixed.
- **`adopt(part, own)`** merges the object's own parts onto the archetype's. It only adds: new
  fields, more states and moves, more record tabs and views. Naming one of the archetype's fields,
  states or behaviours' settings again is refused by name at `validateManifest`, as an addition
  that removes is refused for a product (ADR 1002 decision 4). Words are the product's (stage 86
  Part H): a "Tenant" or a "Member" is a word, not an override.
- **The mark.** `ObjectSpec` gains `archetype?: { name: string; fields?: Record<string, string> }`,
  set by `adopt`, and `ObjectInfo` carries it, so the docs, the model-facing description of
  `schema.objects` and cross-shape features know an object is held or staged and which of its
  fields plays each part.
- **Existing names stay.** An object already holding data adopts an archetype without a field
  renamed: `fields` in the mark says which of its fields plays the archetype's part (a membership's
  `person` is the holder). New objects use the archetype's names. No data moves for adopting.
- **One version, snapshot-tested.** Packs, products and the host ship from one repository, so an
  archetype has no versions. Every pack object's expanded manifest is committed as a snapshot
  (`products/test/__snapshots__/expanded-objects.json`, not `packs/test/` as first written: every
  folder under `packs/` is a pack to the release); changing an archetype changes the snapshot of
  every object that took it, and the PR shows each diff. A change that removes or renames a field
  an installed object has is refused as the same change in a pack would be (the reconciler's
  rule, unchanged).
- **Not a tier.** Archetypes are in the SDK, below packs; any pack, general or domain, may use any
  archetype (stage 78's tier rule is about packs requiring packs and is untouched).

### Staged

`archetypes.staged({ object, noun, defaultPipeline, lostReasons, requirable })` returns (as built
in step 2; `object` is the staged object's `<pack>.<object>`, and the customer and organisation
stay the object's own fields, as each pack words and indexes them differently):

- set-up objects `pipeline` (name, position, description) and `stage` (name, position, type
  open/won/lost, required fields, the pipeline), both role `setup`;
- on the object: `stage`, `pipeline`, `status` (read-only), `closedAt` (read-only), `lostReason`,
  `owner`, the `stages` behaviour wired to them with `requiredByType: { lost: ["lostReason"] }`
  and a default-pipeline setting; role `work`, with a queue on open stages;
- views: a board by stage, open, mine;
- no seeds: a pipeline's stages are the product's setup (stage 91), not the archetype's or the
  pack's.

Adopted by Deals and Jobs with their expanded manifests unchanged (bar the mark). The Pipelines pack
(stage 82 step 3) is written on it.

### Held

`archetypes.held({ of, holder? })` returns:

- on the object: `holder` (a person), the relation to what is held (`of`), `from`, `until`, a
  status with states active, paused, ended (and the moves between them, which an object may add
  to), `reason`; role `log`; record tabs on the holder ("What they hold") and on what is held
  ("Who holds it");
- the person page's "What they hold" section lists every held object's records through the mark,
  in one place, instead of one tab per pack.

Adopted by `memberships.membership`, `memberships.pass` and `courses.enrolment` with their
expanded manifests unchanged except the tabs the person page now draws once.

### Scheduled

`archetypes.scheduled({ object, type, staff, room?, zoneRequired?, personApproves?, noun?, fields?,
states? })` returns (as built in step 4; ADR 1140, amended 2026-12-04):

- on the object: `title`, `starts`, `ends`, `zone` (required when `zoneRequired`), and `type`, a
  required relation to the object's set-up kind (a class type, a service, a visit type), as a
  shift needs a kind: `type` is its full name (`"<pack>.<object>"`) or `{ to, label? }`, the
  field called "Type" when no label is given, on the record and on a crew place alike; a call
  with no kind is refused by name; its list's calendar on `starts` and `ends`;
- a state, in one of two ways. A new object takes the archetype's: scheduled, done and cancelled,
  with why it was cancelled, the moves from scheduled to done and to cancelled, and states and
  moves it may add. An object already holding data gives a states map instead (`states:
  { booked: "scheduled", pending: "scheduled", attended: "done", no_show: "done", cancelled:
  "cancelled", … }`, every one of its own states onto the archetype's state it plays, several
  sharing one, and every one of the archetype's played; a crew place follows each state playing
  cancelled) and keeps its own state
  field and machine, as who may cancel, and when, differ by domain; the mark carries the map to
  `schema.objects`, so a feature reads a cancelled appointment and a cancelled visit alike;
- staff, as one of two forms the code already has: `staff: { one: "<relation>" }` (a person on the
  record itself, its `staffed` shift on the record's times and kind) or `staff: { crew: "<child
  object>", tools? }` (a crew: each place a child record the archetype gives with the pack through
  `adoptAlongside`, a shift at the record's time copied by the host with `timesFrom`, cancelled
  with it by `states.follows`, one place a person; ADRs 0621, 0751, 0507). The host refuses anyone
  on two overlapping shifts, so a crew member is never booked in two places at once, with no rule
  of the pack's own;
- `occupies` on the room when `room` is given (ADR 0765);
- `personApproves`: its times, kind and crew wait for a person when an AI changes them (ADR 0626);
- views: a calendar of its records by week, opening on today (not by person);
- no role: the object's role (`scheduled`) is set in step 6, once stage 86 step 1 has roles.

Adopted, each with a field map and a states map, by `bookings.class` (`staff.one` its
`staffMember`, with a room; `startsAt` is its `starts`; its states named as the archetype's),
`bookings.appointment` (`staff.one` its `staffMember`, with a room; all eleven of its states
mapped: booked, held while paying and not paid yet are scheduled, attended and no-show done, the
rest, moved and expired among them, cancelled; its own moves and booking windows) and `jobs.visit`
(a crew of places, `assignment`, which the archetype gives whole, words and all; booked, on the
way and on site are scheduled, done and missed done, cancelled cancelled; its own states and moves,
which it keeps and adds nothing to the archetype's). Their expanded manifests are unchanged bar the
mark. The trades route planner's run (the brief's gap) is the first new object expected to use it.

### Parties

A core record `core_party` (the record it is on, a person or an organisation, a role,
a note), migration 1830. An object declares `parties: { roles: [{ value, label }] }`; the host
offers `party.add`, `party.remove` and `party.list` on any object that declares it, with the
object's own permission; the record page shows People on it, the person page shows "On these
records" across every object, erase and merge carry it. Deals' participants move onto it by a pack
data step (dry run first, counted, a test that every participant survives), and `deals.participant`
is retired. Jobs declares agency, property manager, landlord and tenant (the trades brief).
Parties are core, not an archetype, because they are read across objects: the person page, a
conflict search (the law draft) and, later, a party's own reach to a record (a tenant seeing a
visit's time) all read one record. A party's reach as a customer is not in this stage: opening an
operation to customers is a reviewed change (ADR 0402) for the stage that needs it.

### Provisional: not built in this stage

These rest on the insurance and law drafts, which the owner has not agreed. They are written down so
the next agreed brief can test them, not built:

- **Engagement**: staged + parties + lines + time + billable, for a job, a matter, a claim. Jobs is
  the only real one; extract when a second engagement pack's brief is agreed.
- **Lines**: Jobs' estimate, variation, material and labour lines, and a matter's disbursements.
- **A policy as held**: held without being sold through the host, with periods and renewals.

## Out of scope

- A base table, a parent pack, or anything resolved at run time (ADR 0980 decision 3).
- What a screen binding contains (approach 2's amendment to stage 86); an archetype only names one.
- Process gates and clocks on a staged record (stage 90).
- A product's pipelines and their stages (stage 91's setup).

## Acceptance criteria

**Step 1, the mechanism.**
1. `packages/sdk/src/archetypes/` exports `adopt` and the `ArchetypePart` type; `ObjectSpec` and
   `ObjectInfo` carry the `archetype` mark.
2. `adopt` refuses, by name, an object part that names an archetype's field, state or behaviour
   setting again (a test per kind), and accepts additions.
3. A field map lets an object name which of its fields plays an archetype's part; a test adopts a
   fixture archetype onto an object with other field names and the expanded manifest equals the
   hand-written one.
4. The expanded-objects snapshot covers every shipped pack object and fails on any change until it
   is updated.
5. The `write-extension` skill says when to take an archetype and how to add to it.

**Step 2, staged.**
1. `archetypes.staged` exists; Deals and Jobs adopt it; their expanded manifests differ from the
   snapshot only by the mark and the listed label/description changes (the PR shows the snapshot
   diff). *Amended 2026-12-03 (coordinator, at the build): the two packs worded four parts
   differently; the archetype words each once (a `noun` option fills in the record's name), so
   Deals' closed date reads "Closed" (was "Won/lost date"), its stage's required fields "Required
   to enter" / "What a deal must have to enter this stage.", and both packs' stage field "Defaults
   to the pipeline's first stage. What a stage requires applies on entering it." Per-domain words
   are the product's (stage 86 Part H, stage 91), not an archetype option.*
2. The Jobs pack seeds no pipeline once stage 91 moves the Trades and Projects pipelines into the
   product; until then the seed stays in the pack.

**Step 3, held.**
1. `archetypes.held` exists; membership, pass and enrolment adopt it with field maps; their
   expanded manifests differ only by the mark and the person-page tab.
2. The person page's "What they hold" lists a person's held records from every held object (an
   e2e test with a membership, a pass and an enrolment).

**Step 4, scheduled.**
1. `archetypes.scheduled` exists with `staff.one` and `staff.crew`; `bookings.class`,
   `bookings.appointment` and `jobs.visit` adopt it with field maps (and, keeping their own state
   machines, states maps; amended 2026-12-04, ADR 1140); their expanded manifests differ only by
   the mark.
2. A fixture object made only from `archetypes.scheduled({ staff: { crew: … } })` refuses a crew
   member booked in two places at once (the `staffed` rule, a test), with no rule of its own.

**Step 5, parties.**
1. Migration 1830 adds `core_party` (record kind and id, person or organisation, role, note,
   who added it); erase and merge carry it (tests), and the Trash keeps it with its record.
2. `ObjectSpec.parties: { roles }` is checked by `validateManifest` (roles named, unique); `party.add`,
   `party.remove` and `party.list` run on any object that declares it, with that object's read and
   update permissions, and refuse a role the object does not declare (tests).
3. The record page shows its parties; the person page shows "On these records" across objects.
   *Split out (owner, 2026-12-04): built as its own screens item, issue #720, after a mockup round;
   step 5 builds criteria 1, 2 and 4.*
4. Deals' participants are carried over by a pack data step (dry run counted first; a test that
   every participant's deal, person and role survive) and `deals.participant` is retired; Jobs
   declares agency, property manager, landlord and tenant.

**Step 6, roles and bindings.**
1. Each archetype sets its object role (staged `work`, held `log`, scheduled `scheduled`) and names
   its default screen binding in the shape approach 2 settles; the expanded-objects snapshot shows
   the change for every adopting object.

## Dependencies

- **Stage 86 step 1** (roles): an archetype sets the role once `role` exists; before it, the
  archetype leaves it out and steps 1 to 3 do not wait.
- **Approach 2's binding** (stage 86, amended): an archetype names its default binding once the
  binding shape exists (step 6).
- **Stage 82 step 3** (the Pipelines pack): built on `staged` if step 2 is merged first; if not,
  it adopts `staged` in step 2.
- **Stage 91** (the product's setup): moves the seeded pipelines out of Jobs; step 2 does not wait.
- **Stage 90** (process): gates and clocks attach to a staged record; nothing here waits for it.

## Migrations and numbers

Block **CW** in [`parallel-work.md`](../parallel-work.md): migrations 1830 to 1849, ADRs 1140 to
1149. ADR **1140** (archetypes) and ADR **1141** (parties, a core record) are written. Migration
**1830** is step 5's (`core_party`).

## Suggested build order

| # | Step | Where |
| --- | --- | --- |
| 1 | The mechanism: `adopt`, the mark, field maps, the snapshot, the skill | sdk, packs' tests, skills |
| 2 | Staged, adopted by Deals and Jobs | sdk, deals, jobs |
| 3 | Held, adopted by Memberships and Courses; the person page's "What they hold" | sdk, memberships, courses, app |
| 4 | Scheduled, adopted by Bookings and Jobs | sdk, bookings, jobs |
| 5 | Parties, a core record; Deals moved onto it; Jobs' roles | core, db, sdk, deals, jobs, app |
| 6 | Roles and bindings named by each archetype | sdk |

Steps 2, 3 and 4 may run at once after step 1. Step 5 needs only the spec, and may run alongside.

## Status

Spec agreed (owner, 2026-12-03). Each build step changes its own line here (CONTRIBUTING.md, Working in
parallel).

- **Step 1** — built — PR #675 — The mechanism: `adopt` (only adds; refuses a field, state,
  move or behaviour setting named again, by name), `defineArchetype` with field maps, `own.order`,
  the mark through to `schema.objects`, the expanded-objects snapshot
  (`products/test/expanded-objects.test.ts`), the skill; no migration, no ADR

- **Step 2** — built — PR #680 — `archetypes.staged` (the record's pipeline, stage, status,
  closedAt, lostReason and owner wired to `stages`; the `pipeline` and `stage` set-up objects, the
  default-pipeline setting, and the offered views board, open and mine) and `adoptAlongside`
  (set-up objects, offered views and record tabs, settings, only adding) with `alongside` on
  `defineArchetype`; Deals and Jobs adopt it, their snapshot diff the mark and the four agreed
  words; Jobs keeps its seeds until stage 91; no migration, no ADR

- **Step 3** — not built — needs: step 1 — Held, adopted by Memberships and Courses; "What they
  hold" on the person page

- **Step 4** — built — PR #724 — `archetypes.scheduled` (title, starts, ends, zone, its kind,
  the calendar; `staff.one` its person's shift, `staff.crew` a crew of places given with the
  pack, each a shift at its time cancelled with it, its words given; `occupies` a room) and a
  states map (an object holding data keeps its own state machine and maps every one of its states
  onto scheduled, done or cancelled, several sharing one; the mark and `schema.objects` carry it); class, appointment and visit (with its crew places) adopt it,
  their snapshot diff the mark only; ADR 1140 amended, no migration

- **Step 5** — built — PR #726 — Parties, a core record: `core_party` (migration 1830),
  `parties: { roles }` checked by `validateManifest`, `party.add`, `party.remove` and `party.list`
  granted by the object, erase, merge and the Trash; Deals' participants carried by the pack data
  step `parties.carry` (counted by the dry run first) and `deals.participant` retired, Leads'
  convert adding a party; Jobs' four roles; the parties capability overview; ADR 1141 amended
  (criterion 3, the screens, split out to issue #720, owner 2026-12-04)

- **Step 6** — not built — needs: step 2, step 3, step 4, stage 86 step 1 — Roles and screen
  bindings named by each archetype

## Decided by this spec (open to override)

- **Where:** `packages/sdk/src/archetypes/`, exported from `@composable-os/sdk` as `archetypes`.
- **No data moves to adopt:** an existing object maps its own field names to the archetype's parts.
- **Adoption is proved by the snapshot:** each adopting PR shows only the mark (and, for held, the
  person-page tab) changing.
- **No seeds in an archetype:** pipelines, stages and set-up records are the product's (stage 91).
- **Roles come from the archetype** once stage 86 step 1 is in (step 6).
- **A party's customer reach** is left to the stage that needs it (ADR 0402).

## Questions for the owner

Answered on 2026-12-03 (above). None open.
