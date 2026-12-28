# ADR 1000: Places and presets, how a business sees the admin

Status: accepted, 2026-11-30 (the owner's decisions in that day's interview on the first client's
staff app; the plan is `.kim/plans/2026-11-30-ghetto-staff-app-the-mental-model-for-the-menu-and-screens.md`
and the mockups are beside it in `.kim/mockups/`). **Not built.** Builds on ADRs
[0100](0100-stage-behaviour-and-object-contract-additions.md) (`navigation` on an object),
[0660](0660-pack-screens-in-the-admin.md) (pack screens and `nav.group`) and
[0980](0980-general-and-domain-packs.md) (general packs; wording is configuration). Amends 0100
and 0660, each with a dated note when this is built. Changes UI rules U1, U14 and U15 and adds U26
(`docs/ui-rules.md`).

## Context

The first client's staff app went to staging on 2026-11-29 with 12 packs. An admin's sidebar had
67 entries in 9 blocks, about three screens tall on a laptop and four on a phone:

- 15 core entries, the CRM's (Organisations, Suggested contacts, Duplicates), not a gym's;
- 30 under a heading "Extensions", one per object a pack declares, because an object's
  `navigation` defaults to `main` (ADR 0100);
- 20 pack screens under six headings each pack named for itself (`nav.group`, ADR 0660);
- Settings and System status.

A person's page had 18 tabs, two of them "Memberships". Settings was 28 cards and 13 set-up lists
with no grouping, and a pack's own settings were edited only under Settings → Extensions. Search
did not find pack screens.

The UI rules agreed the same day (U1 menus follow jobs, U2 one way in, U3 each role sees its own
menu, U14 never show the machinery, U15, U25) already said what was wrong. Nothing decided the menu
as a whole: it was the sum of what each pack declared, and a pack had no way to fit into anything
larger.

## Decision

**1. The menu lists places.** A place is what a person at this business goes to find, in the
business's words (Today, Classes, Members). A list of one kind of record is a tab or a link inside
its place, never a menu entry. Set-up lives in Settings. The machinery lives in Settings →
Platform, for admins.

**2. A preset per kind of business, in code.** A preset says which places a kind of business has,
what each holds (which pack screens and which lists, as tabs), their order, and which role sees
which. It is a typed file in the repository, shipped in the Worker, checked at build against the
screens and objects of every pack the release carries, and tested. A place whose packs a client has
not installed is left out of that client's menu. `gym` is the first. A client picks its preset
with one setting when it is added (stage 78 step 9 already plans this for wording).

**3. Words are per client, structure is not.** A client's own words ("Members" for People) are
stored in its database (ADR 0980 decision 5). A label is a string and cannot drift. The structure
is not stored per client.

**4. A pack offers and suggests.** A pack declares its screens and lists under neutral names and
suggests a default place for each, so a client with no preset still gets a sensible menu. A pack
no longer names a menu section of its own, and an object no longer enters the menu by default.

**5. The platform owns the rules, not the places:** no list of a record type in the menu, one way
in, a role's menu holds only what that role uses, set-up in Settings, machinery in Platform. Search
finds every place, tab and screen, and each by the name it had before.

**6. A record page follows the same model** (U26): a few tabs, each a question about the record. A
pack puts its list into a named tab rather than adding a tab of its own.

**7. Settings has three sections:** Your business (grouped like the menu, holding each pack's
set-up lists and its settings), People and access, and Platform. A person's own preferences
(notifications, the assistant's memory and voice, routines, theme) are in the account menu.
"Extensions" is "Installed features", in Platform only.

**8. The menu is flat for now.** Grouping places under areas of the business (Sales, Marketing,
Team) was drawn for a menu of 22 entries and left out, to refine later. A preset's format allows
groups with headings, so adding areas needs no further platform work.

### The gym preset

An owner (admin), in this order:

| Place | Holds |
|---|---|
| Today | What is on, tasks, what waits for you (approvals), today's checklists. The first screen |
| Classes | The timetable, appointments, bookings; a class's list and ticking who came; booking someone in |
| Members | Everyone, memberships, passes, and one "To review" tab (suggested contacts, duplicates), recent activity |
| Programs | Programs, the exercise bank, who has what |
| Courses | Courses, bundles, students |
| Events | Events, tickets |
| Shop | To send, items, stock, suppliers (the organisations list) |
| Inbox | As now |
| Payments | Orders, recurring payments, overdue |
| Team | Roster, time off, pay, procedures |
| Equipment | Equipment, faults |
| Website | Posts, help pages, forms, answers |
| Reports | The dashboards |
| Settings | Decision 7 |

A coach: Today, Classes, Members, Programs, My shifts, To read. The first client has no staffed
front desk, so the preset has no front-desk menu; the coach taking a class books people in and
ticks who came. Rostered staff and door staff keep the small shell of ADR 0660, with the same
names.

The Assistant leaves the menu (the "Ask AI" button opens it on every page). Trash and Automations
go to Settings → Platform. Home becomes Today (ADR 0874's operations, which no screen shows yet).

## Considered and rejected

- **One standard set of places for every business.** A general pack sits differently in different
  kinds of business: Bookings is "Classes" in a gym and "Appointments", the centre of the app, in
  a clinic. Places are a business's words and cannot live in the platform or in a general pack.
- **Each client's whole menu in its database.** It buys changing a menu without a release, which
  nobody needs: a menu is written at set-up. It costs drift (a stored menu names pack screens, and
  a renamed screen breaks every client's silently), the loss of the build check and of review, and
  an operation, validation and migrations that code does not need.
- **Each business arranges its menu by hand in the app.** Later, if a client asks (as ADR 0660
  already said).
- **Areas as separate workspaces to switch between.** An owner moves between classes, members and
  payments all day, and a switcher hides half the menu.

## Consequences

- A business no preset fits needs a new preset and a release. Presets are in the public
  repository and are named for a kind of business, never for a client.
- The platform work comes first: the preset and its build check, a pack's suggested place for a
  screen and for a list, a named tab on a record page that packs add to, a pack's settings shown
  under Your business, and search over places and screens. Then the gym preset, then each screen.
- Stage 78 step 9 (per-client wording and presets) and this share the preset and the setting that
  picks it, and are built together.
- The CRM product needs a preset of its own (`crm`), which keeps Organisations as a place.
- Every finding about a screen against this ADR cites the rule it breaks (U1, U2, U3, U14, U15,
  U25, U26).

## Note, 2026-11-30 (stage 79 step 12, part built)
- **The coach's menu is built**, but for Programs: Today, Classes (the desk's day view, which is
  the whole timetable and booking someone in, and the class list), Members (anyone by name with the
  basics), My shifts and To read. Programs has no tab a coach can use until a pack role may build
  client programs and add to the exercise bank: that reach is new platform work (a role writing
  records under conditions) with an ADR of its own, and until then the coach's menu has no Programs
  entry (U3).

## Note, 2026-12-01 (stage 79 step 12, built)
- **The coach's Programs is built** (ADR 1001): the exercise bank, where a coach adds exercises,
  and the builder, where they make client programs and change, publish and assign those they made
  or that a client they look after has. The coach's menu is the preset's whole: Today, Classes,
  Members, Programs, My shifts, To read.

## Amendments, 2026-12-01 (the owner's decisions)
- **Decision 3 is narrowed: words are the preset's, not the client's.** The owner withdrew a
  client's own words for places and tabs (stage 79 step 13, superseded): wording belongs to the
  preset, per kind of business, not per client, so nothing of the menu's words is stored in a
  client's database. A business that needs other words needs a preset of its kind. ADR 0980
  decision 5 (wording is configuration) stands for what it covers outside the menu.
- **The coach's two readings are decided**: the basics include the primary phone, and a coach
  reads and changes any client program as a shared template (ADRs 0436 and 1001 as amended).

## Amendment, 2026-12-02 (ADR 1090, the builder)
- **A business may lay out its own menu and words in the app, as a product of its own.** The
  owner decided that a business builds its own product in the builder (stage 87): starting from a
  product, it may change its menu and words, and its first such change makes it a product of its
  own (ADR 1002's bespoke case, made self-serve). Decision 3's concern (drift and lost review) is
  met the same way a repository meets it: the menu is a whole `Product` definition, checked by
  `checkProduct` at every change and at Publish, kept as published versions with History, and
  never edited row by row. A business that only adds still never changes its product's menu, and
  the Build link is drawn by the frame, outside any menu.

## Note, 2026-12-04 (stage 81, ADR 1002)
- **A preset is a product's menu.** Stage 81 step 2 moved `packages/presets` into the products
  package: the `gym` and `crm` presets are the `menu` of `products/gym/product.ts` and
  `products/crm/product.ts` (`defineProduct`), beside each product's `packs` (what the preset
  called `covers`, now with their requirements) and its words. `checkPreset` became `checkProduct`,
  and `currentPreset` became `currentProduct`. The [Products guide](../guides/products.md) replaces
  the presets guide.
- **A client picks its product, not a preset.** `COS_PRESET` is no longer a setting: a client
  names its product (`COS_PRODUCT`, step 3) and its menu is that product's; a pack it adds
  (`COS_ADDITIONS`) is placed where it suggests, as an uncovered pack always was. A client added
  before stage 81 reads its old `COS_PRESET` row until it is moved (step 5). A single-client
  deployment takes its host's `defaultProduct` (`crm` for the CRM; `preset`, its old name, still
  read), and its `COS_PRODUCT` var overrides it (step 6).
- **Decision 3 (no menu stored per client) has one more exception, ADR 1002 decision 5:** a
  bespoke client's product, `menu` in its own repository's `product.ts` (`cos product copy gym`),
  checked by `cos deploy` (`checkBespokeProduct`) and pinned by hash beside its own extensions
  (`COS_PRODUCT_DEFINITION`). It is still code in a reviewed repository, never edited row by row.
  On a client's own account this is built (step 6); on the shared host it is step 7, not built.

## Note, 2026-12-22 (ADR 1440)
- **A product may leave out one of the host's own pages** (`menu.without`,
  [ADR 1440](1440-a-product-leaves-out-a-host-page.md)): the menu puts it in no place and the
  command palette does not offer it. The gym leaves out Suggested contacts, so the Members row of
  the table above no longer holds it: a gym's People place holds Duplicates and Recent activity.
  Proposed, waiting for the owner's yes.

## Note, 2026-12-24 (stage 104 step 18)
- **A record screen may name its place in its tab.** `record.order` works as a record tab's does:
  lower first, 1 when left out, so a screen still follows the host's own summary or details (0)
  and leads the rest. Below 0 it stands above them. A job's quote does: its details are twenty-odd
  rows, and a person opens the job to see and send the quote.

## Amended 2026-12-25: a settings group may hold a screen (stage 152, [ADR 2123](2123-one-to-ones-in-bookings.md))

A product's `menu.settings.<place>` takes `screens` beside `packs` and `lists`: a screen something is
set up on is a page of those settings and in no menu. The product check holds each to one place.

## Amended 2026-12-26: the menu has areas ([ADR 2700](2700-one-side-menu-behind-a-switch.md))

Decision 8 (a flat menu) is replaced. A product's `menu.sideMenu` puts what its places hold on pages
in areas, two levels and never a third. A place is still where a pack's screens and lists are put and
what a role may open; the side menu draws from it. Every business has it (amended 2026-12-27).
