# ADR 1130: Neutral identifiers, declared parts, and the Stock pack

Status: accepted, 2026-12-03 (the owner's decisions of that day in the stage 78 interview; stage
[78](../stages/78-general-packs.md), steps 3 to 17). Builds on ADRs
[0980](0980-general-and-domain-packs.md) (general and domain packs),
[0812](0812-an-automation-that-runs-only-with-another-pack.md) (`onlyWith`),
[0990](0990-a-pack-role-is-named-by-its-key.md) (a pack role named by its key),
[0680](0680-the-stock-behaviour.md) and [0681](0681-stock-moves-a-record-s-state-moves-stock.md)
(stock), [0689](0689-the-shop-pack-and-public-reads-through-a-public-record.md) (the Shop pack) and
[1002](1002-products-built-once-added-to-or-bespoke.md) (products). Amends ADRs 0980, 0812 and 0689,
each with a dated note.

## Context

ADR 0980 split packs into general and domain tiers and moved the class type into Bookings. It left
open whether to rename gym identifiers, how to declare and check the tier, what optional parts
cover, and which packs should split. Its decision 6 sets the deadline: once a host holds data, an
object that moves between packs or is renamed needs a migration that nobody has built. The first
client (stage 66 step 9) is the gym, and it lists twelve packs, Shop among them.

The owner is moving towards composing products for several kinds of business. The first one after
the gym is agreed: the trades brief (`docs/domains/trades.md`, stage 89; a trades customer is lined
up). It installs Jobs (whole), Rostering, stock in a warehouse and in each van, and invoices. It does
not install Bookings (its visits are Jobs'), and it does not install Shop's storefront: its parts are
kept in stock and used on jobs, never sold. Insurance and law briefs exist as drafts. They are not
agreed, so this ADR justifies no split by them alone.

What the code holds today (counted on `main`, commit `e1dc2f0c1`):

- **Gym words in identifiers.** `bookings.coach` (57 files), the `coach` field on a series, a class
  and an appointment, tool inputs `coachId`, the tool `coachDay`, the permission `bookings:coach`,
  the error `no_coach_free`, and the pack role key `coach`. ADR 0990 makes Bookings, Programs and
  Rostering parts of one role through that key (40 files name it). Shop has a view `atTheGym`.
  Tool names and model-facing descriptions stay English beside the code (stage 86, Part H), so
  the assistant sees them whatever words a product uses.
- **The tier is not declared.** Courses requires Programs. Rostering, a general pack, declares a
  `coach` role so that a coach is rostered without a grant.
- **Optional parts exist for automations only** (`onlyWith`).
- **Stock is Shop's.** `shop.variant` holds `stock`. Shop has the `stockroom` role and the
  suppliers' fields, and stage 37 step 6 plans purchase orders, receipts and counts as Shop
  objects. Stage 37 step 14 (stock in several places, a place on every movement) waits for "a
  trades client who needs it". Such a client is now lined up.

## Decision

**1. Bookings does not split now.** Bookings keeps class types, series, classes, closures, bookings,
rooms, services and appointments. The agreed second domain needs neither half, so a split now would
rest on unagreed drafts. If a business that wants appointments without the timetable is agreed
after the gym holds data, it either installs Bookings with the timetable unused (as the gym installs
it for class types alone, ADR 0980) or pays for the object-move migration that ADR 0980 decision 6
describes. That choice is deliberate.

**2. The coach's gym words are renamed before the first client.** The neutral identifier is
**`staffmember`**: a staff member's profile as Bookings shows it, with a name, photo, bio and
optionally their account. It is not `practitioner`, which already names stage 43's outside caller
kind (ADR 0581). It is not `staff`, which is CONTEXT's signed-in user and also the user field that
Jobs and Rostering name. Renamed in one change:
- the object `bookings.coach` becomes `bookings.staffmember`, and the field `coach` (on a series,
  a class and an appointment) becomes `staffMember`. Tool inputs `coachId` become `staffMemberId`,
  `coachFilter` becomes `staffMemberFilter`, the tool `coachDay` becomes `staffMemberDay`, the
  error `no_coach_free` becomes `no_staff_member_free`, and the permission `bookings:coach` becomes
  `bookings:staffmember`;
- the pack role key `coach` becomes `staffmember` in Bookings, Programs and Rostering. It stays
  one key, so it stays one role (ADR 0990), and the gym product's glossary shows it as "Coach";
- Shop's view `atTheGym` becomes `inPerson`.
`class`, `classtype`, `booking`, `classList`, `cancelClass` and the rest stay. A class is a neutral
word (a yoga class, a workshop, a seminar), and stage 86's glossary already lists it as a neutral
default. Programs is a domain pack and keeps its own words (its assignment's `coach` field) except
the shared role key. Labels shown to people stay as they are until stage 78 step 10, which moves them
to glossary terms.

**3. The tier is declared and checked.** Every manifest says `tier: "general" | "domain"`.
`cos ext check`, the install and the lint refuse a general pack whose `requires` names a domain pack,
or that names a domain pack's object outside a part that needs it. `roles.json` carries each tier.
Programs is domain. Every other shipped pack is general, Jobs and Stock included. Courses has a
dated exception until stage 78 step 6.

**4. Optional parts are declared parts.** A manifest's `parts` holds named groups:
`parts: { <name>: { label, description, needs?: string[], switchable?: boolean, …contents } }`.
- The contents are anything a pack declares that may exist only sometimes: fields (on its own
  objects or on another pack's), relation fields and document refs, `permissions` (reads, writes,
  operations), grantable permissions and parts of roles, tools, views, record tabs, screens and
  portal sections (and, once stage 86 builds them, pattern bindings), dashboards, automations
  and document variants. Whole objects are not parts: an object a business may not want is the
  reason for a separate pack.
- **`needs`** names other packs. The part is on whenever every pack it names is installed and
  enabled, with no choice by anyone. This widens ADR 0812's `onlyWith`, which stays as shorthand
  for an automation's one-item part.
- **`switchable: true`** makes the part off unless the product lists it in
  `Product.features[packId]` (stage 91). With `needs` as well, it is on only when both hold. The
  product check refuses a name that is not a switchable part of that pack.
- **Names** match `^[a-z][a-zA-Z0-9]*$`, are unique within the pack, and are stable once released:
  a part that leaves is retired, as an object is, never reused.
- When a needed pack is installed later, or a product switches a part on, the host re-checks and
  reconciles every extension with a part waiting for it. ADR 0812 says it does not do this today;
  this changes that. When a part goes off, it is hidden (its tools, views, screens and permissions
  are gone; its fields are not read or written) and its data is kept.
- A part names the other pack's objects only inside itself. Outside a part, naming an object of a
  pack the manifest does not `require` is refused, as today.

**5. Name a capability, not another pack's object, where two packs would otherwise require each
other.** The host already does this for staffing's `kind`, `calendarEntry`, agreement points,
journey signals and `allowance.paidBy`, where a pack declares and the host joins. Three more:
- **Offers** reads what a discount may cover from the installed objects that declare `sellable`, not
  from a hard-coded list with gym labels (stage 78 step 8);
- **Rostering** declares only its own `team` role. Bookings' and Programs' `staffmember` role
  each carry Rostering's team permissions as a part that needs Rostering, so a coach is rostered
  without a grant and a trades business sees no coach role (step 17);
- **Stock** counts any object that declares `stock`, Shop's variant and its own part alike (decision 6).
Use a part, not a capability, where only one side would name the other. A capability is harder to
read than a relation, so it is used only where two packs would otherwise require each other.

**6. Stock leaves Shop as a general `stock` pack.** It holds **stock places** (the warehouse, each
van, a second site; a place may name the staff accounts who hold it, so a job can take from "the
van of the person on it"), **parts** (stocked and used, never sold), **transfers** (two movements in
one batch), **counts** with their differences, **receipts**, **purchase orders** and **suppliers**.
Stock per place is the host's (`stock` and `stockMoves` with a place on every movement, stage 37
step 14, built first). Any object that declares `stock` is counted per place. Neither Shop nor Stock
requires the other:
- **Shop without Stock** counts its variants in one place, as built.
- **Shop with Stock** counts its variants at Stock's places, through a part of Shop that needs
  `stock`: a sale takes from the till's place, the online shop sums the places, and purchase orders
  and receipts for variants are Stock's.
- **Jobs with Stock**: a material line takes a part off the van of the crew member on the visit,
  through a part of Jobs that needs `stock`.
- Shop's `stockroom` role, its suppliers' fields and stage 37 step 6's purchase orders, receipts,
  counts and write-offs become Stock's. They are built in Stock, not in Shop.
Nothing holds stock-place data today, and the gym's Shop stock is not live, so the move is plain.
**It must land before the gym holds Shop stock** (stage 66 step 9). After that it needs the
object-move migration.

**7. Memberships keeps `requires: ["bookings"]`** until a business without a timetable asks.
Dropping it later moves no data: its class-type and service limits become parts that need
Bookings. **Jobs stays one general pack.** Whether a law matter or an insurance claim is a Jobs job
or an object of its own is stage 89's call (archetypes).

**8. Per-client wording is not built.** Words are the product's (ADR 1002), so stage 78 step 9 is
superseded. Step 10 moves the general packs' labels to glossary terms, and the gym product's
glossary gives back today's words.

## Consequences

- Step 3 is one mechanical change across Bookings, Programs, Rostering and Shop, the client hooks,
  blocks, e2e specs, previews, runner and core tests, demo data, `products/gym`, `roles.json`, the
  staff contract and the docs. Local and e2e databases made before it are reset, as after step 2.
  The staging demo gym is seeded again. No deployed client holds a coach.
- A pack has one way to say "only sometimes". Stage 91's product features and the widened
  `onlyWith` are the same declaration, read by one check.
- The trades product installs Jobs, Rostering, Stock and Equipment with no Shop, no Bookings and no
  coach role.
- Stage 37's design ("one Shop pack holds the catalogue and the stock") is amended: the catalogue
  is Shop's and the stock is Stock's.

## Rejected

- **Splitting Bookings now** (classes or appointments into their own pack): justified only by the
  unagreed insurance and law drafts.
- **Keeping the ids and relabelling through the glossary**: tool names, role ids and model-facing
  descriptions would keep gym words for every business, and renaming later needs a migration.
- **`practitioner`, `staff`, `instructor`, `provider`, `host`** as the coach's identifier: each
  already means something else here, or is a teaching word.
- **A `with: { <pack>: {...} }` block** keyed by the other pack: it cannot hold a part a product
  switches, and a part that needs two packs would have no single key.
- **Stock staying in Shop**: trades would install a storefront it never uses, and Shop's purchase
  orders and counts would be built for variants only.
- **Stock places as a core base record**: the places, transfers and counts are a pack's objects
  over the host's `stock` behaviour, like every other pack.

## Note, 2026-12-03 (stage 78 step 5 built)

Decision 4 is built as written, with what the build had to settle:

- **What is live is the merge.** The install merges the parts that are on into the manifest and
  stores that as `core_extensions.manifest`, so every reader of the manifest (tools, views,
  screens, permissions, roles, the automation registry, the reconciler) sees only what is on with
  no change of its own. The declaration (`declared`), the product's `features` and `parts_on` are
  kept beside it (migration 1810).
- **The features come from the host.** `ShippedExtension.features` carries a pack's switchable
  parts from the client's product to `extension.install`, as the host passes its packs; no person
  switches a part. Stage 91 step 4 fills it from `Product.features` and `COS_ADDITIONS`. Until
  then every switchable part is off. (Note 2026-12-03: stage 91 step 4 built; a part the product
  retires stays on where it was on, ADR 1160's note of that date.)
- **A part that turns on and fails its check refuses the change.** Installing or enabling a pack
  re-checks the extensions with a part that needs it in the same batch; one that fails (it names
  an object the pack does not have) refuses the install or enable, naming the extension and part,
  rather than leaving the part off unseen. `cos ext check` checks every part whose packs are
  beside it, switchable ones too, so a shipped pack cannot reach a deployment that way.
- **Kept means kept.** An off part's fields are hidden like a removed field's, but
  `extension.dropHidden` never drops them.
- **`onlyWith` stays as built** (ADR 0812): its automation is in the registry and `waiting` while
  the other pack is missing, and `broken` names what it misses once that pack is there. An
  automation inside a part is instead absent while the part is off.
- **Not followed:** a quarantined pack does not turn parts off (its tools are refused anyway), and
  a part that adds to a role accounts already hold is not asked to be confirmed as a pack install
  is (ADR 0990); no shipped pack declares one yet (stage 78 step 17 will).

## Note, 2026-12-22 (stage 105 step 2: the Stock pack's id)

Decision 6 names the pack `stock`. It cannot have that id: a pack's id is the namespace of its
permissions, and the namespace of every core permission is reserved (`CORE_PERMISSION_NAMESPACES`,
the stage 44 review), `stock:adjust` among them, so a pack can never declare a core permission as
its own. The pack is built as `stockkeeping` (`packs/stockkeeping`, objects `stockkeeping.place`,
`.holder`, `.part`, `.stocktake` and `.countline`, permission `stockkeeping:count`). Its label, and
every word a person reads, is still "Stock". The `stockroom` role is the pack's
(`stockkeeping.stockroom`); Shop keeps its own until its counts move across (stage 78 step 15).

Rejected: letting a shipped pack take a reserved namespace when none of its permissions collides
(it weakens a rule a security review asked for, to save a name); `inventory` (the glossary keeps
that word out).

## Note, 2026-12-25 (decision 6: how a variant is counted with Stock)

A variant is not itself kept at Stock's places. A person ties it to a part, and there is one number,
the part's ([ADR 1930](1930-a-thing-sold-is-counted-as-one-of-stocks-parts.md)). It is done record by
record, not by installing both packs, and Shop's own part for it is not needed. Neither pack requires
the other, as decided here. Purchase orders, receipts and the suppliers' fields have not moved.

## Note, 2026-12-25 (stage 78 step 6: a document variant whose part goes off)

A part may add a variant to a document (Courses' session lesson). When the part goes off, documents
saved with that variant stay as they are, and a reader is given them without those entries: a list
entry of a kind the schema no longer has is left out before the document is checked and its hidden
parts removed (`redactDocument`, `packages/sdk/src/document.ts`). Without this a student would lose the
whole course, because a document that does not match its schema is read as empty. Only an entry of a
list whose kind is unknown is dropped. Any other mismatch still reads as empty. Saving is unchanged: the
host refuses a document that holds a variant it does not have.

## Note, 2026-12-25 (issue #1152: when a document's schema changes)

What a published version shows is worked out from the schema of its documents, so the two are kept in
step whenever that schema changes: a part turning on or off, and an upgrade or rollback that adds,
changes or drops what a part (or the pack itself) puts in a document. The host compares the schema of
the object's published documents before and after, and when it differs it lists the media of every
current version again, a page at a time and writing only what differs, and moves the public's cache on.
An object that keeps no versions any more lists none.

A publish and such a change can land together. Whichever commits second is refused as a conflict
(`moved_meanwhile`) and is done again: a publish checks that the object's fields are as it read them,
and the change checks that the versions it read are still the current ones. So switching a pack on, or
a deploy's install, can be refused because someone published in that moment. Rejected: letting it
through and listing the media after the commit (a failure between the two would leave a video that
does not play, with nothing to say so).

Switching off a pack that was quarantined turns off the parts that wait on it, as switching off a
running one does.

**Amended 2026-12-25** (stage 170): Offers declares a part for Memberships (`whoPlans`, `plans` and
`giftPass` on an offer). Without Memberships the fields are not there and the editor does not ask.

**Amended 2026-12-25 (stage 147).** A part's field on the pack's own object may say `readWith:
["signedIn"]` or `["customerVia"]`. The object's declaration cannot list a field that is there only
while the part is on, so until now a customer could not read one. Merging the part adds the field to
that declaration's `read`, on the records it already opens. The object must have the declaration.
Levels uses it for the number of classes a level needs.
