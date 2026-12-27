---
name: write-extension
description: Write a new Composable OS extension from a request, the way Deals is written - choosing an id, objects, fields and formulas, relations to base records and other extensions' objects, permissions, indexes, seeds, views, record tabs and panels, the place each list is suggested for, settings and behaviours (stages, states). Use when asked for a new extension, a new kind of record, or new fields on people, organisations or another extension's objects. For tools, automations and dashboards, continue with add-automations-tools-dashboards.
---

# Write an extension

Describes extension contract version 1 (`CONTRACT_VERSION` in `packages/sdk/src/contract.ts`).

## When to use it

Someone asks for a new kind of record (renewals, tickets, assets), or for fields on people,
organisations, tasks, activities or another extension's objects. This skill covers the data and
how it is shown. Tools, automations and dashboards are in `add-automations-tools-dashboards`;
do this skill first, then that one.

Inside a deployment, a business's builder writes its own extensions from a short form of this skill
and the next (`BUILDER_EXTENSION_GUIDE` in `packages/core/src/build/tools.ts`, stage 87 step 3).
A change here that alters how an extension should be written changes that guide too.

It is for a shipped extension in a checkout of the Composable OS repository, a pack
(`packs/<id>/`). A runtime extension written over MCP uses the same contract and the MCP
server's own instructions (`packages/sdk/README.md`, "Writing one over MCP").

## The steps

Read these before writing. They are the source of truth; this skill only gives the order.

- `packages/sdk/README.md`: the contract table, object behaviour, field types, the formula language.
- `packages/sdk/src/contract.ts`: `ExtensionSpec`, `ObjectSpec`, `FieldSpec`, `StagesSpec`,
  `ViewSpec`, `RecordViewSpec`, `SettingSpec`, `PermissionsSpec`. `field-types.ts` lists the field
  types.
- `packs/deals/index.ts`: the worked example. `packs/lifecycle/index.ts` is the smallest
  one (fields on person, a view). `packs/leads/index.ts` builds on another extension.

1. **Look at what exists.** Read the other extensions' `index.ts`, and `docs/overview.md` where
   there is one. If one already models the request (Deals seeds a Renewals pipeline), extend it
   with fields or say why it does not fit, before adding a new object.
2. **Choose the id.** 2 to 30 lowercase letters or digits, starting with a letter; usually the
   plural of the main record (`deals`, `leads`, `renewals`). The directory is `packs/<id>/`
   and its name must equal the id. An object may not take a core name (`person`, `task`, ...).
3. **Create the package.** Copy `package.json`, `tsconfig.json` and `vitest.config.ts` from
   `packs/lifecycle/`, rename the package `@composable-os/pack-<id>`, then run `pnpm install`.
   Add the id to `packs` in the hosted product's definition (`hosts/composable/host.ts`), or to
   `HOSTED_PACKS_LEFT_OUT` there with the reason it is left out:
   `scripts/release/test/hosted-product.test.ts` fails on a pack in neither. A host's `packs` are
   what a client with no product is offered; a pack the CRM host should offer goes in the `packs`
   of `hosts/crm/host.ts` too. Every release carries every pack in `packs/` (stage 81, ADR
   1002); what a business runs is its product's. A product (`products/<id>/product.ts`) that should run it lists it in its
   `packs` (and in its `packs` in `products/released.json`), and must list it if its menu names
   it (step 8); each client of that product installs it at its next request. A client whose
   product does not list it gets it only as an addition (`COS_ADDITIONS`). Keep `composableOs.optional: true` in `package.json` unless the
   request says everyone gets it: an optional extension does nothing until an admin installs it,
   so say that when you report the work.
   **Declare its tier** in `defineExtension`: `tier: "general"` when a business of a different
   kind would install it unchanged (words do not decide it, its objects and rules do), else
   `tier: "domain"` (Programs, a gym's training, is the one today; ADR 0980). A
   general pack never requires a domain pack, nor names a domain pack's object outside a part that
   needs it: `cos ext check` and the install refuse both, naming the two packs.
   **A word that depends on the kind of business is a term** (ADR 1400): in a general pack's
   labels write `{term:customer}`, `{term:customers}` or `{Term:staffmember}` (the terms are
   `business`, `customer`, `staffmember`, `class`, `session`, `pass`) where a gym would say
   "member" or "coach". The host fills it with the product's word when the label is read. A
   reference to no term fails `cos ext check`. Descriptions written for the model use the plain
   neutral word ("customer", "staff member"), never a reference.
4. **Declare the objects** in `index.ts` with `defineExtension`. For each: `label`, `plural`,
   `icon`, `titleField`, `description`, `fields`. Use the field type that says what the value is
   (`currency`, `date`, `user`, `select` with options), not `text` for everything. A value the
   business names and reuses (where an item is, a lead's source) is a `select` with
   `editableOptions: true`, a pick-or-add list, which may declare no options when they differ for
   every business (Equipment: `objects.item.fields.location`). A `formula`
   reads only the same record's fields (and, on a `publishable` object, `publishedAt` and
   `publishedVersion`: a date from the last publish, ADR 0706). See Deals:
   `objects.deal.fields`, `weightedValue`.
   `ObjectSpec` has more than the examples use; read it for `owner` (the record's user field),
   `titleDefault` (a title taken from a relation) and `requireOneOf` (Leads uses all three), and
   `differ` (two fields that may not hold the same value: Programs' `type` and `secondType`).
   A number a person or a device records has bounds: `min`, `max` and `step` on a `number`,
   `currency` or `percent` field (an RPE `{ min: 1, max: 10, step: 0.5 }`, a count `{ min: 0,
   step: 1 }`); the host refuses a value outside them for every actor. Never bound it only in a
   tool's input.
   Something whole and nested that is edited, versioned or copied as one (a program's layout of
   weeks, sessions and items) is one **`document`** field with a `schema`, not records per level:
   `{ type: "document", schema: { root, defs? }, maxBytes?, paths? }` (`DocumentSchema` in
   `packages/sdk/src/document.ts`, ADR 0445). The host refuses a value that breaks it, with the
   path of the fault, for every actor. Give every list a `max`; use `union` with a tag for "one of
   these shapes", `ref` for a record id the host checks exists, `private` (or `{ unless:
   "<boolean key>" }`) on an object customers must not read, and `paths` for values a list,
   filter or dashboard needs as columns. See Programs: `packs/programs/layout.ts`. What people
   record (one row per set) stays records.
   A rule about the document's content that its schema cannot say (it depends on another field of
   the record, or holds only when the record is published) is a **`rules`** entry on the field,
   checked by the host (ADR 1340), never a check in a tool or a screen alone: `{ key, at: "<a def of
   the schema>", absent: "<key>" | notEmpty: "<list key>", when?: { field: "<select>", in: [...] },
   on: "write" | "publish", message }`. Programs' `LAYOUT_RULES`: a class program's set has no
   `load` (on write, when `kind` is class), and a block's `items` are not empty (at publish). A
   `ref` the record it names must not be deleted while a live working copy names it declares
   `refuseDelete: true` (a live record's current published version holds it too, and so does a
   version the records `publishable.pinnedBy` names still run: Programs' assignments, by
   `program`, `programVersion` and a live `state`); the object it names may declare `replacedBy: "<a relation to itself>"`,
   which your code sets before the delete, so a restored version that names the deleted record
   names its replacement (Programs' phase).

   **Take an archetype when the object has a familiar shape** (ADR 1140, stage 89). An archetype
   is an SDK function returning the parts of an object of one shape, already right: its fields,
   behaviours, and what goes with them. Each is `archetypes.<name>` from `@composable-os/sdk`;
   `packages/sdk/src/archetypes/list.ts` lists the ones built: staged (a record moving through
   pipelines of stages an admin edits: a deal, a job, a card) and scheduled (a booked time staff work: a
   class, an appointment, a visit). Stage 89 builds held (something a person holds for a period:
   a membership, a pass, an enrolment) next.
   - Take one when the object *is* that shape, so features written once against the shape (the
     person page's "What they hold", a board by stage) work for it. Don't take one for a few of
     its fields; write those by hand.
   - Write `adopt(archetypes.held({ of: "<id>.<object>" }), { label, plural, titleField, fields:
     { … } })` and add only what is the object's own: new fields, more states
     (`states: { add: [{ value, label }], moves: [ … ] }`) and settings the archetype left out.
     `adopt` refuses, by name, a field, state, move or behaviour setting the archetype already
     has: the archetype's parts stay as they are. Words (a "Tenant", a "Member") are the
     product's glossary, never a changed label; only an archetype's own option renames a part
     (staged's `words`).
   - What goes with the object (a staged record's pipeline and stage, the views it offers, the
     settings its behaviours read) comes from `adoptAlongside(part, own)`: spread its `objects`,
     `views`, `recordTabs` and `settings` into the manifest. Give each set-up object its words
     (`objects: { stage: { label: "Stage", plural: "Stages", description, place } }`) and any
     seeds; take an offered view under your own key with your columns
     (`views: { board: { key: "ordersBoard", label: "Board", cardFields: [ … ] } }`); leave out a
     view you don't want. `packs/deals/index.ts` is the example.
   - Staged: `lostReasons`, `defaultPipeline` and `requirable` may each be left out when the board has
     no use for them (`packs/pipelines/index.ts`), and `words` and `stageObject` give a board its own
     names. A shipped object with a `stages` key written by hand fails
     `products/test/staged-objects.test.ts` (ADR 1920).
   - A new object uses the archetype's field names. An object that already holds data keeps its
     own: map them in the archetype's options (`fields: { holder: "person" }`) and keep the field
     order it had with `order: [ … ]`, so no data moves and nothing on screen changes.
   - An object that already holds data and has its own states (who may cancel, and when)
     keeps them with a states map: `states: { booked: "scheduled", attended: "done", cancelled:
     "cancelled", … }` maps every one of its own states onto the archetype's state it plays;
     several may play one (an appointment's booked, pending and unpaid are each scheduled), and
     every one of the archetype's is played. A state left out is refused, unless it is named as
     the archetype's state and no other plays it. The
     object then declares its own state field and `states`, and names its live states in the
     behaviours the archetype wired (`staffed: { live: [ … ] }`); `adopt` refuses a map naming a
     state the object does not have, and the mark carries the map. `validateManifest` checks a
     mark's map only for what it names (each key a state of the object, each value one of the
     archetype's); covering every state is `adopt`'s check, when the pack is loaded.
   - Scheduled: `archetypes.scheduled({ object: "<id>.<object>", type: { to: "<id>.<kind>",
     label? }, staff: { one: "<the object's person field>" } | { crew: "<child object>", tools },
     room: "<its room relation>" })`; `type` may be just `"<id>.<kind>"`, and without a label its
     field is "Type". A record always has a kind (a shift needs one). With `one`, the record is its person's shift; with `crew`,
     `adoptAlongside` gives the child object, each record a crew member's place at the record's
     time, so the host refuses anyone booked in two places at once. `packs/bookings/index.ts`
     (class, appointment) and `packs/jobs/index.ts` (visit) are the examples.
   - When the object needs to differ in a part the archetype gives, don't adopt it: write the
     object by hand. The exception is an object with `stages`, which always takes staged: if its
     options can't say what the object needs, add an option to the archetype (ADR 1920).
   - Every shipped object's expanded manifest is in `products/test/__snapshots__/expanded-objects.json`.
     Adding or changing an object changes it: run `pnpm --filter @composable-os/products exec
     vitest run test/expanded-objects.test.ts -u` and commit the diff, which shows reviewers
     exactly what the object (and, for an archetype change, every object that took it) became.
5. **Relate records.** `{ type: "relation", to: "organisation" }` for a base record,
   `to: "<id>.<object>"` for your own, `to: "deals.deal"` for another extension's. To add fields
   to an object you do not own, use top-level `fields: { organisation: { ... } }` or
   `fields: { "deals.deal": { ... } }`; never edit the other extension. There is no `dependsOn`
   key: naming another extension's object is the dependency, and that extension must be installed
   first. See Leads: `fields["deals.deal"]`, and `@composable-os/pack-deals` in its
   `devDependencies` for tests.

   **People on a record in a role are parties, not an object of yours** (ADR 1141). When a record
   has people on it besides its customer (a job's tenant and landlord, a deal's decision maker,
   a matter's other side), declare the roles on the object:
   `parties: { roles: [{ value: "tenant", label: "Tenant" }, …] }` (values camelCase and unique).
   Don't write a "participant" object with a role and a relation to person: parties are one core
   record the person page and cross-object searches read, with `party.add`, `party.remove` and
   `party.list` on any object that declares roles, granted by that object (`permissions.write`
   to add or remove, as `record.*` is). To move an existing participant-like object onto parties,
   retire it from the manifest and name it in `parties.carry: { from, record, person (or
   organisation), role, note? }`: the upgrade that hides it carries its live records once, and
   `extension.check` counts them first. See Deals.
6. **Declare permissions**, the least that works. Your own objects need none. `read` and `write`
   name other objects, `operations` names operations exactly, and any of them needs `"ops"` in
   `modules`. Views, tabs and panels over other objects need no permission; only code does.
   Never list `record.*`, `my.*` or `state.resolve` in `operations`: they are granted by object,
   and a listed one reaches every object (so are `party.*` calls naming a record's object). A field or setting only a person should change (a
   gym's booking rules) is `personApproves: true`: anyone else's write of it waits for a person's
   approval (not a tool's `humanOnly`, which refuses everyone else). A
   customer field set only when the record is made (a booking's class) goes in
   `customer.createOnly` (ADR 0507). A record its customer may take back (a logged set ticked by
   mistake) declares `customer.delete: true`, and the tool puts it in the Trash with `my.delete`
   (ADR 0414, amended); without it a customer deletes nothing. When it was made is the record's
   own `createdAt`: list it in `customer.read`, never add a field that copies it (ADR 0862). A
   field the customer's tool sets once and nobody changes after (what a report says) stays
   read-only and goes in the tool's `customerFields`: the tool sets it when it makes the record.
7. **Add indexes and seeds.** One index for each field a list filters or sorts by. `seed` for
   set-up records people will then edit (Deals: `objects.pipeline.seed`, `objects.stage.seed`).
8. **Show it.** `place: { key, order }` suggests the place the object's list goes in (ADR 1000):
   a neutral key packs share, never a section named for your extension and never a word of one
   kind of business. Use one in use when it fits (`people`, `sales`, `payments`, `bookings`,
   `courses`, `events`, `shop`, `team`, `equipment`, `website`); a new key is one camelCase word.
   With no `place` the object is in no menu, reached by links and search only: right for records
   that are only ever seen on another record's page (Deals' participants). Set-up records are
   `navigation: "settings"`, with the `place` their list sits under in Settings. `settingsPlace`
   names the place your `settings` are about. `nav`, `navigation: "main"` and `navigationOrder`
   are refused. Where a place sits is the product's **menu** (`menu` in `products/<id>/product.ts`,
   `docs/guides/products.md`): for a pack a product lists, add each new screen and list to that
   menu (or its `menu.leaves`) in the same change, or the products' check (`checkProduct`,
   `products/src/check.ts`) fails. Then `owner`; `views` for saved lists and boards; `recordTabs` and `recordPanels` to show your
   records on another record's page: each record tab (and a record screen's `record`) names the
   `tab` it is a section of, a key packs share (U26, ADR 1000). On a person, join `overview`,
   `sales`, `bookings`, `training`, `payments`, `messages` or `paperwork` (`RECORD_TAB_KEYS`); bring
   a new key only for a new question about the record, and a product's menu must then place it. `label` is the
   section's heading inside the tab. A table tab may say `link: true` to offer "Link a <record>",
   setting one of your object's existing records' single `relation` to the page's record (a
   variant's usual supplier); never on a relation that owns its records (a deal's participants).
   An object whose page answers a few questions of its own lays it out with `recordPage: { tabs:
   [{ key, label?, holds?: { fields?, timeline?, history? } }], badge?, list? }` (ADR 1880): the
   tabs in order, the heading each of the host's own sections takes in one, the field shown beside
   the record's name, and your screen its link back opens. See Jobs' `job`.
   A panel with a `tab` is a section of that tab, not a card; `settings` for what an admin chooses. See Deals from
   `views:` down. The host renders all of it. Nothing of the machinery may show (U14,
   `docs/ui-rules.md`): a number of minutes after midnight declares `format: "timeOfDay"` (so does a
   text holding `HH:MM`, such as a recurring rule's `time`: picked as a time, checked by the host), a
   weekday number `format: "weekday"`, an upper bound of the day `format: "timeOfDayEnd"` (with
   `min: 1`), an order's id `format: "order"`, another record's id `format: "record"` with
   `refersTo`, a reason code the host writes `format: "reason"`, a url people are sent to `format: "web"` (only
   http or https is taken); a value with a known set is never
  plain text: a country is a `country` field, a state or postcode of it a text field with
  `format: "region"` or `"postcode"` and `countryField` (ADR 0023, note of 2026-12-01); a street address is
  typed once: the text field for its first line takes `format: "address"` and `addressFields`
  naming the fields that hold its second line, city, region, postcode and country (ADR 1690), and
  the app draws them as the one address field with suggestions; a datetime of an object with two
   or more `timezone` fields names its zone with `zoneField` (ADR 0460, note of 2026-12-08); a name kept beside a user or
   relation field is `snapshotOf: "<that field>"`; a number the host gives each record is a read-only
   text field with `numbered: { prefix: "J-", from: 1001 }`, and an object another pack's screen may
   mention declares its `brief` (ADR 1870); a key, hash or id the host keeps for itself is
   `internal: true` (the generic pages never show it). Give every record a
   name: a `titleField` people read, with `titleDefault` (a related record's name) when it may be
   left empty, never a code. A document field's object gets a screen that edits it. Say how a
   person makes one by hand with `byHand` (ADR 1050): the job in their words ("Give a ticket",
   "New class type"), a line of `help` for them, and only the few `fields` they know then, with
   `narrow` when one field's choices depend on another and `set` for what says how it was made.
   Never the state, a field the host or a move fills, or a code. An object made only by the host
   or a tool declares none and has no New button. When a tool must make it (it spends, holds or
   checks who is free), back the form with it: `tool: { name, input, made }` (ADR 1052). A record on
   chosen weekdays at a time asks them as rows, one per time, with `times: { weekdays, time,
   length }`, and each row makes a record. A list
   shows only the view types its object declares (ADR 1051): `calendar: { date, end? }` for a
   record that is about a time (a class, an event, a shift), `board: true` on a select its records
   move through (a status, a stage; never a category), an `image` field for a gallery. A state or
   stage already makes a board.
9. **Add behaviours** the request needs (below).
10. **Write a first test**: `test/<id>.test.ts` with `createTestHost(extension)` and
   `expect(host.issues).toEqual([])` (Deals: `test/deals.test.ts`, first test).
11. **Check, fix, repeat** (last section), then run `pnpm lint`, `pnpm typecheck` and `pnpm test`
    at the repository root: a shipped extension is part of the runner's bundle and its tests.

### Behaviours

A behaviour is a rule the host enforces for every actor (UI, MCP, imports, other extensions). An
extension declares it; it never implements it. Each behaviour the platform has is listed here.

- **`stages`** on an object: records move through ordered stages of type open, won or lost,
  kept in a stage object of the same extension. The host enforces the fields a stage requires,
  keeps probability, status and the closed date, records stage history and posts moves on the
  timeline. Declare the stage object (a `select` with the options `open`, `won` and `lost`, a number for the
  order), a relation to it, then `stages: { field, stage: { type, order, ... } }`. See
  `StagesSpec` in `contract.ts`, the README's "Object behaviour", and Deals: `objects.stage` and
  `objects.deal.stages`. A smaller rule on one choice is `requires` on a select option
  (Leads: `status`).
- **`personRules`** on an object whose records book a Person: the host asks whether they may book
  before one is made (ADR 2060). `came: { state, ends }` names the state that says they came, and the
  host then keeps a visit for it (ADR 2290): never keep a second count of who came.
  `came.paid: { amount, at }` keeps the door shut for one with money still to pay. Shipped packs
  only. See `PersonRulesSpec` in `packages/sdk/src/person-rules.ts` and Bookings' `booking`.
- **`states`** on an object: a fixed state machine, for a lifecycle whose states you set in code
  (a request is submitted, approved or rejected) where `stages` is for ones admins edit. Declare
  a `select` field whose options are the states, then
  `states: { field, initial, moves: [{ from, to, by, requires?, final? }] }`. `by` lists who may
  make each move: `staff` (people, MCP clients, automations and extension code, yours included),
  `customer`, or `host` (only the platform; your tools cannot make it). The host refuses any
  move you did not declare, records state history (`rec_state_history`) and posts moves on the
  timeline when the field is tracked. An object has `stages` or `states`, not both. See
  `StatesSpec` in `states.ts` and the README's "Object behaviour". Do not guard a status field
  in a tool instead: a rule in a tool does not hold for the UI, MCP or an import. A move is made
  from a current read or not at all (ADR 0437): when two people may make the same move at once
  (checking a ticket in), the tool passes `from` to `record.update` and the host lets exactly one
  through; never read the state and then write it.
- **`capacity`** on an object: its records have a limited number of places that the host never
  gives out twice (ticket types, classes, slots). Declare a number field and
  `capacity: { places: "<field>" }`; add `pool: "<relation>"` to draw on a parent's places too (a
  ticket type within its event; the parent object must declare a capacity and no pool), and
  `show: "exact" | "low" | "availability"` (with `lowAt` for `low`) for what customers and the
  public are told. `showSetting: "<setting>"` lets the business choose (a select setting whose
  options are some of those three; `show` stands while it is empty, ADR 2140). Records get read-only `held`, `taken` and `available`, so don't declare fields
  with those names. Never count places in a tool: claims are made by the host in the write that
  needs them (an order). See `CapacitySpec` in `packages/sdk/src/capacity.ts` and ADR 0431.
- **`claims`** on an object with `states`: its records hold a place on the record a relation
  points to, by their state (a booking on its class). Declare
  `claims: { on: "<relation>", held?: [<states>], confirmed?: [<states>] }`; `on`'s object
  declares a `capacity`. Entering a held state holds a place, a confirmed state takes one,
  leaving both gives it back, in the write's batch, and the database refuses one past the places.
  No move may go from a confirmed state back to a held one; while a record holds a place its
  `on` cannot change (a move to another class is a new record) and it cannot go to Trash. Never
  count places or claim them in a tool. `unless: { field, allowed: { first: [<paths>], in:
  [<values>] } }` names a tick box that has a record hold no place (joining a class online),
  settled when it is made and allowed only where the first of the paths with a value holds one of
  `in` (ADR 2142). See `ClaimsSpec` in `packages/sdk/src/capacity.ts` and ADR 0501.
- **`gives`** on an object with a `customer` and `states`: a value its customer is given only while
  their record is in a `live` state and between two moments (a booked class's online link, ADR
  2141), `gives: { <key>: { value: [<paths>], live: [<states>], when?, opens, closes } }`. Your tool
  reads it with `my.given`; `capacity.get` says when it opens. The field it reads may be in no
  `public`, `signedIn`, `customer` or `customerVia` read, and never put it in a message or a tool's
  answer to anyone else. See Bookings: `objects.booking.gives`, and `GivesSpec` in
  `packages/sdk/src/gives.ts`.
- **`ages`** on what is for some ages, and **`agesOf`** on the record someone is on it by (a class
  type and its booking; ADR 2041): spread `ageFields()` into the first object's `fields` and declare
  `ages: AGES`; on the second, declare `agesOf: { person, of, on?, zone?, enter }`, with `of` the path
  to the first and `on` the moment whose day the age is counted on. The host refuses someone outside
  them, or with no date of birth held, for every caller. Never read or keep a date of birth in an
  extension: none is given to one. To let a person on the staff past, spread `anywayFields()`, name
  `anyway: "anywayRules"`, and take `anyway: anywaySchema` in your staff tool
  (it names the rules staff were shown; any other rule still refuses). See
  `packages/sdk/src/ages.ts` and `packages/sdk/src/anyway.ts`.
  Where a child may need an adult with them, use `AGES_ADULT` with `adultFields()` as well, spread
  `adultWithFields()` into the second object, and declare `agesOf.adult`: the fields for who comes, the
  states that count, what they are the same in (the class) and, where the adult may need a place,
  `as`, `copies` and `release`, so the host makes and gives back theirs with the child's. With gear
  (`bringOf`), spread `adultGearField()` and name it in `gear`: how the adult has each thing. Take
  `adult: adultInput` and `ticked: tickedInput` in every tool that books, write `adultValues(input)`,
  and give the refusal back with `adultRefusalOf(error)` so a screen can ask who is coming. Read what
  is asked before booking with `ages.adults`. Never make the adult's record yourself (ADRs 2270 to
  2272).
- **`needs`** on what somebody must have a level or a skill for first (ADR 2170): spread `needsField()`
  into its `fields`, declare `needs: NEEDS`, and put `needs.check` and `needs.choices` in `operations` when
  a tool or screen reads them. Where a record declares `agesOf`, the host asks it at the same moments, so
  declare `agesOf` on the booking and nothing more. In a tool, turn the refusal into an answer with
  `needsRefusalOf(error)`. Never check a level in a tool. **`needed`** on your own object makes its records
  something other packs can need. See `packages/sdk/src/needs.ts`.
- **`stock`** on a sellable object: its records are things counted on a shelf (a variant of an
  item), and the host keeps how many there are from a ledger nobody edits. Declare
  `stock: { reorderAt?: "<number field>", reorderQty?: "<number field>", show?, lowAt? }`; not
  beside a `capacity`, and with no `sellable.deposit`, `recurring` or `moves`. Records get
  read-only `onHand`, `held` and `available`, so don't declare fields with those names, and never
  write a count field of your own: an order's line holds and sells in its batch, and staff record
  opening stock and corrections with `stock.opening` and `stock.adjust`. A shipped pack only. See
  `StockSpec` in `packages/sdk/src/stock.ts` and ADR 0680. `stock.notify: "<ext>:<word>"` (a
  permission of one of your tools, with `reorderAt`) names who the host tells when a record falls
  to its reorder level, once per crossing; without it the admins are told. Never send that notice
  from a tool or an automation. The object must be sellable goods (`sellable.goods`), or moved
  by a `stockMoves`. A thing kept in several places (a part in a warehouse and in each van, ADR
  1387) declares `stock: { places: "<id>.<object>" }`, another object of yours whose records are
  the places; never on a sellable object. Then every movement names a place (`stock.opening` and
  `stock.adjust` take `place`, a live record's id), the host keeps a level for each record at
  each place and refuses a place going below nothing, `stock.get` answers each place's number,
  and `stock.levels { object, place }` answers what one place holds (add it to
  `permissions.operations`). Never keep a number for a place in a field. A pack's code cannot call
  `stock.opening` or `stock.adjust`: they are a person's. An extension's id cannot be `stock`
  (the host's permission namespace). See Stock: `packs/stockkeeping/index.ts`.
- **`stockMoves`** on an object whose records move stock (a receipt, a write-off, a count line):
  `stockMoves: { move: "add" | "remove" | "set", on: "<relation to a stock object>", quantity:
  "<number field>", when: "<state>", through?: "<relation to the record whose state it is>",
  kind?, unitCost?, note? }`. Entering `when` (a state no move leaves) writes the movement in that
  write's batch; with `through`, a count's `applied` moves all its lines at once (`set`: on hand
  becomes the number counted). Declare every move into `when` as `by: ["host"], tools: [...]`
  with the pack's `humanOnly` or `personApproves` tools carrying its stock permission, and never
  `create.in` the state (make the record, then move it through the tool): moving stock is a
  person's act, and an AI's waits for one. Never change stock from a tool otherwise: move the
  record. What moved stock cannot be edited afterwards. A shipped pack only. See
  `StockMovesSpec` and ADR 0681. When `on` names an object kept in several places, add
  `place: "<relation>"`: a relation to the places object on the record whose state it is (the
  `through` record when there is one, so a stocktake names its place once and each count line
  sets that place). A `set` then sets that place's level, not the total. At most 500 lines move
  in one batch. See Stock's `countline`.
- **`discount`** on an object whose records are money off (a promo code's discount, a member's
  price): `discount: { kind: "<select of percent, amount, price>", percent?, amount?, live:
  [<states>], automatic?: "<boolean>", code?: "<text>", codes?: { object, discount, word, uses?,
  active? }, who?, plans?, organisations?, tag?, objects?, records?, from?, until?, totalUses?,
  perPerson?, minSpend? }`, each a field of the object. The host works out the order's one deal
  when it prices it (the better of the code and any automatic discount) and keeps the limits in
  the order's batch; never compute a price or a discount in a tool or a block. Declare every move
  into a live state `by: ["host"], tools: [...]` (a person's tool) or `by: ["staff"]` with the
  state field `personApproves: true`, never `create.in` a live state; an AI's change to a live
  discount (any state but the initial one, paused and ended too), and any write of a promo code
  record by anyone but a person (your pack's tools included, unless the tool is `humanOnly` or
  `personApproves` with a permission), waits for a person; an approval of a call naming a
  discount shows its terms and is refused if they changed since (ADR 0699). Code words are kept folded, at least 6 characters, one per word (ADR 0940): show the
  host's refusal, never check a word in a tool. Generated single-use codes go on a codes object
  declared `hashed: true`: make them with `randomCodes`, write only `codeHash(code)` to `word`
  (the host refuses anything else), and give the codes to the person who made them once, in a
  `humanOnly` tool's answer under `redactResult` (ADR 0699); never store, log or notify them. Put
  a word a person chooses on the discount's own `code`, never a hashed object. Name what a
  discount covers in `objects` (a multi-select of `<pack>.<object>` values), not with relations to
  packs you do not require. See `DiscountSpec` in `packages/sdk/src/discount.ts`, ADRs 0693 and
  0699, and Offers: `packs/offers/index.ts`.
- **`unique`** on an object: `unique: [{ fields: [<up to 5 fields>], states?: [<states>] }]`, no
  two live records in those states share the fields (one active booking per Person per class).
  The database refuses the second, however many write at once (`conflict`, `rule: "unique"`).
  Add `fold: true` for a code people type (a tag on a sticker): the rule's fields are then text
  fields the host keeps trimmed, without invisible characters and in upper case on every write
  (and folds a list filter's value to match), so case and outer spaces never make a second one
  (ADR 0864). The stored and shown value becomes upper case: never fold a name or an address. Never check for a duplicate, or fold a value, in a tool instead.
  Add `whenEmpty: "<field>"` to count only records where that field is empty, when one object holds
  two kinds of record (Pipelines: one card per person, except a card kept for one record).
  See `UniqueSpec` in `packages/sdk/src/unique.ts` and ADR 0502.
- **Windows and staff-only rules** on `states`: a move's `window: { from?, until? }` and
  `staffOnly: "<boolean field>"`, and the same on `states.create` for every create, bind
  customers (staff and the host are not bound). A move only a person should make (voiding a pass)
  is `by: ["host"], tools: ["<tool>"]`: only the host and that tool make it, and the tool is
  `humanOnly` with a `permission` (ADR 0513). A record in a state that only such tools (or the
  host) leave is kept out of the Trash too: only those tools, or a person holding one of their
  permissions, put it there, never an AI (ADR 0863), so give a record that others should remove a
  way out of the state first. `states.holds: "<relation>"` (to another of your objects) makes such
  a record hold the one it points to as well: an open fault keeps its item out of the Trash but
  for whoever may triage it; the relation must be `readOnly` (the contract refuses it otherwise),
  and the host refuses re-pointing it while the record is guarded, your own code included. A field
  that must not change in some states declares `lockedIn: [<states>]` (ADR 0865): only your own
  tools and the host change it there; list every state for a value set once at create and then
  changed only by your tool (an item's tag, with a manager's `correctTag`). The test host holds the
  Trash rule, `holds` and `while` as the host does. A tool that
  corrects a record only while it is in one state writes `record.update { while: "<state>" }`. An end is `"<datetime field>"` or
  `{ at, daysBefore?, minutesBefore?, zone? }`, each a field of the record or
  `<relation>.<field>` (`klass.startsAt`), up to two relations away (`class.classType.lateMinutes`,
  every field on the way your own, including fields you add to another pack's object), or a
  number: "opens 7 local days before, closes 30 minutes before". A number may also be `{ field,
  setting }`: the field, else your extension's number setting of that name (a class type's own
  rule over the organisation's default, read in the write, never copied). `staffOnly` may list
  several booleans, a boolean formula among them (a class that is not scheduled).
  `states.requests: { cancel: ["cancelled", "late_cancelled"] }` lets a caller write `cancel`
  and the host pick the state by the clock, and a tool shows the member which first with
  `state.resolve { object, id, request }`; `states.create.in: { waiting: ["staff", "customer"] }`
  lists states a record may be created in besides `initial`, and who may (a customer never
  creates in any other). `states.create.closed: "<boolean path>"` closes creates to everyone but
  the host (a class that is cancelled). `states.follows: { relation, when: { <parent state>:
  <state> }, from }` moves your live records when the record they point to moves (a class
  cancelled cancels its bookings, in its batch; ADR 0507). The parent may be an object of an
  extension you `requires`, named in full; an object drawing places from a pool cannot follow it,
  and one call moves at most 80 records (ADR 0841). A request is resolved by the clock for
  every caller but a person. Never decide "late" or
  "too early" in a tool. See `StateMove` and `StatesSpec` in `packages/sdk/src/states.ts`, ADRs
  0503 and 0505, and Bookings: `packs/bookings/index.ts`.
- **`recurring`** on a series object: a rule in local time that makes records of another
  of your objects ahead (a timetable line makes its classes). Declare the rule's fields (a
  `multiSelect` of `mon`…`sun`, an `HH:MM` text field, a length in minutes, from and until
  dates, a `timezone`), then `recurring: { generates: "<object>", link: "<read-only relation on
  it back to the series>", rule: { weekdays?, time, length?, from, until?, zone?, unit?, every?,
  day?, month?, lengthDays? }, into: {
  starts, ends?, zone?, changed? }, copy?: { <generated field>: "<series field>" }, cancel:
  "<a state of the generated object with a host move into it>", ended?: { field, in },
  closures?: { object, from, until }, horizonDays?, horizonAtLeast?: { object, field },
  horizonSetting? }`
  (`horizonAtLeast`: a number field in days, a booking window, the horizon never falls short of;
  `horizonSetting`: your number setting, in days, that sets the horizon when it holds a value,
  Rostering's duty horizon). Without `unit` the rule is weekly. For every N weeks, months or
  years (a quarterly service, a yearly test) add the interval rule (ADR 0860): `unit` (a
  `select` whose options are some of `week`, `month`, `year`), `every` (a number, empty is 1),
  `day` (day of the month, 1 to 31: a shorter month uses its last day) and `month` (1 to 12, for
  years), both empty meaning the `from` date's, and `lengthDays` (a number of days) instead of
  `length` for a window that stays open for days. Dates are fixed on the calendar from `from`,
  never counted from when the last one was done. The host makes the records from the minute
  cron, keeps 06:00 at 06:00 across a clock change, never overwrites one staff edited, applies a
  series change to the rest, and cancels what a closure covers. Never create the dated records
  in a tool or an automation. See `RecurringScheduleSpec` in `packages/sdk/src/recurring.ts` and
  ADR 0500.
- **`keepsHours`** on an object that is open or shut (a room, a sauna): `keepsHours: { field:
  "<select>" }`, a `select` with exactly the answers `business` (the same as the location), `staffed`
  (only while someone is on) and `own` (its own hours, kept by the host). You write the labels
  (`Same as the {term:business}`). The host lists its records in Settings → Opening hours and
  answers whether each is open in `openingHours.now`; never compare a clock with hours in a tool
  (ADR 2051). See Bookings' `room`.
- **`staffed`** on an object whose records are shifts someone works (a class its coach teaches, a
  duty shift): `staffed: { who: { field: "<user field>" } | { field: "<relation to another of
  your objects>", account: "<its user field>" }, starts, ends, zone?, kind: "<relation: what
  qualifications are for>", live: [<states in which it is a shift>], place?, pattern?: { link,
  who }, claimBefore?, claimAfter?, account?: "required", private?, timesFrom?, open? }`. `claimBefore`/`claimAfter`
  (`{ field: "<kind>.<number field>" }`, minutes; the kind one of your objects) are a buffer the
  claim keeps free around the shift (ADR 0760); `account: "required"` refuses a shift whose profile
  holds no account; `private: true` when the title can name a client: the roster shows the kind
  instead to other staff, and it is never offered (ADR 0761); `timesFrom: "<required relation to
  another of your objects>"` when the shift's time is that record's (a crew member's place on a
  visit): the record has the shift's `starts`, `ends`, `zone` and `kind` fields under the same
  names, the shift's own copies are `readOnly`, and the host copies them whenever the record
  changes, refusing a move that double-books anyone (ADR 0751). Never copy them in a tool. `open: { length: { field:
  "<kind>.<minutes>" }, step?, rooms?: { field: "<kind>.<rooms relation, many>" }, client?:
  "<relation to person>", closedBy?: { object, from, until }, customer?: true }` when the shift is
  booked at free times (an appointment): the host answers its free times (`staffing.free`, through
  your tool) and, with `customer: true`, refuses a customer's or visitor's booking off one; staff
  are warned `outside_hours` and `client_busy` (ADRs 0762 and 0763). Never work out free times, or
  check a booking's time, in a tool. The host refuses one staff account on two overlapping shifts in the database, across
  every staffed object, for every writer (`conflict`, `rule: "double_booked"`), and answers each
  write with its warnings (away, not qualified, nobody on it). Shipped packs and the org's own
  extensions only. Never check for a clash, or work out who may take a shift, in a tool. See
  `StaffedSpec` in `packages/sdk/src/staffed.ts` and ADRs 0621 and 0622. The roster's tools are
  Rostering's (`packs/rostering`): they call the host's tool-only `staffing.*` operations, which act
  for the tool's verified caller; the pack declaring `staffing: { rosters, settings? }` (a
  restricted permission, and its number settings for the offer cut-off and the uncovered window)
  sets who rosters and the numbers (ADR 0626), each number setting `personApproves`. With such
  a pack installed, only a rosterer writes who works a shift (its person, a series' regular person,
  a profile's account), by any path; never set one in a tool or an automation.
- **`occupies`** on an object whose records take a room, chair or hall for their time (a class in
  a private room): `occupies: { thing: "<relation to another of your objects, one or many>",
  starts, ends (both required datetime fields), live: [<states in which it takes it>], before?: { field }, after?: { field },
  only?: "<a boolean field of the thing, or a list: any of them>" }`. The host refuses, in the database, two live records
  on one thing at an overlapping time, across every object that declares it, for every writer
  (`conflict`, `rule: "room_taken"`, naming no other record). `before` and `after` are minutes
  kept free (a number field, or `relation.field`: a service's buffer). With `only`, just the
  things with that flag set are claimed (a room marked "one booking at a time"; a shared floor
  never). Never check whether a room is free in a tool. For the room calendar (`rooms.week`,
  `rooms.check`, read by a shipped pack's tool), `provisional: [<live states shown as held>]` and
  `title: "<a text or select field, or relation.field of one of your objects>"` (never the
  client's name; left out, the object's label). `people: { field, most, shared }` lets people who
  booked apart share a thing up to its most (stage 158), and `open: { person, when, length, step,
  ahead?, inDay?, inWeek?, inRow? }` lets customers book it on its free times (`rooms.free`), held to
  those limits on the write. See `OccupiesSpec` in `packages/sdk/src/occupies.ts` and ADRs 0765, 0844,
  2180 and 2181.
- **`located`** on an object whose records are each at one of the business's locations (a room, a
  series, a class, a duty shift): `located: { field: "<a required relation to one location>" }`
  (`{ type: "relation", to: "location", required: true }`), or `located: { path:
  "<relation>.<field>" }` when the record is at its related record's location (a booking's
  `klass.location`; one required relation away, to another of your objects). The host fills it while there
  is one open location, gives an empty `timezone` the location's zone, and refuses a new record at
  a closed location. Never filter by location in a tool: the host reads this declaration. Add
  `agree: [{ a: "location", b: "room.location" }]` where two relations must name the same location
  (a class and its room); the database refuses a write that would leave them apart
  (`location_mismatch`), and a room's location changes only with everything using it
  (`location.relocate`). Declare `agree` on a series as well as on what it makes: a series that
  does not can be left naming a room elsewhere, and its generation then fails every hour. A
  `located.path`'s relation must be required. See
  `LocatedSpec` and `AgreeSpec` in `packages/sdk/src/located.ts` and ADR 0911. Add
  `copied: true` beside `field` on plain records that are part of how a location is set up (rooms):
  a location made from another gets its own of each (ADR 2284).
- **`byLocation: true`** on a number, currency, boolean, select or text setting or field that may be
  different at one location (a cancel time, a price): people give a location its own value, and the
  host reads it wherever a rule, a window or a price names the field. Never read
  `core_location_value`, or keep a field for each location, in a tool: `location.values.at` gives
  what some records have of their own. In a screen put `DifferentAt` under the setting. See
  `packages/sdk/src/by-location.ts` and ADR 2280.
- **`worksAt`** on an object that is sold or held and may work at some locations only (a plan, a
  pass): spread `...worksAtFields()` into its `fields` and declare `worksAt: WORKS_AT_FIELDS`; on what
  is made from it (a membership) use `worksAtFields({ readOnly: true })`, add `follows: "<relation to
  the plan>"` and copy both fields when it is granted. Then the allowance's condition
  `{ field: "<the spender's location>", worksAt: true }` refuses it elsewhere (ADR 2281).
- **`calendarEntry`** (shipped packs only) on an object with a `customer` whose records are a
  customer's appointments (a booking, a ticket): `calendarEntry: { starts, ends: "<datetime
  paths>", title, place?, who?, zone?: "<text paths>", live: [<states in which it shows>], says?: {
  <state>: "booked" | "waiting" | "to_pay" | "came" | "missed" | "cancelled" | "called_off" } }`. A path is a
  field, or up to two relations and a field (`klass.startsAt`, `klass.room.name`). Its first field
  and the states field must be in `customer.read`. Further on, a `title`, `place` or `who` field must be
  one that object makes `public` or `signedIn` (never a class's own title, which may name a
  member); a `starts`, `ends` or `zone` field may also be, one relation away, its `customerVia` from this
  object. The host then shows the records, read as the customer, in their private calendar feed
  (and a live dependant's in their guardian's), and in their own list, `me.calendar`, which the app's
  Calendar and My account draw. `says` is for that list: the word for each state, those outside `live`
  included; a state with no word is in no list. A record's page in the app is a block of yours, given to
  `native-calendar` as an opener by its kind (`bookings-native-calendar` is one). `with` and `withPerson` name who comes with a child (stage 167);
  that list says it and the calendar link never does. Never put a name, note or price there that the
  customer cannot already read. See `CalendarEntrySpec` in `packages/sdk/src/calendar-entry.ts`
  and ADRs 0891 and 2020.
- **`intake`** when the public or customers send answers (a form, its submissions, a record a
  form may also make): `intake: { role: "form", questions: "<document field with
  QUESTIONS_SCHEMA, in publishable.content>", answeredBy: "<select: public, customers, links,
  staff>", openIn: [<states>], anonymous?, destination?, opensAt?, closesAt?, dailyCap?, notify?,
  hourlyCap?: "<a number setting of yours, personApproves>" }`
  on a publishable form object, with `answeredBy`, `anonymous` and `destination` in its
  `publishable.content` (they are read from the version answered), and `publishable.slug` for a
  form a link names by its address (`intake.open { object, slug }`); `{ role: "submission", form: "<relation to it>", version,
  answers: "<document field with ANSWERS_SCHEMA>", person, certainty: "<select: account, link,
  staff, address>", spam: "<a state the host creates it in>", via?, rating?, marketing?: "<a
  boolean the host sets when a marketing consent line was answered yes>" }` on its submission
  (never with `customer`, `public` or `signedIn`); `{ role: "destination", person, fields: [<what
  a form may fill>], source?, history?: "<the line its timeline starts with: Booking request from
  the website>" }` on a record another pack's form may make. The host's one door,
  `intake.submit` (tool-only: your tool calls it for your own form, with `intake.open` first for
  the public's shown-time token), checks the form is open to the caller, Turnstile, the honeypot,
  the fill time, the caps and the answers, and makes the submission, the Person (empty fields
  only) and any destination record itself. Never create a submission or check spam in a tool: only the door creates one, and a
  submission's form, version, answers, certainty, via, rating and marketing are the host's on
  every path. Give a form no `public` scope: the public reads it through `intake.open` only. Shipped
  packs and the org's own extensions only. See `IntakeSpec` in `packages/sdk/src/intake.ts`, ADRs
  0720 to 0722, 0725 and 0726, and Forms: `packs/forms/index.ts`. A fourth role, `declared` (a
  record with fixed fields one invited Person sends by a personal link, with no form: a review),
  is proposed and not yet for use (ADR 1721).
- **`sellable`** on an object: its records can be bought (ticket types, passes, products). Only
  an object that declares it can go on an order, and the host reads its price and rules from the
  record: `sellable: { price: "<currency field>", saleWindow?: { from?, until? }, maxPerOrder?,
  deposit?: { amount, balanceDue }, grants? }`. For what a paid line gives the buyer (a ticket
  per place), declare `grants: { object: "<another of your objects>", set: { <field>: "item" |
  "item.<field>" | "order" | "order.person" | "order.email" | "line" | "line.title" |
  "line.unitPrice" | "code" }, void: "<state>" }`: the host creates them when the order is paid,
  in the same batch, and voids them on a full refund. The granted object declares `states` with a
  `host` move into `void` from every state that is not final; a `code` goes in a `readOnly` text
  field; every required field must be set, and the granted object has no `owner`, and no
  `requireOneOf` or choice `requires` the grant does not always fill. What is granted for a time
  (a pass valid for 30 days) adds `valid: { from?, until?, days?: "item.<number field>" }`: the
  host writes its dates when it grants it. Something a Person may buy only once (an intro offer)
  declares `onePerPerson: "<boolean field>"`: while true on a record, one per Person across the
  object's records with it on, bought signed in, held from the order's start (ADR 0512). A line
  that grants holds at most the record's `maxPerOrder` (10 when unset) and an order at most 100
  grants. Say what kind of sale it is in the finance reports with `finance: { category: { key,
  label }, earned }` (ADR 0792): `earned` is `at_sale` (the default), `over_period` (a plan's
  paid period, only with `recurring`), `per_use` (a grant that holds uses, a pass) or `at_date`
  with `at: "<date field or relation.field>"` (an event's start). One key, one label. Only a pack or
  the org's own extension (its client repo) may declare `sellable`: one written in the workspace
  is refused, since selling to the public is a reviewed change. Never create tickets or check a
  sale window in a tool or an automation. See `SellableSpec` in `packages/sdk/src/sellable.ts`
  and ADR 0435. Things handed over or sent (a shop's variants) declare `goods: { soldIn?:
  "<select of online, in_person, both, or item.<that select>>" }` (empty: both; a sold object
  with `stock` must). Ways of getting them to the buyer are another object declaring
  `delivery: { kind: "<select of post, collect, here>", freeOver?: "<currency field>",
  countries?: "<text field: AU NZ, or * for everywhere else>", active?: "<boolean field>" }`,
  with a price (0 is fine) and, for what staff pack, `grants` (a shipment; `here` grants
  nothing). The buyer chooses one in `order.start`'s `delivery` (never a line); the host works
  out the order's channel from it, refuses a goods line not sold there, needs an address for
  post and prices the postage (ADRs 0682, 0685). Never filter "where sold" only in a block, and
  never total a basket in one: `order.quote` gives the host's numbers.
- **`limits`** on an object: the most of them one person holds (a member's bookings). Name the
  relation to `person`, the `states` that count, `starts` and `ends` (of the record or of what it
  points to), and the settings that hold each number: `atOnce`, `inDay`, `inRow` (minutes between),
  `overlap` (a boolean, off means two may not be at the same time). An empty setting is no limit.
  Customers are bound, in the database, however many write at once; staff read `capacity.entry` and
  go on. Word a refusal (`limit_at_once` and so on) in your tool. See `LimitsSpec` in
  `packages/sdk/src/limits.ts` and ADR 2131.
- **`repeats`** on an object: someone's place at one weekday and local time every week, which the host
  books as booking opens for them (a class every Tuesday). The records it makes are another object of
  the extension with `claims` and a customer's create window; name the fields for the person, what is
  repeated, the weekday and minute, and those the host fills (`setAt`, `series`, `through`, `nextAt`,
  `last`, each `readOnly`). `kept` and `allowed` name settings: the places repeats may take, and who may
  set one. Watch `last.at` in an automation to tell people of a week not booked. The host books by the
  person's own rules, so never book from an automation of your own. See `RepeatsSpec` in
  `packages/sdk/src/repeats.ts`, `packs/bookings/repeats.ts` and ADR 2260.
- **`customerIf`** on a `states` move by `customer`: a boolean setting of the extension. Off, only staff
  and the host make the move (ADR 2262).
- **`allowance`** on an object: its records hold uses that something else spends (a pass, a
  membership), or spend them (a booking, a visit). A holder declares `allowance: { holds: { person,
  uses, per, spendsOn, from?, until?, live?, zone? } }`: a relation to person, a number field
  (empty is unlimited), `"total" | "week" | "month"` or a select field with those options, what it
  pays for (`{ object, when?: [{ field, in | atLeast | below }] }`, comparing a spender field the
  host fills with a holder field or a literal), its date fields, the states it can be spent in
  (required with `states`), a timezone field and `emptyIsUnlimited: true` if an empty uses means
  unlimited (otherwise it means none). Keep these fields out of `customer.write` and every tool's
  `customerFields`, and declare no fields named `used` or `left` (the host adds them). A customer
  never creates a holder: grant it from an order or make it as staff. A granted holder (what
  `grants` or `recurring.grants` makes) keeps its terms `readOnly`, and only the host moves it into a
  live state; a live holder, or a granted one not ended or void, cannot go to the Trash; your own
  code writes a holder's terms only from a `humanOnly` tool with a `permission` (ADR 0513). A spender declares `states` and `allowance: { spends:
  { person, holder, spendIn, returnIn, at?, copy?, local?, movedFrom? } }`: a text field for the
  holder's id (callers may set it to choose), the states that spend and give back, its time (a
  datetime of its own or `relation.field`), read-only fields the host copies from one relation away
  and the local `weekday` and `minute` it fills, and `paidBy` (holder objects or extensions of
  other packs that may pay for it; left out, only yours). Conditions read only the fields the host
  fills (`copy`, `local`). Changing what a spender points at while it holds a use spends again for
  the new target, or is refused. A spender paid outside the allowance (a walk-in at the desk)
  names `waived: "<read-only boolean>"`, set by your own code when it is made: it then spends
  nothing, and the mark cannot change while it is in a spend state (ADR 0506).
  Never count uses or pick a holder in a tool: the host spends in the write that moves the record.
  A holder may give a booking window its own number (`holds.windows: { opensDays: "plan.opensDays" }`)
  for a window that names it with `held`; the longest of what someone holds wins (ADR 2130).
  See `AllowanceSpec` in `packages/sdk/src/allowance.ts` and ADRs 0493 and 0494.

- **`healthNotes`** on an object: its records make a list staff read (a class's bookings), on
  which the host may mark "health note" beside a Person whose current health form has a yes (stage
  44, ADR 0643). `healthNotes: { list, person }`: `list` is a relation (one record) to the list's
  own object (the class), `person` a relation to `person`. A tool a person calls asks
  `agreement.listHealthNotes { records, value }` (add it to `permissions.operations`) with the
  list's record id; the host reads the People itself and answers a yes or no each, never the form.
  Only a shipped or repository extension may declare the operation. See Bookings:
  `objects.booking.healthNotes`.

- **`restricted`** on a field: words only some staff may read (a review's private feedback; stage
  54, ADR 0811). `restricted: "<id>:<word>"` on a `text` or `longText` field of an object that
  declares a `customer` who reads and writes it, naming one of the pack's restricted permissions
  (below). The host keeps the value apart from the record: no view, list, filter, search, export,
  dashboard, formula or timeline has it, and nothing else of the object may name it (title,
  indexes, `unique`, `public`, `publishable`, seeds). The customer writes it with `my.create` /
  `my.update` and reads their own; staff read it only from a `humanOnly` tool of yours that names
  the permission and no other, calling `record.readRestricted { object, field, ids }` (up to 50; every read
  audited). A tool whose input takes it (by its name, at any depth, or any other) lists that key in `redact`. Shipped and repository
  extensions only.

- **`public`** on an object: what the public may read (ADR 0438), `public: { read: [fields],
  when?: { field, in } | { via, field, in } }`: the fields, of the records whose state (a select
  field of the record, or of the one its `via` relation points to) is one of `in`. Left without
  `when`, every live record. `when` may be a list of up to three conditions that all hold, and a
  condition may be `{ via: "<relation>" }` alone: the record it points to is one the public reads
  (published, if its object is publishable, and meeting its own `when`; one step, no chains). A
  shop's variant: `when: [{ field: "state", in: ["active"] }, { via: "item" }]`, never sold while
  its item is a draft (ADR 0689; Shop: `objects.variant.public`). A condition may also be
  `{ field, is }` on a boolean field of the record itself: `is: false` holds for an unticked or
  empty box (Bookings: `objects.classtype.public`, public unless booked by staff only), or with
  `via` a tick box of the record the relation points to; or `{ setting, in }` on a select setting of
  your pack; and any condition with `visitorsOnly: true` binds only people who are not signed in
  (ADR 2140; Bookings: `objects.class.public`). Nothing is public by default,
  and an object declares `customer` or `public`, not both. A customer reads it too. The public reaches it only through your tool, which
  calls `public.list` or `public.get` (add them to `permissions.operations`); never filter by state
  in the tool, the seam does. Anything you sell to customers or guests must declare it: they buy
  only what they may read. See Ticketing: `objects.event.public`, `objects.tickettype.public`.

- **`signedIn`** on an object: what every signed-in customer may read, whoever's record it is
  (ADR 0447), `signedIn: { read: [fields], when?: { field, in } | { via, field, in } }`, the
  shape of `public` and never read by the public. Beside a `customer` declaration it shares the
  records meeting `when` (a class type's sessions) next to each customer's own; `read` must then
  be a subset of `customer.read`, and a customer still changes only their own. Alone, it opens
  every live record (or those meeting `when`) to read (an exercise bank). An object declares
  `public` or `signedIn`, not both. Customers read it with `my.list` and `my.get`. A relation a
  customer's write sets (through your tool) must point at a record they can see: the host
  refuses another customer's as not found, so never check it in a tool. See Programs:
  `objects.session`, `objects.exercise`.
- **`customer.private`** on an object: records only their customer and the staff who look after that
  customer now read (ADR 2030; a workout a member recorded themselves), `private: true` for every
  record, `{ field, in }` for those whose select field holds one of the values, or `"alone"` for
  every record and not even those staff. Who looks after them is your own `team` declarations. To
  all other staff, an admin included, such a record does not exist: the host keeps it out of the
  view, so no list, search, dashboard, `query.sql`, export, automation or history has it, and
  `record.create` cannot make one. Its customer makes and changes it through your tool; put `field`
  in `createOnly`, since it never changes after. `delete: "private"` lets them remove those and no
  others. List in a tool's `redact` the inputs that carry its
  words, never repeat them in a refusal (the audit log keeps it), and put in `customerFields` the
  read-only fields it sets. A staff tool of yours reads one with `record.list` and `record.get` as
  the person who called it, and none when an assistant or MCP client did. Never beside `public`,
  `publishable`, `guardians` or a behaviour the host runs for everyone (stock, claims): the check
  names it. Records of the object that aren't private stay as they were. Two more go beside
  `private` (ADR 2320): `teamWrites: true` lets the staff who look after the customer add, change and
  remove one too, through a staff tool that is `humanOnly`; `adults: true` refuses one for a child,
  and a tool asks `record.adultMayKeep` before it offers the form. A coach's body scan has both
  (`objects.scan`). See Programs:
  `objects.session`, `objects.log`, `objects.exercise`, `objects.goal`.
  When the record is sent to one member of staff who answers it, add `carers: { named, write }`
  (ADR 2360): `named` are your `user` fields, and only the account one of them names reads the record,
  while it looks after the customer too; `write` are the fields that person may change through a
  `humanOnly` tool (`reply`). Never beside `"alone"`. Keep what your automations need to know (that it was
  sent, and when) on a second record with no answer on it, since no automation reads a private one. See
  Programs: `objects.updateanswer` beside `objects.updatedue`.
  `adults: true` beside `private` refuses one for someone under 18, whoever asks: use it where a parent
  could not read what their child said. A tool asks `record.adultMayKeep` before it offers the form, and an
  automation before it asks anyone.
- **`customerVia`** on an object: what a customer reads of a record one of their own records
  points to (ADR 0439), `customerVia: { from: "<id>.<object>", field, read: [fields] }`. `from` is
  another of your objects that declares a `customer` (a ticket), `field` its relation to this one
  (the ticket's `event`), which its `customer.read` must list, and `read` the fields of this object
  they may see. A ticket's holder then reads its event's name, dates and venue whatever state the
  event is in, live, and nothing of an event they hold no ticket for. It can sit beside `public`
  or `signedIn` (an event is public while on sale): the customer then reads both, each
  declaration's fields on the records it covers. Read it with `my.list` and `my.get` (an
  `id in [...]` filter of the ids your customer's records hold); never read the record as the
  extension to fill in names, and never copy its fields onto the customer's record. Reading is
  not buying: a customer buys only what they may read as their own or as the public. Only a pack
  or the org's own extension may declare it. See Ticketing: `objects.event.customerVia`,
  `objects.tickettype.customerVia`, and the `myTickets` tool.
- **`circle`** on each object of a set customers make for each other to read (ADR 2090): `circle:
  { role: "post" }` on what they write, `"reply"` on what goes under it, and `"report"`, `"block"`,
  `"pause"`, `"group"` and `"member"` on the records that decide who reads it. The host then holds
  who takes part, groups, reports, blocks and removals on every read and write, and copies the
  maker's first name and last initial into the post's `name` field; `read` may not list the maker or
  any person. Never filter a feed in your tool. Ask `circle.standing` whether this customer takes
  part and `circle.replies` for counts. Only a pack or the org's own extension may declare it, one
  circle each. See Community: `packs/community/index.ts`.
- **`readWith`** on a field you add to another extension's object (`fields`): customers read it
  with that object's own `signedIn` or `customerVia`, on exactly the records it opens (ADR 0402,
  amended 2026-12-22), `readWith: ["signedIn"]`. Never on your own objects' fields (list those in
  your declarations), except one a part adds, which is there only while the part is on
  (`parts.classes.fields.level.classesNeeded` in Levels). Never the public's. The other object's `signedIn` may open records'
  identity alone (`read: []`) for your field to join. A reviewed change: only a pack or the org's
  own extension may declare it. See Programs: `fields["bookings.series"].sessionNumber`.
- **A `timezone` field** (ADR 0460) for a record whose days belong to a place (an event in
  another country): an IANA name (`Asia/Bangkok`), refused when it is not one; left empty on a
  new record it is the deployment's zone. Keep instants in `datetime` fields (UTC) and the zone
  beside them, return both from your tools, and show times in the record's zone. See Ticketing:
  `objects.event.fields.timezone`.
- **`publishable`** on an object: a working copy staff edit and published versions (ADR 0446),
  `publishable: { content: [fields] }`. `record.publish` (a person with `records:publish`; your
  code or the assistant only asks, and a person approves, ADR 0480) snapshots the content fields as the next version; `record.version`
  reads one (the current by default), `record.versions` lists them, `record.restoreVersion`
  copies one back. Records get read-only `publishedVersion` and `publishedAt`, so don't declare
  fields with those names. What follows a version (an assignment) stores its number and reads
  `record.version`, never the working copy. See Programs: `objects.program`.
- **Content the public reads** (a post, an event page; stage 28, ADRs 0440 to 0443): prose is a
  **`richText`** field (`{ type: "richText" }`, the platform's one schema, `RICH_TEXT_SCHEMA`:
  never HTML, never a `longText` of markup); its address is a **`slug`** field, unique among live
  records and made from the title when left empty. Declare `publishable: { content, slug, date? }`
  (the slug is not content; `date`, a content date field, is filled when it goes live), a picture
  is an **`image`** field (`{ media, alt, focal? }`, a media library item the host checks), and
  `public: { read: [...] }` listing the slug. The public then reads only the published version,
  with `content.get { object, slug }` and `content.list`, and a draft is not found. Records also
  get `publishState` (draft, scheduled, published, unpublished) and `publishAt`, for views.
  Publishing, scheduling (`record.schedulePublish`) and unpublishing are a person's; your code and
  the assistant write the working copy, and a call of theirs to publish waits for a person's
  approval whatever the policy (ADR 0480). See Content: `packs/content/index.ts`.
- **A photo or file on a record** is a field of type **`file`**. As it is, staff add one and whoever
  may read the record sees it (ADR 0834). With `members: "shared"` a customer adds a photo from
  their own app and every customer who may read the field sees it. With `members: "private"` it is
  a photo or a PDF for the staff: name in `readers` one of your `restricted` permissions, and only
  the person, their guardian and the staff who hold it may open it (stage 150, ADR 2100); on an
  object with `customer.private: true`, name no `readers`: the record's own readers open it, and
  nobody else (ADR 2320). List the
  field in `customer.read` and `customer.write`, never in `public.read`. Its value is the id the
  app got when it sent the file, written by the person who sent it: your code never sees the bytes.
  In a test, `host.upload({ by: "customer", members: "shared" })` makes one.
- **What every staff account reads, and confirms** (stage 38, ADRs 0701, 0702 and 0706; a staff
  procedure): `publishable.staffRead: true` opens the current published version (the content and
  the slug, never the working copy) to every staff account, pack roles included, through
  `content.staffGet`, `content.staffList` and `content.search`; a block reads it with those, never
  `record.get`. `publishable.staffNames: ["section"]` (or `[{ field: "section", order: "order" }]`,
  ADR 0708) gives each published record, in `names`, the id, title and (with `order`, that number
  field's value) of the record a single relation content field names, so a staff screen groups
  and labels by it without reading that object, which a pack-role account may not. Every staff
  reader, a coach's or a cleaner's included, is given that title as it is on the record: the
  contract allows only another object of your pack with no row rules of its own (not
  `publishable`, no `customer`, `customerVia` or `access`) whose title field is plain `text`; and
  it needs `staffRead`. `publishable.acknowledge: { who, manage, managed?, owner?, notices? }` asks the
  staff a "must read" field names (`who`: a `document` field with `MUST_READ_SCHEMA`, outside the
  content: everyone, staff roles, pack roles, granted pack permissions) to confirm each version
  that asks again, with one tap; `manage` is a restricted, grantable permission of yours (who
  reads who has confirmed); `managed` lists more fields guarded as `who` is (a person's, once
  published a manager's, never an AI's: a review period, the owner); `owner` a user field told weekly who has
  not confirmed (when it manages, else the admins); `notices` your words for what the host sends (`asked`, `reminder` with
  `afterDays`, `outstanding`, `welcome`; `{record}` is the title). An acknowledged object declares
  no `public` or `signedIn`. Your tools call `ack.mine` and `ack.confirm` (a `humanOnly`,
  `anyStaff` tool: the host decides what is the caller's) and `ack.status` / `ack.overview` (a
  `humanOnly` tool naming `manage`); add them to `permissions.operations`. Never work out who must
  read, whether a confirmation counts, or who to notify in a tool: the host does, and tells them.
  See Knowledge: `packs/knowledge/index.ts`.
- **Videos and downloads** (stage 42, ADR 0475): a **`video`** field (`{ media, poster? }`, a
  ready video in Cloudflare Stream, checked by the host), or in your own document a ref to media
  with its kind: `{ type: "ref", to: "media", media: "video" }` (`VIDEO_NODE`) or
  `media: "file"` for a PDF (`FILE_NODE`). A video plays only with a token from `media.play`
  (ADR 0476), which the host gives only to someone who may read the part that shows it: never
  build a player address yourself.
- **What only paying customers read** (ADR 0477): declare `access: { sources: [...] }` (a record
  of yours that declares a customer, such as an enrolment, in the states that give access and
  before its `until`, pointing at the record or, with `through`, at a record whose list names it),
  and mark the parts of a document for holders: `holders: { keys: [...], unless?: "<boolean>" }`
  on an object node (or `holders: true` for the whole node). Never check access in a tool or a
  block: the host removes those parts for everyone else, and `media.play` refuses them. Only a
  pack or the org's own extension may declare it. A refund's void state gives no access.
  A customer's own record that must only be written with access (a lesson's progress) lists its
  relation in `customer.requireAccess`; the host then refuses the write without it. See Courses:
  `packs/courses/index.ts`.
- **Something paid for every month** (stage 32a, ADRs 0485 and 0488): a plan object declares
  `sellable.recurring: { interval, trialDays? }` (subscribed to with `subscription.start`, never on
  an order), and the objects it opens add `{ kind: "subscription", options: { plans:
  "<id>.<plan>", covers: "all" } }` to their `access.sources`: the subscription's holder then holds
  every live record while the host's record says it runs. The one free trial per person, the
  provider's page, cancelling and the portal are the host's: a tool or a block never decides them,
  and a native block never calls a subscription's billing operation (the block lint). See Courses'
  `plan`. A plan whose subscription gives a record of its own (a membership, an allowance holder)
  declares `sellable.recurring.grants: { object, set, from?, until?, states }` (`set` from `item`,
  `item.<field>`, `subscription`, `subscription.holder`, `subscription.payer`; `states` maps each
  subscription state to one of the granted object's, `ended`'s final, with host moves between them):
  the host makes it when the provider first reports the subscription running and moves it with
  every verified event, its `until` when it stops giving. It is not the `recurring` behaviour
  above. See Memberships' `plan` (ADR 0510).
- **An extension built on another** declares `requires: ["<id>"]` (Memberships requires
  Bookings): the host refuses to install it until that one is installed and on, and `cos deploy`
  installs a required pack the product does not list. A general pack requires only general packs
  (step 3's tier). Require a pack whose blocks yours need too, unless the block calls no
  operation: `cos add` brings such a block with yours whichever packs are listed (Courses' player
  draws text lessons with Content's rich text, which its block.json `dependsOn` names).
- **What exists only beside another pack, or when the product switches it on, is a declared part**
  (`parts`, `PartSpec` in `contract.ts`, stage 78 step 5, ADR 1130), never `requires`: requiring a
  pack for one feature makes every business install it. A part is a named group of fields (on the
  pack's own objects or another's), `permissions` (read, write, operations), `grantable`,
  `restricted`, roles or additions to the pack's own roles (`permissions` and `read` only), tools,
  views, record tabs and panels, dashboards, automations, screens, Today items, sections of My
  account and `documentVariants` (a variant added to a union of one of the pack's document fields,
  by `<object>.<field>` and the union's path, `sections.lessons`). Give it a `label`, a
  `description` and `needs: ["<pack>"]` (on whenever those packs are installed and on, with no
  choice by anyone) or `switchable: true` (off unless the product lists it in its `features`,
  stage 91), or both. Its name is camelCase (`sessionLesson`, `waitlist`) and never reused once
  released. Never a whole object: an object a business may not want is a separate pack. Inside a
  part, name the objects of the packs it needs freely; outside one, an object of a pack you do not
  `require` is refused. Nothing the pack declares itself may lean on a part (a view of the pack's
  grouped by a part's field is refused), and a name is declared once in the pack. The host merges
  the parts that are on into the live manifest, re-checks and reconciles the pack when a pack it
  needs is installed, disabled or enabled, and hides an off part's fields with their data kept.
  `createTestHost` turns every part on; `createTestHost(ext, { parts: [] })` tests the pack with
  them off. An automation's `onlyWith` (ADR 0812) is the same idea for one automation and stays.

### Roles

A pack may declare **fixed staff roles** (`roles`, `RoleSpec` in `contract.ts`, ADR 0436) for
staff who should do one job and nothing else (Ticketing's door role: check tickets in, read
events, ticket types and tickets). A role lists `permissions`, which are permissions its own
tools declare (`permission: "<id>:<word>"` on the tool, see `add-automations-tools-dashboards`),
and `read`, objects of its own (`<id>.<object>`) the holder may open and list. A human admin gives
it to a staff account; while it is held it, and the pack permissions granted to the account, are
all that account may do, on every operation. Use a role only for that; ordinary staff need none. Only a pack or the org's own extension may declare
one. See Ticketing: `roles` in `packs/ticketing/index.ts`.

A role may be held to some records of an object: `today` (ADR 0553), `looksAfter` (ADR 0889) or
`mine` (ADR 0755), one per object. `mine: { "<id>.<object>": { through, who, path?, live?, within?
} }` reaches only the records a live record of `through` naming the holder leads to (Jobs' crew:
the jobs on which it has a booked crew place, a week either side). Every field deciding it is
`personApproves`: `who`, each relation of the path, the states field and the window's datetimes,
and, when `through` takes its times from another record (`staffed.timesFrom`), that record's start
and end too; and `through`'s `states.follows` may move a record out of the live states, never into
them. Under the limit nothing else runs, so read what the role needs through your tools from the
records it reaches. A holder cannot change a deciding field, with one declared exception: `retime:
{ tools, by, at, aheadDays }` on the reach of `through` or of the record its times follow lets the
named tools (yours, `humanOnly`, a write, under a permission the role holds) move the window's
times when the holder calls them as a person, to a time ahead of now and inside `aheadDays`,
writing the holder to `by` and the time to `at` (read-only fields) in the same write (ADR 1840).
The tool decides which times are allowed. See Jobs: `roles.crew` in `packs/jobs/index.ts`.

A shipped pack may also declare **device roles** (`deviceRoles`, `DeviceRoleSpec` in
`contract.ts`, ADR 0781) for the business's own enrolled device, signed in as nobody (a check-in
tablet by the door): `{ label, description, permissions, screen: { block, export } }`. Its
permissions are those of tools declared `audiences: ["device"]` and nothing else's (no staff
role, grant or restriction names them); the tool reads as the extension, returns only what its
output declares (never a Person id or a reason for the room), and records who ticked from
`ctx.caller` (`{ kind: "device", deviceId, name }`). The screen is a web block of the pack.

To let some staff call one tool their role does not reach (a viewer at the door), declare its
permission **grantable** instead (`grantable: ["<id>:<word>"]`, ADR 0449): a human admin grants it
to an account with `user.setPermissions`, on top of its role, a pack role included: they add up
(ADR 0600), and the role's limits (`today`) bind only the calls the role allows. Give it plain words
for the admin's tick (`grantableLabels: { "<id>:<word>": "..." }`). A permission a role holds cannot
be grantable: name another permission on the tools a grant should open, and when one tool is both
the role's and the grant's, give it both (`permission: ["<id>:coach", "<id>:desk"]`, any one opens
it; Bookings' `day`). See Bookings: `grantable` and `bookings:desk`.

Every member holds every tool unless its permission is **restricted** (`restricted: ["<id>:<word>"]`,
ADR 0625): then admins hold it, and anyone a human admin grants it (declare it `grantable` too), and
nobody else; no role may hold it, a tool naming it names only restricted ones, and it is never
called by an automation or another extension's code. For what only some staff should do over
other people (rostering others, pay). See Rostering: `restricted` and `rostering:manage`. The platform's own grantable
permissions are `records:publish` (a coach who is a member publishing programs) and
`orders:refund`; they are never granted to an account with a pack role.

### Staff screens (shipped packs only)

A **shipped pack** (in `packs/<id>/`, never one written in the app) may show its staff web blocks
in the product's admin by declaring **screens** (`screens`, `ScreenSpec` in `contract.ts`, ADR
0660): `screens: { desk: { label: "Front desk", block: "<id>-desk", export: "FrontDesk", width:
"narrow", skeleton: "list", place: { key: "bookings", order: 10 }, opens: ["findPeople", "bookFor"] } }`. `width` is
the page's width by the screen's kind (ADR 1316; `docs/screen-standards.md`, Page widths): `wide`
for a table, a list, a board, a timetable, a roster or a builder, `standard` for a record's or a
detail page and a dashboard, `narrow` for settings, a form or a feed. Every screen names one, the
check refuses a screen without it, and a block never centres a column at a width of its own. `skeleton` is the shape the page shows while
its data comes (ADR 2900; U54): `board` for columns of cards, `table` for rows under a head,
`calendar` for a timetable or a roster, `form` for fields or settings, `record` for one record's
summary and sections, `cards` for a dashboard, `stack` for cards one under another, `list` for lines or a feed. The check refuses a screen
without it. The app finds what the screen reads by drawing it in memory, and fetches it on hover, so
read through the hooks as you draw, never from an effect, and never print waiting words: for a read
that comes later draw the shared `PageSkeleton` (on the web `Skeleton` too, for one line; `pnpm lint` refuses the words), and for a button that
fetches more, `LoadMore`. `place` suggests where the
screen goes, as an object's does (step 8): a neutral key, never a heading of the pack's own. A screen about the day
(today's classes, today's checklists) says `onToday: { lead, order }` to be a part of Today's page
(ADR 1410): `lead` puts it above the day's numbers, else it follows what waits for the person; it
needs no `place` unless it should also have a page of its own, and a record screen never has it.
The product's menu decides where a screen it mentions goes. `block` is a web
block of the same pack and `export` a component one of its files exports; the admin's build fails
if either is missing. `opens` names the pack's own tools that decide who may open it, its main read and the write its
main action makes (at least one for staff only), not every tool it calls: the host lists the screen
for exactly the people who could call every one of them, and refuses the rest of what the screen
calls, so the block shows its own state for that. A screen that saves through the host's record
writes rather than a tool (a course builder) is gated by `writes: ["<id>.<object>"]` instead: the
viewer must be able to write that object. A record screen adds `record: { object: "person", as: "personId", tab: "overview" }` (one of
the pack's objects, `person`, `organisation`, or the object of a pack in `requires`, or of one a part is on beside; ADR 2071) and is a section of that tab of the record page,
leading it after the host's own details (`order`, 1 when left out, places it among the sections; below 0 stands above the details), or, for an object of the pack's own, `{ object, as, at: "header" }`: the next thing to do, a button beside the record's name (ADR 1880), given the record's id as that prop; with `place` too it is also in the menu, opened without a record. The block gets
the pack's hooks as the prop named for the pack and nothing else, so a screen whose block needs
other props gets a small wrapper export that works them out (Bookings' `FrontDesk` around `Desk`).
A pack whose settings read better as sentences brings its own settings page (ADR 2132): one screen
with `onSettings: true` and no `place`, shown in Settings in place of the host's form. Draw it with
`ui-setting-sentence`, and test that it has every setting the pack declares, since the form is gone.
A record screen that shows and changes some of the object's fields itself names them in
`record.covers`, and the page's Details leaves them out. See Bookings' `settings` and
`classTypeRules`.
A runtime extension declaring `screens` is refused. See Bookings and Rostering: `screens`.

### Live screens (shipped packs only)

A screen that must show another person's change without a reload (a Front desk, a roster) is
made live by its read, never by the screen or the block (ADR 1030, ADR 1312):

1. **Declare the live field** on the object the screen lists: `live: ["<field>"]`, a relation to
   one record or a user field, whose value is an id (Bookings' booking `live: ["class"]`,
   Rostering's shift `live: ["duty"]`). A change to a record announces the topic
   `<object>.<field>=<id>` for its value before and after; the notice never carries a field's
   content. Pick the field the screen is scoped by, not one every record shares.
2. **Mark the read tool `live: true`** and have it watch what it showed:
   `ctx.live.watch("<id>.<object>", "<field>", value)` for each value its answer covers (each
   class on the day, each duty with a shift in the week). A watch on an undeclared field is
   refused. Watch what the answer depends on; a record added under a value the read did not
   watch shows at the next read.
3. **Nothing else.** The host answers the read with a ticket beside its data, the staff admin hands
   it to the tab's socket and reads again when a watched topic changes (at most once a second),
   and polls while the socket is down. Every write, in the web, the worker or a sandboxed tool,
   announces its own topics in its own transaction; there is no relay to call for a record
   change (`ctx.live.relay` is only for a topic that is not one, a screen's showing).

Test it with the pack's tests: the read's answer names the topics it watched, and a write to a
watched record changes that topic. A runtime extension declaring `live` is refused. See Bookings'
`day` and `classList` and Rostering's `week`.

### Numbers on Today (shipped packs only)

A **shipped pack** may add up to 8 numbers to the owner's Today by declaring **Today items**
(`todayItems`, `TodayItemSpec` in `contract.ts`, ADR 0870): `todayItems: { cameToday: { label:
"Came today", order: 20, format: "count", sql: "SELECT count(*) AS value FROM rec_x_<id>_booking
WHERE ... >= :today_from AND ... < :today_to", compare: "yesterday", attention: { above: 0 },
rows: { sql: "SELECT p.name AS member, p.id AS person_id FROM ...", label: "member", record: {
object: "person", id: "person_id" } }, opens: ["roster"] } }`. The SQL follows the widget rules
(one `SELECT`/`WITH` over `rec_*` views) with only `:today_from`, `:today_to` (the business's local
day) and `:now`, and returns exactly one column, `value`; `rows` returns exactly its `label`,
optional `detail` and `record.id` columns (names and ids, never notes, health answers, pay or
leave). `format` is `count` or `percent`: a pack declares no money number (money on Today is the
host's, from Finance reports). `opens` is the gate, as a screen's (this pack's tools, at least one
for staff only); `web: { screen }` names one of the pack's screens for the web card. A runtime
extension declaring `todayItems` is refused.

### Sections of My account (shipped packs only)

A **shipped pack** whose customers have records of their own (bookings, passes, tickets) may add a
section to My account, the customer's own area on the business's website and in its app, by
declaring **portal** (`portal`, `PortalSectionSpec` in `contract.ts`, ADR 0710): `portal: {
memberships: { label: "Memberships and passes", web: { block: "<id>-mine", export:
"MyMemberships" }, native: { block: "<id>-native-mine", export: "MyMembershipsScreen" }, order:
20, has: ["<id>.membership", "<id>.pass"] } }`. `web` is a web block of the same pack, `native` a
native one (`<id>-native-<name>`), at least one of the two; `order` is 1 to 59 (the base sections
come after, but for Calendar, which is first); `has` names this pack's objects that declare a `customer`, never empty: the host lists
the section to a customer only when they, or a child linked to them where the object opens to
guardians, hold one of those records (`me.portal`). Each block calls only customer or public
operations (`cos ext check` reads its `block.json`), and its component renders with the pack's
hooks under the pack's id and `returnUrl` alone: make any other prop optional. A runtime extension
declaring `portal` is refused. See Bookings, Memberships and Ticketing: `portal`.

### Journey signals (shipped packs only)

A **shipped pack** may name the moments about a Person that a journey can start or stop on
(`journeySignals`, `JourneySignalSpec` in `journey-signals.ts`, ADR 0802): `journeySignals: {
attended: { label: "Class attended", object: "booking", enters: ["attended"] } }`. A signal is a
record of one of the pack's objects created (no `enters`), or entering one of its states;
`from: [...]` counts only a move out of those states, and `created: false` leaves out a record
created straight into one. `person` is the relation to one person it is about, by default the
object's customer field. Declare what a business would follow up on ("membership ended", "trial
ended", "class attended"), not every state. Never record one in a tool or a hook: the host records
the last time each Person had each, in the write's batch, for every writer. A runtime extension
declaring `journeySignals` is refused. See Memberships, Bookings and Ticketing: `journeySignals`.
Mark a signal `counted: true` when a business would count it ("visits in the last 2 weeks"): the
host also keeps a tally per Person per day; `leaves: [...]` names the states whose entry from it
takes one off (`attended` unticked back to `booked`). `says` names a text field of the object that
says what happened in the record's own words ("Hot water service due"), shown on a card's history
in place of the label. `startsOver: true` says each record is a matter of its own (a gutter clean
due after a hot water service): a person's card already on the step that waits for it starts that
step again, with its follow-ups. `sameRecord: true` says it is only about its own record (that
service booked): a card another record of the object brought is not moved. `day` names the date it is about, a date or
datetime of the object or `relation.field` one hop on (`class.startsAt`): the tally counts on that
day, not the day it was written; left out, the write's clock.
A quote and an invoice are the host's, and so are their signals: `quote.sent`, `quote.accepted`,
`quote.declined`, `quote.withdrawn`, `quote.expired` and `invoice.paid`. Never declare your own copy of one.
An object a quote is about (a job) that has stages waiting on "accepted" declares `quoted`
(ADR 1850): the host sets its accepted fact and approves the lines quoted when the customer accepts.

A **shipped pack** may declare the blanks a message about one of its records can hold
(`messageBlanks`, `MessageBlanksObjectSpec` in `message-blanks.ts`, ADR 1471): `messageBlanks: {
visit: { label: "The visit", blanks: { day: { label: "Day of the visit", field: "startsAt",
format: "date", zone: "timeZone" } } } }`. A blank is a label and a field, read and checked as a
routine mail field slot is (the same formats, paths inside the pack only, never an email address,
a phone number or a link). `person` is the relation to the Person a record belongs to, by default
the object's customer field, and `parties` the party roles who may also be sent a message about it.
A staff member writes the blank in a text as its label in braces (`{day of the visit}`); a screen
that opens the chat from a record passes `about` to the `PersonTexts` block, and the host fills
it. A pipeline step's follow-up may hold the blanks of the record whose signal brings cards to that
step. `over` names the states in which nothing more is sent by itself about a record (a service
marked not needed). Never build a message's words in a tool or a block. A runtime extension declaring
`messageBlanks` is refused.

### Measures (shipped packs only)

A **shipped pack** may offer the figures about a Person a business's rules are built from
(`measures`, `MeasureSpec` in `measures.ts`, stage 82, ADR 1020): `measures: { visits: { label:
"Visits", shape: "countIn", signal: "attended", unit: { one: "visit", other: "visits" } } }`. A
measure is one of six shapes and never SQL: `daysSince` (one or more signals, `baseline` for
never), `countIn` and `usualRate` (a `counted` signal of this pack), `state` (the Person's latest
record of an object; `yes: [...]` makes it a yes or no, `within: { field }` one dated in the next N
days), `figure` (one of the host's numbers: `failedInRow`, `trialDaysLeft`, `daysInState`,
`usesLeft`) and `answer` (a form's question marked a fact). Name another pack's signal as
`<pack>.<signal>`. `comparisons` narrows what a rule may ask. Offer what a business would build a
rule from, in its words; the host keeps what each reads. A runtime extension declaring `measures`
is refused, and `cos ext check` lists them. See Bookings, Memberships, Forms and Ticketing.

## The rules

- **No writes to the database.** An extension reaches data only through operations
  (`ctx.ops.call`), so permissions, approval and audit apply to everything it does.
- **No outside access except through a gatekeeper.** The sandbox has no network; a gatekeeper is
  where credentials, limits and review of outbound traffic live.
- **No change to identity or approval policy.** `extension.*`, `policy.*`, `user.*` and `audit.*`
  can never be granted: code that an AI may write must not be able to widen its own authority.
- **No hook on a write.** A rule on writes is a behaviour in the host, so it holds for every
  actor and cannot be bypassed by another path. An extension reacts after a change, with an
  automation.
- **No UI.** An extension declares views, tabs, panels and dashboards and the host renders them,
  so every product screen keeps working when the host changes.
- **Imports:** only `@composable-os/sdk` (a messages file reads its words from
  `@composable-os/sdk/messages`) and the extension's own files. No `node:*`, no other
  package, no `fetch`.
- **Tests are required.** The first test above, then one for every tool and every automation.
<!-- platform-repo -->
- **A general pack also has a journey** (ADR 1910): `products/src/testing/modules/<id>.ts`, listed
  in that folder's `index.ts`. It does a small piece of the pack's real work through operations,
  naming no product and no word of a trade. It runs on a gym and on a trades business, and every
  answer is read for a term left unfilled or another trade's word. Run them all with
  `pnpm --filter @composable-os/runner test:products modules-`.
<!-- /platform-repo -->

<!-- platform-repo -->
**When something is missing.** If the work needs something the platform, the contract or this
skill does not have, changing them is part of the work, done properly: a behaviour in the host, a
gatekeeper, a core operation, an ADR where `AGENTS.md` asks for one, and this skill updated to
match. Never fake it in extension code with a shortcut or a workaround (a rule enforced in a tool,
a write past an operation, a call past a gatekeeper). If the change is too large for the request,
say so and stop; do not ship the workaround.

**A shipped pack has an overview.** In `packs/<id>/`, write `docs/overview.md` in the same pull
request: front matter (`title`, `summary`, `stage`, `spec`, `adrs`) and the sections "What it is
for", "Concepts", "How the pieces fit", "Main flows" and "What is built", describing only what the
code does (Bookings' and Rostering's are the pattern). Then run
`pnpm --filter @composable-os/docs generate`: the docs site's reference pages are generated from
the manifest and never edited by hand, and CI fails while they are stale (ADR 0930).
<!-- /platform-repo -->
<!-- client-repo
**When something is missing.** In a client repo you cannot change the platform. When the work
needs something the platform, the contract or this skill does not have (a behaviour, an
operation, a gatekeeper, a trigger), stop that part and say exactly what the platform needs and
why, then build the rest. Never work around it in the extension or in an app (a rule enforced in
a tool or a screen, a write past an operation, a call past a gatekeeper, a database opened).

In a client repo the worked examples are the packs as installed:
`node_modules/@composable-os/pack-deals/` and its siblings. Your extension lives in
`extensions/<id>/`; check it with `pnpm cos ext check extensions/<id>` and test it with
`pnpm cos ext test extensions/<id>`. `cos deploy` installs it.
-->

## The check command

```bash
pnpm cos ext check packs/<id>
```

```bash
pnpm cos ext test packs/<id>
```

`check` runs what the host's `extension.check` runs when the extension is installed: allowed
imports, types against the SDK, the contract, formulas, automations, and a dry-run of the schema
changes on an empty database (extensions yours builds on are read from the directories beside
it). It exits 0 only with no issues. Each issue reads:

```
packs/renewals/index.ts:18  objects.renewal.fields.total.expression
  formula/formula_unknown_field: renewals.renewal.total: Unknown field "amout". Fields on this record: ...
  fix: ...
```

- First line: the file and line to open (a best guess for manifest issues) and the path into the
  manifest, which is exact.
- Second line: `stage/code` and the message. Stages run in order and a failing stage hides the
  later ones: `typecheck` (imports, syntax, types; the message starts with `line:column`), then
  `contract`, `formula` and `reconcile` (the schema change is refused, for example a lossy type
  change).
- `fix:` appears when the check knows the fix. Most messages already say what to add or rename.
- A field renamed keeps its values with `renamedFrom`. A free-text field that becomes a
  pick-or-add list cannot change type in place: add the select (`editableOptions: true`), keep the
  old field `internal` and `readOnly`, carry its values with `fieldOptions.carry` (an upgrade
  entry of the product's setup runs it once per client), and remove the old field in a later
  version. See Equipment's `location` (was `place`) and `products/gym/setup.ts`.

Fix every issue and run it again until it prints `ok:`. `--json` gives the same issues as JSON.
`test` runs the extension's Vitest tests and fails first if a tool or automation is named in no
test. Do not finish with either command failing.
