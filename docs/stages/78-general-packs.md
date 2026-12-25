# Stage 78: General packs

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/architecture.md`](../architecture.md) (Packs,
blocks and client apps; the Bookings, Memberships, Programs and Courses paragraphs),
[`CONTEXT.md`](../../CONTEXT.md) (Pack, General pack and domain pack, Class type, Behaviour), ADRs
[0980](../adr/0980-general-and-domain-packs.md), [1130](../adr/1130-neutral-identifiers-declared-parts-and-the-stock-pack.md), [0478](../adr/0478-the-courses-pack.md),
[0812](../adr/0812-an-automation-that-runs-only-with-another-pack.md),
[0504](../adr/0504-the-bookings-pack.md), [0505](../adr/0505-window-numbers-through-two-relations-and-settings.md),
[0511](../adr/0511-the-memberships-pack-and-passes.md) and
[0611](../adr/0611-one-host-a-database-per-client.md); issue #545; code: `packs/*/index.ts`
(`requires`, `fields`, relations), `packages/sdk/src/manifest.ts` (`validateManifest`),
`packages/core/src/extensions/install.ts` (`requires` at install),
`packages/create-composable-os/src/client-repo.ts` (`requiredPacks`).

Status: **steps 1 and 2 spec agreed (the owner's decisions of 2026-11-27); steps 3 to 17 settled
and spec agreed (owner, 2026-12-03); steps 18 and 19 agreed (owner, 2026-12-25)** (ADR
[1130](../adr/1130-neutral-identifiers-declared-parts-and-the-stock-pack.md)).

## Goal

The general packs (Bookings, Memberships, Courses, Rostering, Daily checks, Equipment, Forms,
Content, Shop, Offers, Deals, Leads, Ticketing, Knowledge) install in a business that is not a gym,
without the gym's own pack, Programs (the exercise bank and training), and without gym words. A
gym is general packs, plus Programs, plus gym wording. The second kind of business is trades (the
agreed brief, stage 89): it installs Jobs, Rostering, Equipment and stock in a warehouse and in each
van, with no gym residue in identifiers, tool names or what the assistant reads, and no Shop. All of
it lands before the gym holds data in these packs (ADR 0980 decision 6).

## What exists today (from the code, before step 2)

- **Bookings required Programs** (`packs/bookings/index.ts`), only because the class type was
  Programs' object (`programs.classtype`); Bookings added its rules to it as fields on another
  pack's object (`fields: { "programs.classtype": … }`, ADR 0505).
- **Memberships required Programs and Bookings**: `classTypes` related to `programs.classtype`,
  `services` to `bookings.service`, and its holders are spent by Bookings' bookings and
  appointments.
- **Courses requires Programs and Content**: Programs for the session lesson (a variant of its
  outline document, `x.programs.assign`, grants on Programs' objects), Content for the rich text
  blocks its player draws. Video and text lessons need neither.
- **Leads names Deals' objects** without declaring `requires`; both are general.
- **Nothing else requires another pack.** Rostering reads classes through core's `staffing.*`
  (the `staffed` behaviour), not through Bookings; Offers names other packs' objects as strings
  checked only against packs installed beside it.
- **`cos deploy` installs a listed pack's requirements silently** (ADR 0478, amended), followed to
  the end, from the release's `roles.json`.
- **An optional part exists for automations only** (`onlyWith`, ADR 0812). A field, relation,
  permission, tool, view or document variant that exists only with another pack has no
  mechanism; naming an object of a pack that is not installed refuses the install.
- **Nothing moves an object between packs.** `renamedFrom` on an object is local to its extension.
- **No label overrides.** Editable select options aside (ADR 0246), every word is in the release:
  object and field labels, tool descriptions, routine mail, blocks. Gym words are also in
  identifiers (`bookings.coach`, `bookings.class`, role `bookings.coach`, tools `classList`,
  `coachDay`).
- **No host holds data in these packs.** The first client has nothing in staging or live (stage
  46, decision 21); stage 66 step 9 (the first client) is not built; the site says Bookings,
  Memberships and Programs are "built, not yet live" (`apps/marketing/SITE.md`).

## Decided by the owner (2026-11-27)

| # | Decision |
| --- | --- |
| 1 | **Two tiers.** Packs are general or domain. A domain pack may require a general pack; a general pack never requires a domain pack. Where two packs work together, the extra parts exist only when the other pack is installed (later platform work). Wording becomes configuration, settable per client on a host of many clients (later platform work). Rules stay in behaviours |
| 2 | **Class types live in Bookings.** A gym gets Bookings installed from day one, unused except for class types until it books classes on the platform. Programs requires Bookings |
| 3 | **The class type moves before any client holds data in these packs.** None does, so it is a plain move with no data migration. The ADR says so, and what a host holding data would need |
| 4 | **Identifiers such as `bookings.coach` are not renamed in step 2.** Renaming is step 3, with its open question |

## Decided by the owner (2026-12-03)

Interview of 2026-12-03, recorded in ADR 1130. It used the agreed trades brief (stage 89,
`docs/domains/trades.md`) as the second domain. The insurance and law drafts are not agreed and
justify no split on their own.

| # | Decision |
| --- | --- |
| 5 | **No Bookings split now.** Bookings keeps classes and appointments. Trades needs neither half (its visits are Jobs'). A later split pays for the object-move migration, or the business installs Bookings with the timetable unused |
| 6 | **Rename the gym words now**, before the first client: the coach and everything that names it. `class`, `classtype` and `booking` stay (neutral words) |
| 7 | **The coach's neutral identifier is `staffmember`** (`practitioner` already names stage 43's outside caller kind) |
| 8 | **Memberships keeps `requires: ["bookings"]`** until a business without a timetable asks; dropping it later moves no data |
| 9 | **Jobs stays one general pack.** Whether a law matter or an insurance claim is a Jobs job waits for stage 89 (archetypes) |
| 10 | **Stock leaves Shop as a new general `stock` pack**: stock places (the warehouse, each van), parts, transfers, counts, receipts, purchase orders and suppliers. Anything with the `stock` behaviour is counted per place; neither Shop nor Stock requires the other |

## The design in one page

- **The tier test:** would a business of a different kind install this pack unchanged? Words do
  not decide it (they are the product's, ADR 1002); objects and rules do. Programs is the one
  domain pack. Every other pack is general, Jobs and Stock included. The tier is declared in the
  manifest and checked (step 4).
- **The rule:** domain → general is allowed; general → domain never; general → general only where
  it is the pack's purpose (Memberships pays for Bookings' bookings; Leads converts into Deals).
- **No parent pack:** the host's behaviours and the base records are the shared layer (ADR 0980,
  decision 3).
- **Identifiers are neutral before the first client.** The coach is `bookings.staffmember` and the
  shared role key is `staffmember`; the gym's glossary says "Coach" (step 3, step 10).
- **Optional parts are declared parts** (step 5): a manifest's `parts` holds named groups, each on
  when the packs it `needs` are installed, or when the product switches it on (`switchable`,
  listed in stage 91's `Product.features`).
- **A capability, not another pack's object, where two packs would otherwise require each other**,
  as the host already does (staffing's `kind`, `calendarEntry`, agreement points,
  `allowance.paidBy`): Offers reads the installed `sellable` objects (step 8); Rostering names no
  other pack's role (step 17); Stock counts any `stock` object (step 14).
- **Splits only where an agreed second domain needs half a pack.** Stock out of Shop is the one
  today (trades). Bookings and Jobs stay whole.

### Declared parts (step 5)

```ts
parts: {
  sessionLesson: {
    label: "Training sessions as lessons",
    description: "A lesson that is a training session, assigned to the student.",
    needs: ["programs"],           // on whenever Programs is installed and enabled
    fields: { /* on own or another pack's objects */ },
    permissions: { read: ["programs.program"], operations: ["x.programs.assign"] },
    tools: { /* … */ },
  },
  waitlist: {
    label: "Waiting lists",
    description: "…",
    switchable: true,              // off unless the product lists it in features.bookings
  },
}
```

- **Contents:** fields (own objects or another pack's), relation fields and document refs,
  permissions (reads, writes, operations), grantable permissions and parts of roles, tools, views,
  record tabs, screens and portal sections (and pattern bindings once stage 86 builds them),
  dashboards, automations and document variants. **Not whole objects:** an object a business may
  not want is a reason for a separate pack.
- **`needs`**: other pack ids. On whenever all are installed and enabled, with no choice by anyone.
  An automation's `onlyWith` (ADR 0812) stays as shorthand for the same thing.
- **`switchable: true`**: off unless the product lists the part's name in
  `Product.features[packId]` (stage 91). With `needs` too, on only when both hold. The product check
  refuses a name that is not a switchable part of that pack.
- **Names:** `^[a-z][a-zA-Z0-9]*$`, unique in the pack, stable once released (a retired part's
  name is never reused; the product check's release history covers parts).
- **On and off:** installing a needed pack, or switching a part on, re-checks and reconciles every
  extension with a part waiting for it. Off (a needed pack disabled, or the product drops the
  part): its tools, views, screens and permissions are gone, its fields are neither read nor
  written, and its data is kept.
- Outside a part, naming an object of a pack the manifest does not `require` is refused, as today.

### The Stock pack (steps 14 to 16)

- **Objects:** `stock.place` (a name, a kind such as warehouse, vehicle or site, an optional
  location, and the staff accounts who hold it), `stock.part` (stocked, never sold: a code, a unit,
  a cost, a reorder point, a supplier), `stock.transfer`, `stock.count` with its lines and
  differences, `stock.receipt`, `stock.order` (a purchase order) and its lines. Suppliers are
  Organisations, as Shop's are today.
- **Rules are the host's:** stock per place (`stock` and `stockMoves` with a place on every
  movement, stage 37 step 14, built first), so the database refuses taking past what that place
  holds; a transfer is two movements in one batch; a count records its differences as movements.
- **Any object that declares `stock`** is counted per place: Stock's part, and Shop's variant
  when both packs are installed (a Shop part that `needs: ["stock"]`). Shop alone keeps one place,
  as built.
- **Jobs with Stock:** a material line takes a part off the van of the crew member on the visit (a
  Jobs part that `needs: ["stock"]`).
- **From Shop:** the `stockroom` role, suppliers' fields, and stage 37 step 6's purchase orders,
  receipts, quick stock-in, counts and write-offs are built in Stock.

## Out of scope

- A second solution page on the site, until a business of another kind is real (step 11).
- Data-only export and import (issue #532): noted, not on this path.
- Splitting Bookings or Jobs (the owner's decisions 5 and 9, 2026-12-03). Jobs is **general**
  and stays one pack; only step 16 adds a part to it.
- Insurance and law packs: their briefs are unagreed drafts (stage 89).
- Stock in several places as host rules: stage 37 step 14's (platform), which step 14 here needs.
- How a product lists its switchable parts: stage 91 (`Product.features`), against step 5's
  `parts`.

## Acceptance criteria

Per step; a step is done when its criteria hold.

**Step 1 (the ADR and this spec).**
1. ADR 0980 states the tiers and their test, the dependency rule, why there is no parent pack, the
   class type in Bookings and why, the plain move and what a host with data would need, and what
   is left for later.
2. ADRs 0448, 0478, 0504, 0505, 0511, 0812 and 0889 carry dated notes; none is rewritten.
3. `CONTEXT.md` defines general and domain packs; the class type entry names `bookings.classtype`.

**Step 2 (the class type moves).**
1. `bookings.classtype` is Bookings' object with name, order, colour and the booking, waitlist,
   reminder, drop-in, staff-only and pay-minute fields; `programs.classtype` and Bookings' fields on
   another object no longer exist.
2. Bookings declares no `requires`; Programs `requires: ["bookings"]`; Memberships
   `requires: ["bookings"]`; Courses is unchanged.
3. Installing Programs before Bookings is refused and names Bookings; Bookings installs alone with
   its class types and none of Programs' objects; Memberships installs beside Bookings with no
   Programs.
4. `cos deploy` for a product listing only Programs installs Programs and Bookings; only Bookings,
   Bookings alone; Memberships, Memberships and Bookings; Courses, Courses, Programs, Bookings and
   Content.
5. Everything that named the old object names the new one: Bookings' tools, automations and
   dashboard SQL, Programs' tools and hooks, Rostering's tool description, `cos programs import`,
   the runner tests, the e2e specs, previews, the staff contract and `roles.json`, the generated
   docs, the pack overviews, `CONTEXT.md` and `docs/architecture.md`.
6. No core migration; core's staffing reads the kind object from the relation, so it follows.
7. `pnpm cos ext check` and `pnpm cos ext test` pass for Bookings, Programs, Memberships, Courses
   and Rostering.
8. Routine mail's tie to the run's record ignores a read-only relation (ADR 0590, amended): a run
   about one booking is refused mail about another member's booking that only shares its class
   type, and prepares mail about another booking of the same class (both tested in
   `apps/runner/test/routine-mail.test.ts`).
9. **A local or e2e database that held `programs.classtype`** (made before this step) is reset:
   the move has no migration, so delete the app's persisted local state (`apps/app/.wrangler/state`)
   and let `pnpm dev` or the e2e run make it again. No deployed host
   held the object.

**Step 3 (the coach's identifiers).**
1. `bookings.coach` is `bookings.staffmember`. The field `coach` on a series, a class and an
   appointment is `staffMember`. Tool inputs `coachId` are `staffMemberId` and `coachFilter` is
   `staffMemberFilter`. The tool `coachDay` is `staffMemberDay`, the error `no_coach_free` is
   `no_staff_member_free`, the permission `bookings:coach` is `bookings:staffmember`, and helpers
   such as `firstFreeCoach` follow.
2. The pack role key `coach` is `staffmember` in Bookings, Programs and Rostering: still one role
   (ADR 0990), stored as `<pack>.staffmember`. Shop's view `atTheGym` is `inPerson`.
3. Everything that named them names the new ones: tools, automations, routine mail, dashboard SQL,
   `staffed`, `occupies` and `unique` declarations, the client hooks and blocks, `apps/app`, the
   e2e specs, previews and pictures, the runner and core tests, `packages/demo-data`,
   `products/gym` (lists and tabs), `roles.json`, the staff contract, generated docs, pack
   overviews, `CONTEXT.md` (the **Coach** entry becomes the role's gym label) and
   `docs/architecture.md`.
4. Labels shown to people are unchanged ("Coach"); step 10 moves them to glossary terms. Programs'
   own `coach` field on an assignment stays (a domain pack's word).
5. No core migration. Local and e2e databases made before the step are reset, and the staging demo
   gym is seeded again. `git grep -P 'bookings\.coach\b|bookings:coach|coachDay'` finds only ADRs
   and specs that record the history.
6. `pnpm cos ext check` and `pnpm cos ext test` pass for Bookings, Programs, Rostering, Memberships
   and Shop.

**Step 4 (the tier, declared and checked).**
1. A manifest declares `tier: "general" | "domain"` (contract version unchanged or bumped, as the
   contract's rules say); a shipped pack without one is refused by the lint.
2. `cos ext check` and the install check refuse a general pack whose `requires` names a domain
   pack, or which names a domain pack's object outside a part that needs it, with a message naming
   both.
3. `roles.json` carries each pack's tier. Programs is `domain`; every other shipped pack is
   `general`.
4. Courses is the one known breach until step 6: it carries an explicit, dated exception, removed
   by step 6.

**Step 5 (declared parts).**
1. The manifest's `parts` (the design above) is in the SDK's schema and `validateManifest`, with
   the name rule, `needs`, `switchable` and every kind of content listed there. An automation's
   `onlyWith` is read as a one-item part with the same meaning.
2. A part's contents may name objects of the packs it `needs`; outside a part, naming an object of
   a pack not `require`d is refused, as today.
3. Installing a needed pack re-checks and reconciles every extension with a part waiting for it
   (amending ADR 0812). Disabling it, or the product dropping a switchable part, hides the part's
   tools, views, screens, record tabs, permissions and fields and keeps their data; turning it back
   on shows them with the data.
4. `roles.json` lists each pack's parts with `needs` and `switchable`, for stage 91's product check.
5. A test installs a pack with a part before and after the needed pack, with it disabled, and
   with a switchable part on and off.

**Step 6 (Courses).** The session lesson is a part that `needs: ["programs"]`; Courses drops
`requires: ["programs"]`. The rich text renderer is a base block, so Courses and Knowledge drop
Content. A product listing Courses gets neither Programs nor Bookings. Step 4's exception is gone.

**Step 7 (Programs, optionally).** If a coach-only business appears, Programs' link to Bookings'
class type becomes a part that needs Bookings, and `requires` goes.

**Step 8 (Offers).** What a discount may cover is read from the installed objects that declare
`sellable`, with their labels, not from a hard-coded list (`SOLD_OBJECTS`) with gym labels. A test
installs Offers beside Shop alone and beside Bookings alone and sees only that pack's objects.

**Step 9.** Superseded: words are the product's (ADR 1002, stage 81); see the note below.

**Note, 2026-12-01 (the owner):** per-client labels are superseded. The owner decided that menu
wording belongs to the product, never a client ([stage 81](81-products.md),
[ADR 1002](../adr/1002-products-built-once-added-to-or-bespoke.md)): every client of a product has
its words, and a client that needs other words is a bespoke product. So step 9 as first written
(label overrides stored per client, and question 3 on who may change them) is not built.

**Step 10 (neutral strings).**
1. The general packs' object, field, role and option labels and their person-facing messages use
   glossary terms (`{term:staffmember}`, stage 86 Part H) wherever a word depends on the kind of
   business. The gym product's glossary gives back today's words exactly ("Coach", "member").
2. Model-facing descriptions (tools, operations, objects) stay English beside the code and say
   "staff member", "customer", "class" rather than "coach", "member" or "gym". The assistant gets
   the product's glossary in its instructions (question 4's answer).
3. A lint (stage 86's glossary lint, extended to manifests' model-facing descriptions of general
   packs) refuses "coach", "gym" and "member" (as a person) in a general pack's descriptions.

**Step 11 (site and skills).** `SITE.md` and the site's pieces, the docs overviews and the
`write-extension` and `start-client-app` skills describe tiers, declared parts and the Stock pack;
a second solution page only when a trades client is real.

**Step 12 (data-only import, issue #532).** Noted only.

**Step 13 (routine mail's tie made explicit).** The read-only rule (step 2) is a proxy: a mail kind
declares which relation ties a record to the run's (Bookings' booking: `class`), or at least the
field must be the sending extension's own; Forms (`form`) and Ticketing (`event`, `tickettype`)
are as broad today. A test per pack shows a record tied only by another relation is refused.

**Step 14 (the Stock pack).**
1. `packs/stock` (`tier: "general"`, no `requires`) with places, parts, transfers, counts and
   receipts as in the design above, each rule a behaviour: a part's stock per place (stage 37 step
   14), a transfer refused whole when the source place holds too few, a count's differences recorded
   as movements.
2. A place may name the staff accounts who hold it. A transfer and a count are of one place; a
   receipt goes into one place.
3. The `stockroom` role is Stock's (receives, transfers, counts; no prices to change, no people).
4. Tools for receiving, transferring, counting and the stock of a place or of a part across
   places; tests for each; a docs overview; staff screens chosen in a mockup the owner agrees
   (ADR 1081) and built as stage 86's patterns allow.
5. A product listing Stock alone installs Stock alone.

**Step 15 (Shop's stock moves to Stock).**
1. Shop's `stockroom` role, its suppliers' fields on a variant (supplier, reorder point and
   quantity) and its `stock` view become Stock's, or a Shop part that needs Stock where they are
   about a variant. Shop alone counts in one place, as built.
2. With Stock installed, Shop's variant is counted at Stock's places (a Shop part that
   `needs: ["stock"]`): a sale takes from the till's place, the online shop sums the places, and
   purchase orders and receipts cover variants as well as parts.
3. Stage 37 step 6 (purchase orders, receipts, quick stock-in, counts, write-offs, `draftReorder`,
   `sendPo`) is built here, in Stock, for any stocked object. Stage 37 carries a dated note and
   its step 6 is superseded.
4. It lands before the gym holds Shop stock (stage 66 step 9).

*2026-12-25 (ADR 1930):* point 2 is met by counting a variant as one of Stock's parts, tied one at a
time, not by keeping variants at places. Shop's `stock` view and its `stockroom` role stay Shop's. Points
1 (the suppliers' fields) and 3 are step 20.

**Step 16 (Jobs takes parts off the van).** With Stock installed, a Jobs material line names a part
and takes it off the place held by the crew member on the visit (a Jobs part that
`needs: ["stock"]`, a `stockMoves` remove). Voiding the line puts it back. A line with no van
(nobody holds a place) is refused with a message naming the crew member.

**Step 17 (Rostering names no other pack's role).** Rostering declares only its `team` role.
Bookings' and Programs' `staffmember` role each carry Rostering's team permissions as a part that
`needs: ["rostering"]`. A coach is still rostered without a grant; a business with Rostering and
no Bookings or Programs is offered no staff member role.

## Dependencies

Step 2 needs step 1. Steps 3 and 4 need step 2. Step 5 needs step 1. Steps 6 and 7 need step 5.
Step 8 needs step 1. Step 10 needs step 3 and stage 86 step 1 (its foundations: the formatter, message
files and `Product.glossary`). Step 11 needs steps 3, 4 and 14. Step 14 needs steps 4 and 5 and
stage 37 step 14 (stock per place, platform). Step 15 needs step 14. Step 16 needs steps 5 and 14.
Step 17 needs steps 3 and 5.

**Before the first client's install (stage 66 step 9):** steps 3 and 15. After it, a renamed
identifier or stock moved out of Shop needs a migration that does not exist (ADR 0980 decision 6).

**With the other approaches (2026-12-03):**
- Stage 91 (the product as a composition spec) reads step 5's `parts`: `Product.features[packId]`
  lists switchable parts, and its product check refuses any other name. Step 5 does not wait for
  it; stage 91's features step waits for step 5.
- Stage 86 (and the declared screen patterns amending it): a part may carry pattern bindings beside
  screens once they exist; step 10 uses its glossary; step 14's screens use its patterns.
- Stage 89 (archetypes and domain briefs): the trades brief justifies step 14; whether Jobs splits
  for a matter or a claim is stage 89's to raise.
- Stage 37: its step 14 is built before step 14 here; its step 6 is built here as step 15.

## Migrations and numbers

Block CG: migrations 1530–1549, ADRs 0980–0989 (steps 1 and 2; step 2 used no migration). Block
CV: migrations 1810–1829, ADRs 1130–1139 (steps 3 to 17; ADR 1130 written). Step 5 may need a core
migration (the parts on or off per installed extension); steps 3, 4, 6 to 8 and 14 to 17 expect
none (pack tables come from the reconciler). Stock per place is stage 37 step 14's migration.

## Suggested build order

| # | Step | Kind |
| --- | --- | --- |
| 1 | The ADR (tiers, the rule, no parent pack, class type in Bookings) and this spec | docs |
| 2 | Move `programs.classtype` to `bookings.classtype`; Bookings requires nothing, Programs and Memberships require Bookings | pack, `cos` import |
| 3 | The coach's identifiers: `staffmember` | pack, client, tests |
| 4 | The tier in the manifest, checked by `cos ext check`, the install and the lint; in `roles.json` | platform |
| 5 | Declared parts (`parts`, `needs`, `switchable`), reconciled when the other pack arrives | platform |
| 6 | Courses: the session lesson a part needing Programs; the rich text renderer a base block | pack, blocks |
| 7 | Programs: Bookings optional, if a coach-only business appears | pack |
| 8 | Offers: what a discount covers from the installed sellable objects | platform, pack |
| 9 | Superseded: words are the product's | — |
| 10 | General packs' strings neutral; the gym product's glossary gives the words back | pack, core |
| 11 | The site, docs and skills | docs, site |
| 12 | Data-only import (issue #532) | platform, noted |
| 13 | Routine mail's tie declared by the kind, not read from read-only | platform |
| 14 | The Stock pack: places, parts, transfers, counts, receipts | pack |
| 15 | Shop's stock moves to Stock; stage 37 step 6 built in Stock | pack |
| 16 | Jobs takes a part off the crew member's van, with Stock | pack |
| 17 | Rostering names no other pack's role | pack |
| 18 | Every general pack tried on a gym and a trades business (ADR 1910) | tests |
| 19 | One kind of board: a Pipelines card takes the staged archetype (ADR 1920) | refactor |
| 20 | Stock's purchase orders, receipts, quick stock-in and write-offs | pack |
| 21 | The platform's own stored words name no industry (ADR 1940) | refactor |
| 22 | The platform's own written words name no industry (ADR 1400) | refactor |

## Decided by this spec, open to override

- **`cos programs import` keeps class types.** `classtypes.csv` stays in the programs folder and
  writes `bookings.classtype` (Programs requires Bookings, so they are always there; a gym's
  converter does not change). A Bookings import, when stage 31 step 10 is built, may read the same
  file.
- **Bookings' class type keeps Programs' shape**: `navigation: "settings"`, `signedIn` read of name
  and order, the `users` icon; the booking rules stay readable through the class by the host, not
  by members directly.
- **`useClassTypes` stays in Programs' hooks.** Its only users are Programs' class-today blocks
  (a member's client reads `bookings.classtype` with `my.list`, staff with `record.list`, ADR 0889);
  Bookings' own blocks read class types through their tools (the timetable, the day). Moving it
  would change an import in every client app for no new reader; Bookings gains one when one of its
  blocks needs a list of class types.
- **The tier field and its check wait for step 4**: step 2 did not need them, and the check would
  fail on Courses until step 6.
- **The old fallbacks are gone**: tools no longer read `bookings.staffOnly` or
  `bookings.promotionMinutes` as a registry name on another pack's object; core still supports a
  field an extension adds to another's kind object (`payMinuteFields`), unused by shipped packs.

- **Declared parts are one mechanism** (step 5): a part with `needs` and a product's switchable
  part are the same declaration, read by one check; a `with: { <pack>: … }` block was rejected
  (ADR 1130).
- **Whole objects are never parts**: an object a business may not want is a reason for a separate
  pack, as Stock is.
- **A capability only where two packs would otherwise require each other** (Offers, Rostering's
  role, Stock); elsewhere a part that needs the other pack.
- **Memberships' tax code** (`GYM_DUES`, a gym membership's code) is the product's choice, not the
  pack's: it moves to the product's set-up when stage 91 builds it. Step 3 does not change it.
- **The coach's labels stay "Coach" until step 10**, so step 3 changes no screen's words.

## Questions for the owner

Answered on 2026-12-03 (ADR 1130):

1. **Memberships without Bookings:** keep `requires: ["bookings"]` until a business without a
   timetable asks (decision 8).
2. **Rename identifiers or relabel:** rename the coach's gym words now, as `staffmember`
   (decisions 6 and 7); `class` and the rest stay.
3. **Who may change wording:** superseded; words are the product's (ADR 1002).
4. **The assistant's descriptions:** stay neutral English beside the code; the product's glossary
   goes in the assistant's instructions (stage 86 Part H; step 10).
5. **Jobs:** general, one pack (decision 9).

Open: none for this stage. Insurance and law splits wait for their briefs to be agreed.

## Status

Steps 1 and 2 spec agreed (the owner's decisions of 2026-11-27). Steps 3 to 17 spec agreed (owner, 2026-12-03; ADR 1130). Each
build step changes its own line here (CONTRIBUTING.md, Working in parallel).

- **Step 1** — built — PR #549 — The ADR and this spec: ADR 0980, dated notes on ADRs 0448,
  0478, 0504, 0505, 0511, 0812 and 0889, `CONTEXT.md`

- **Step 2** — built — PR #549 — The class type moves to Bookings: `bookings.classtype`; Bookings
  requires nothing, Programs and Memberships require Bookings; no migration; routine mail's tie
  ignores read-only relations; the tier field (step 4) not added

- **Step 3** — built — PR #689 — The coach's identifiers: `bookings.staffmember` (object, with
  `renamedFrom: "coach"`) and the `staffMember` field on a series, a class and an appointment
  (`renamedFrom: "coach"`), the `staffmember` role key in Bookings, Programs and Rostering,
  `bookings:staffmember`, `staffMemberId`, `staffMemberDay`, `no_staff_member_free`, Shop's
  `inPerson` view; tool outputs say `staffMember`; labels unchanged ("Coach"); no migration
  (stored role names are not rewritten: local, e2e and the staging demo gym are made again)

- **Step 4** — built — PR #677 — The tier, declared and checked: `tier` in the manifest (contract
  version unchanged, an optional field), every pack declares one (Programs domain), the lint
  refuses a pack without (`scripts/check-pack-tiers.mjs`), `tierIssues` in `cos ext check` and the
  install check, `tiers` in `roles.json`, Courses' dated exception (`TIER_EXCEPTIONS`); no migration

- **Step 5** — built — PR #678 — Declared parts (`parts`, `needs`, `switchable`): the
  manifest's `parts` in the SDK's schema and `validateManifest` (`packages/sdk/src/parts.ts`), the
  live manifest the merge of the parts on, `reconcileWaiting` on install, disable and enable,
  `ShippedExtension.features` for stage 91, `roles.json`'s `parts`, migration 1810, dated notes on
  ADRs 1130 and 0812

- **Step 6** — in progress — branch `timoconnellaus/reuse-courses-alone` — Courses requires no other
  pack: the training-session lesson is a part that needs Programs, and the tier exception is gone.
  Deviation: the rich text blocks keep their names (`content-rich-text`, `content-native-rich-text`)
  instead of becoming base blocks, since client repositories hold copies under those names; `cos add`
  already brings them without Content (ADR 0708)

- **Step 7** — not built — needs: step 5, an owner decision — Programs without Bookings

- **Step 8** — not built — needs: step 1 — Offers' covered objects from what is installed

- **Step 9** — superseded — by stage 81 and ADR 1002: words are the product's (the owner,
  2026-12-01) — Per-client wording

- **Step 10** — built — PR #1144 — Neutral strings; the gym product's
  glossary gives the words back. Built on this branch (ADR 1400): the platform's terms and the
  formatter (`packages/sdk/src/messages.ts`, `@composable-os/sdk/messages`), `Product.glossary` in
  place of `Product.words` with its check, the Gym's glossary (member, coach, gym), labels filled
  when read (the schema registry and the installed manifests' readers, `inProductWords`),
  `places.mine`'s `glossary` and the app's `useGlossary`, the assistant told the product's words, a
  manifest refused a reference to no term, and a client's own product carrying its own glossary
  (`cos product copy`, `cos deploy`); no migration. It builds stage 86 step 1's glossary and
  formatter, which that step no longer needs to. Built on `timoconnellaus/reuse-first-four`
  (ADR 1400 as amended 2026-12-25): the general packs' labels, messages, notices and seeds, their
  blocks and the staff app moved to terms (point 1), compared with the Gym's words line by line;
  `setGlossary`, `say` and `packWords`; and the lint (point 3), whose list of old words left is the
  platform's own descriptions

- **Step 11** — not built — needs: step 3, step 4, step 14 — The site, docs and skills

- **Step 12** — not built — needs: an owner decision — Data-only import (issue #532)

- **Step 13** — not built — needs: step 2 — Routine mail's tie declared by the kind

- **Step 14** — built — PR #1033 — The Stock pack: built as stage 105 (`packs/stockkeeping`): parts,
  stock places, stocktakes, minimums and transfers. Receipts, purchase orders and suppliers are step 15's

- **Step 15** — built — PR #1147 — One count for a thing sold and used: a variant can be counted as one
  of Stock's parts (`stock.countAs`, ADR 1930, migration 2090), and a sale comes off a stock place.
  Not built: a screen for it, which needs a drawing the owner agrees. The rest is step 20

- **Step 16** — not built — needs: step 5, step 14 — Jobs takes a part off the crew member's van

- **Step 17** — not built — needs: step 3, step 5 — Rostering names no other pack's role

- **Step 18** — built — PR #1145 — Every general pack tried on a gym and a trades business (ADR
  1910): a journey for each (`products/src/testing/modules/`), run on both hosts in the products'
  suite with every answer read for its words (`modulesTest`), and a check that a new general pack
  has one. It found two faults, fixed with it: the core permissions' labels said "members" and
  "coaches" to every product, and Content's `categories` tool failed for staff. Not done: the real
  Tradies product, whose repository pins an earlier release

- **Step 19** — built — PR #1146 — One kind of board (ADR 1920): the staged archetype may leave out the
  lost reason, the default pipeline and what a stage requires, a Pipelines card takes it, and a
  shipped object with stages written by hand fails `products/test/staged-objects.test.ts`. No
  migration; no screen changes

- **Step 20** — not built — needs: step 15 — Purchase orders, receipts, quick stock-in and write-offs in
  Stock, and the suppliers' fields with them (step 15's points 1 and 3)

- **Step 21** — built — PR #1148 — The platform's stored words
  name no industry (ADR 1940): a note's level `coaches` is `carers` and an ask to agree made to the
  `gym` is made to the `business` (`me.agreements.askBusiness`). Migration 2100 rewrites them and is
  marked breaking. No screen changes
- **Step 22** — in progress — branch `timoconnellaus/reuse-core-words` — The platform's own words:
  core's operation descriptions say customer, staff member and business, what a person reads is
  filled with the product's word, and the word check covers core and every connection with none left
  to clear but the two themes' names. No migration; no screen changes
