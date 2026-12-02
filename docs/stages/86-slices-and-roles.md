# Stage 86: Slices, object roles and words in files

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/ui-rules.md`](../ui-rules.md) (U1 to U3, U20,
U25, U26 and the new U28 to U32), [`docs/screen-standards.md`](../screen-standards.md), ADR
[1080](../adr/1080-slices-object-roles-and-words-in-files.md) (the decisions this stage builds,
accepted), ADRs [1000](../adr/1000-places-and-presets-how-a-business-sees-the-admin.md) (places,
amended by 1080), [1002](../adr/1002-products-built-once-added-to-or-bespoke.md) (products; an
addition only adds), [1040](../adr/1040-a-thing-sold-is-made-in-one-editor-with-the-real-block-as-its-preview.md)
(the sell editor), [1050](../adr/1050-a-record-is-made-by-hand-only-as-its-object-declares.md),
[1051](../adr/1051-a-list-offers-only-the-view-types-its-object-declares.md) and ADR 1052 (a form
made by hand may be backed by a tool, in the combined batch); stages
[79](79-places-and-presets.md), [81](81-products.md) and [84](84-what-you-sell.md); the plan
`.kim/plans/2026-12-01-how-screens-are-designed-slices-and-rules.md` and its mockups in
`.kim/mockups/` (`screen-inventory.html`, `slices-links-across-the-top.html`,
`with-the-rule-tickets-on-their-event.html`); code: `products/` (`src/product.ts`, `src/check.ts`,
`gym/product.ts`, `crm/product.ts`), `packages/sdk/src/contract.ts` (`ObjectSpec`,
`PlaceSuggestion`, `ScreenSpec`, `TodayItemSpec`), `packages/sdk/src/manifest.ts`
(`validateManifest`), `packages/sdk/src/by-hand.ts`, `packages/core/src/places.ts`,
`packages/core/src/operations/places.ts`, `packages/core/src/operations/today.ts`,
`packages/core/src/operations/search.ts`, `packages/core/test/by-hand.test.ts`,
`apps/app/src/components/app-sidebar.tsx`, `apps/app/src/lib/places.ts`,
`apps/app/src/routes/_app.tsx`, `apps/app/src/routes/_app/x/$object/`,
`apps/app/src/routes/_app/settings/business.$place.tsx`, `scripts/check-shared-parts.mjs`,
`packs/shop/`.

Status: **spec agreed (owner, 2026-12-02).** ADR 1080 holds his decisions and is not reopened
here. This spec turns them into parts and steps. He answered its three questions the same day,
each as recommended, which agrees it. Build may start.

## Goal

The owner opens the admin on Today. It lists what needs doing in every part of the business, each
with a way in. Across the top are the business's slices: Gym, Events, Shop, Online, Memberships,
Team and Website. A dot shows where something waits. He opens Shop. Its menu is five lines: Home,
Orders, Catalogue, Stock and Shop settings. Home says what sold this week and that six orders wait
to be sent. He taps "Mark sent" on an order without leaving the page. For a parcel with a tracking
number, a sheet asks for it and nothing else.

Behind that, three things change for every pack:
- every object says what it is (sold, scheduled, work, library, set-up or log), and that decides
  its screens;
- a product groups its places into slices, and the admin is drawn from them;
- every word a person reads comes from a message file, and a product sets its terms once.

The shared foundations come first. The Shop is rebuilt next, as the worked example. Then the
other slices follow, up to three at once. Each is agreed in an interview, built, and reviewed
running by the owner before its PR.

## What exists today (from the code, `docs/slices-and-roles` at 2026-12-02)

### The menu: places in a product

- **A product holds a flat list of places** (`products/src/product.ts`, stage 79 and stage 81
  step 2). A place has a key, a label, an icon, an optional `group` (allowed, unused) and its tabs
  (`holds`). A tab is a pack screen (`<pack>/<key>`), a list (`<pack>.<object>`, optionally on a
  saved view) or a core page. `menus` gives each role the place keys it sees. `settings` puts each
  pack's settings and set-up lists under a place in Settings → Your business. `leaves` names what
  no place holds. `absorbs` maps a pack's suggested key to a place. `recordTabs` orders a record
  page's tabs. `words` exists and is empty ("none yet").
- **The gym product** (`products/gym/product.ts`) has 14 places in the owner's menu and 2 more for
  a coach. They hold 48 tabs, Settings' one included. 16 set-up lists sit in Settings → Your
  business. The coach's menu is Today, Classes, Members, Programs, My shifts and To read.
- **The CRM product** (`products/crm/product.ts`) has 8 places: Today, Inbox, People,
  Organisations, Sales, Payments, Reports and Settings.
- **The check** (`products/src/check.ts`) holds a product to what the release's packs offer: no
  unknown screen, list, view, page, role or tab key; nothing held twice; every pack screen and list
  with a suggested place held or left. It knows nothing about slices.
- **A pack suggests a place** for a screen or an object (`place: { key, order }`,
  `PlaceSuggestion`). A set-up object says `navigation: "settings"`. Nothing in a pack names a
  slice.
- **The host builds the caller's menu** (`places.mine`, `packages/core/src/places.ts`): the role's
  places in order, each with the tabs the caller may open, plus Settings → Your business by place.

### How the admin draws it

- **One sidebar** (`apps/app/src/components/app-sidebar.tsx`): one entry per place, with a count
  on the place that holds Approvals or Duplicates. On a phone it is a drawer.
- **A place's tabs** are a strip over the page (`components/places/place-tabs.tsx`). Each tab is a
  link to a route that exists: `/x/<pack>.<object>` for a list, `/s/<pack>/<screen>` for a pack
  screen, or a core page.
- **The header** (`routes/_app.tsx`) holds search and the account menu. Search is the command
  palette (`components/command-palette.tsx`): places, tabs and settings from `places.mine`, and
  records from `search.global`. `search.global` already searches pack objects (they are indexed in
  `core_search`). A hit opens the record's generic page.
- **Today** (`components/today/today-page.tsx`) shows `today.get`'s items, the person's tasks,
  approvals and today's checklists. It has no grouping. No pack declares a Today item yet
  (`todayItems` exists in the contract; stage 79 step 8 left it for later).
- **The generic list** (`routes/_app/x/$object/index.tsx`): a data table with filters, columns and
  saved views, the view types its object declares (ADR 1051), and a New button only where the
  object declares `byHand` (ADR 1050).
- **The generic record page** (`routes/_app/x/$object/$id.tsx`): Overview (every field, edited in
  place), Timeline and History, plus the record tabs packs add.
- **The create form** (`components/fields/create-record-dialog.tsx`): the fields `byHand` names.
- **Settings → Your business** (`routes/_app/settings/business.$place.tsx`): each place's pack
  settings and set-up lists, as generic lists.

### What an object declares

- `ObjectSpec` (`packages/sdk/src/contract.ts`) has a label, plural, fields, an optional `place`,
  `navigation`, `byHand`, `calendar`, `publishable`, `sellable`, `states` and some twenty
  behaviours. It does not say what the object is for. The admin gives every object with a place
  the same three screens: the list, the record page and the form.
- `cos ext check` runs `validateManifest` (`packages/sdk/src/manifest.ts`), which the host also
  runs at install. `byHand` has its own checks (`packages/sdk/src/by-hand.ts`).
  `packages/core/test/by-hand.test.ts` lists all 51 pack objects with their form or why they have
  none. A new object must decide there.

### Where words live

- **There are no message files.** No i18n library is installed. Every word is inline: JSX text in
  `apps/app/src` and in the web and native blocks (374 `.tsx` files), labels in pack manifests,
  subjects and bodies in `packages/core/src/routine-mail/`, notification labels in
  `packages/core/src/notifications/types.ts`, and error messages in operations and tools.
- **Words a product chooses** are the place and tab labels in its menu, and `Product.words`
  (empty). A general pack's own words are neutral ("Person", "Class"), per ADR 0980.

### The shared parts

- `packages/ui/src/components/` holds the app's parts, `sheet.tsx` (a side sheet) among them.
  Pack screens are web blocks built from the `blocks/ui-*` copies. There is no `ui-sheet` block,
  and no part for an action on a row or for an expanded sheet.
- `scripts/check-shared-parts.mjs` refuses a hand-written select, textarea, table, input,
  checkbox, radio or button, an error line, a bare label and a pressed button. Its baseline
  (`scripts/shared-parts-baseline.json`) only shrinks. The inline-text lint here works the same
  way.

### The Shop today (`packs/shop`)

- **Objects:** `item` (publishable, up to three pictures, where sold), `variant` (sellable, with
  the `stock` behaviour, active or retired), `delivery` (set-up, sellable delivery), `shipment`
  (made by the host when an order is paid; to pack, packed, sent, ready, collected, void). The pack
  also adds supplier fields to `organisation`.
- **Tools:** `stockLevels`, `shipmentsToSend`, `markPacked`, `markSent` (with an optional tracking
  reference; "cannot be undone"), `markReady`, `markCollected`.
- **Views:** sold online, sold in person, stock, to pack and send, ready to collect. Dashboards:
  what is low, what waits to be packed, what sold.
- **In the gym's menu:** Shop holds To send (the shipments list on the `toPack` view), Items,
  Stock (the variants list on the `stock` view) and Suppliers (the organisations list). Delivery
  options are in Settings. Every one is the generic list and record page. There are no staff
  blocks and no Today items.
- **Stage 84 step 1** (in the combined batch, not on `main`) adds the public reads, the shaping
  function and the web blocks a buyer uses. Stage 84 step 5 (not built) is the item editor.

### Every object and the role it gets

The table below gives every pack object its role and where it shows after this stage. `partOf`
is Part A's mark for a child edited only inside its parent.

| Object | Role | Slice | Where it shows after this stage |
| --- | --- | --- | --- |
| `bookings.class` | scheduled | Gym | The timetable, opening on today; the class list with who came ticked in place |
| `bookings.appointment` | scheduled | Gym | On the timetable beside classes; "Book an appointment" (ADR 1052) from it |
| `bookings.booking` | log | Gym | On its class and on the person; made by booking. The Bookings tab goes |
| `bookings.series` | setup | Gym | Gym settings → Weekly classes, linked from the timetable (S4) |
| `bookings.classtype` | setup | Gym | Gym settings, with stage 84's drop-in section |
| `bookings.room` | setup | Gym | Gym settings |
| `bookings.coach` | setup | Gym | Gym settings |
| `bookings.closure` | setup | Gym | Gym settings |
| `bookings.service` | setup | Gym | Gym settings |
| `content.post` | library | Website | Posts: a library and its editor |
| `content.category` | setup | Website | Website settings |
| `courses.course` | sold | Online | The catalogue and the sell editor (stage 84 step 14) |
| `courses.bundle` | sold | Online | The catalogue and the sell editor |
| `courses.plan` | sold | Online | The catalogue and the sell editor |
| `courses.enrolment` | log | Online | On the course (its students) and on the person; "Give a course" on the person |
| `courses.progress` | log | Online | On the enrolment and the person; kept by the host. Leaves Settings |
| `courses.theme` | setup | Online | Online settings |
| `deals.deal` | work | CRM's one slice | Deals: the board by stage, opening on what is open |
| `deals.participant` | log, `partOf` deal | CRM's one slice | On its deal's People |
| `deals.pipeline` | setup | CRM's one slice | Settings |
| `deals.stage` | setup | CRM's one slice | Settings, inside its pipeline |
| `equipment.item` | library | Gym or Team (question 1) | A library of the gym's equipment |
| `equipment.fault` | work | Gym or Team (question 1) | A queue of faults to fix, and on Today |
| `forms.form` | library | Website | Forms: a library and its editor |
| `forms.submission` | work | Website | Answers waiting, on Website's home and Today; then on the form and the person |
| `knowledge.procedure` | library | Team | Procedures, with who has read each |
| `knowledge.section` | setup | Team | Team settings |
| `knowledge.helppage` | library | Website | Help pages |
| `knowledge.helptopic` | setup | Website | Website settings |
| `leads.lead` | work | CRM's one slice | Leads: a queue opening on new and unassigned |
| `memberships.plan` | sold | Memberships | Plans and passes, and the sell editor (stage 84 step 13) |
| `memberships.passtype` | sold | Memberships | Plans and passes, and the sell editor |
| `memberships.membership` | log, held by the person | Memberships | On the person; the ones in trouble are a queue on Today and Memberships' home; made by buying |
| `memberships.pass` | log, held by the person | Memberships | On the person; "Give a pass" on the person |
| `offers.code` | log, `partOf` discount | Payments (across) | On its discount; made by "Generate codes" |
| `offers.discount` | library | Payments (across) | Discounts, a library (no gym has Offers yet) |
| `programs.program` | library | Gym | Programs: a library opening the builder |
| `programs.exercise` | library | Gym | The exercise bank, inside Programs |
| `programs.assignment` | log | Gym | On the program ("Who has it") and the person; made by assigning |
| `programs.session` | log | Gym | On the person's training; made by assigning |
| `programs.log` | log | Gym | On the person's training; logged set by set |
| `rostering.shift` | work | Team | The roster, opening on this week |
| `rostering.dutyseries` | setup | Team | Team settings → Patterns, linked from the roster |
| `rostering.duty` | setup | Team | Team settings |
| `shop.item` | sold | Shop | The catalogue and the sell editor (stage 84 step 5) |
| `shop.variant` | sold, `partOf` item | Shop | Rows of its item's editor; Stock |
| `shop.shipment` | work | Shop | Orders: a queue with "Mark sent" in place and a sheet |
| `shop.delivery` | setup | Shop | Shop settings |
| `ticketing.event` | sold | Events | The catalogue and the sell editor (stage 84 step 12) |
| `ticketing.tickettype` | sold, `partOf` event | Events | Rows of its event's editor (as stage 84 decided) |
| `ticketing.ticket` | log | Events | On its event (Who's coming, check-in) and the person; "Add a guest" on the event. The Tickets tab goes |

Totals: 9 sold, 2 scheduled, 6 work, 8 library, 15 set-up and 11 logs, two of them held (51 objects), across 14 packs (Daily checks and
Lifecycle declare no object). Core's own objects are not pack objects and keep their pages: a
person and an organisation are People, across the business; a task is work, on Today.

Two objects coming in stages 82 and 83 get roles when they are built (see "What changes in stages
82 to 85").

## Decided by the owner (2026-12-02)

ADR 1080 is the record. In short:

1. Every object declares a role: sold, work, library, setup or log. `cos ext check` fails an
   object without one. A role is a floor: a pack may design more, never less.
2. A slice is an area with its own work, its own home, a short menu and its own settings. The gym
   has Gym, Events, Shop, Online, Memberships, Team and Website. People, Payments, Reports and
   Settings sit across all of them.
3. Links across the top move between slices, with a dot where something waits. The open slice's
   menu is the sidebar. On a phone the links are one scrolling row.
4. One Today across every slice; one person page; one search; each slice's home shows its own
   sales; refunds, failed payments and payouts are one Payments place.
5. No switcher with one choice. The product decides the slices; an addition may add to a slice or
   add one, never take one away.
6. An item is handled in place, on a sheet, on an expanded sheet or on its page. The page is the
   rare case.
7. A tab exists only where someone goes to do something. Logs show on their parent and the person.
8. Every word lives in message files, one per pack and per product, English first, with a glossary
   per product. Model-facing descriptions stay in English in the code. A check fails on inline
   text. Screens move to files as each slice is rebuilt.
9. Set-up lists move into their slice's settings.
10. The Shop is rebuilt first. Events follows. (Changed 2026-12-02: see below.)

**Amended by the owner, 2026-12-02 (the second review; ADR 1080 and 1081 amendments):**
- A sixth role, `scheduled` (classes, appointments, shifts, an event on its day): a week calendar
  and a roll. Classes and appointments are `scheduled`, not `work`. Held memberships and passes
  live on the person, with a queue on Today for the ones in trouble.
- The menu cap is five items per role, with overflow saying where it goes.
- No mockups: each pattern (U35) is built as components with one worked screen and agreed in the
  owner's `kim review` of the running screen; screens applying an agreed pattern go straight to
  build and `kim review`.
- Two more tailoring tests (U34.8, U34.9), and settings as sentences (U36).
- "Remove" is a verdict: Bookings, Tickets, Passes, Memberships, Students, Who has what, Recent
  activity and their record pages are deleted, not redesigned.
- **The coach's hour is rebuilt first** (step 2 below), with "orders to send" proving the queue.
- Screen-building sessions run on the Fable model (the owner, for quality).

## The design

### Part A: the role, and its check

**The declaration.** `ObjectSpec` gains:

```ts
role: "sold" | "scheduled" | "work" | "library" | "setup" | "log";
partOf?: string;   // a required relation field: a child edited only inside that parent
queue?: { waiting: readonly string[]; order?: { field: string; direction?: "asc" | "desc" } };
act?: ActSpec;     // Part F: which depths this object is handled at, and what each holds
```

**What each role requires.** `validateManifest` refuses, naming the object and the rule:

| Role | The check | What the admin draws |
| --- | --- | --- |
| `sold` | `sellable` on it or on a `partOf` child of it (an event's ticket types, an item's variants); later its `editor` (stage 84) | A catalogue (the library part, with pictures) and the sell editor. Never the generic form |
| `scheduled` | `calendar` (the field its time is in); no `queue` | A week calendar opening on today, and its roll (a pattern its pack builds, U35) |
| `work` | `states`, and a `queue` whose `waiting` states exist and are not final | The queue part (Part G): opens on what waits, with a count; the common action in place |
| `library` | a `titleField`; filters come from its select, relation and boolean fields | The library part: search, filters with counts, picture where it has one, duplicate, archive, where used |
| `setup` | no `place` outside settings; no `queue` | A plain table in its slice's settings (the generic list) |
| `log` | no `place`; at least one record tab showing it on its parent or on the person; a `byHand` only with `on` (below) | No tab and no New button; sections on its parent and on the person |

- **`partOf`** names a required relation to another object of the same pack. A `partOf` object
  has no place and no settings list. It is made and changed only inside its parent (an editor's
  rows, or a section of the parent's page). Its record page opens its parent (stage 84 already
  decided this for ticket types).
- **`heldBy`** (amended 2026-12-02) names a relation to `person` on a thing a person holds (a
  membership, a pass). It is a mark on a `log`, as `partOf` is: no tab and no list, shown on the
  person, and it may declare a `queue` for the ones in trouble, which a slice's home may name.
- **A log made by hand is made from where it shows.** `byHand.on` names the relation the form is
  opened from: "Add a guest" on an event (`on: "event"`), "Give a pass" and "Give a course" on a
  person (`on: "holder"`). The form fills that relation and never asks it. Without `on`, a log
  has no form.
- **`navigation` goes.** A set-up object's place in settings follows from its role. `navigation:
  "settings"` is accepted for one release with a warning, then refused by name (as stage 79 did
  with `nav`).
- **Sold objects without their editor yet.** Stage 84 builds editors one thing at a time. Until an
  object's editor is built, the check reads a list in `packages/sdk` (`SOLD_WAITING_FOR_EDITOR`)
  that only shrinks: each stage 84 editor step takes its objects off. The admin keeps today's
  screens for those objects until then.
- **An extension already installed** without a role keeps working. The host draws its objects as
  `setup` until it is updated. A new install, and `cos ext check`, refuse it.
- **The table is tested.** `packages/core/test/by-hand.test.ts` becomes
  `object-roles.test.ts`: every pack object's role and its form, as one table. A new object
  decides both there.
- **Words for the model.** The role is in `ObjectInfo` and in the model-facing description of
  `schema.objects`, so the assistant knows a ticket is a log and offers "Add a guest", not "New
  ticket".

**Names.** In `CONTEXT.md` this is an **object role**, kept apart from a **pack role** (a kind of
staff account, ADR 0990).

### Part B: slices in the product

**The declaration.** `Menu` (`products/src/product.ts`) gains slices. Places stay as they are: a
slice groups them.

```ts
slices: [
  {
    key: "shop",
    label: "Shop",                 // a key in the product's message file (Part H)
    icon: "shopping-bag",
    home: { numbers: ["shop.soldThisWeek", "shop.toSend", "shop.lowOnStock"], queue: "shop.shipment" },
    places: ["orders", "catalogue", "stock"],
    settings: { packs: ["shop"], lists: ["shop.delivery"] },
  },
  // gym, events, online, memberships, team, website
],
across: ["people", "payments", "reports", "settings"],
menus: {
  admin: { slices: ["gym", "events", "shop", "online", "memberships", "team", "website"], across: ALL_ACROSS },
  coach: { slices: { gym: ["classes", "members", "programs", "myShifts"] }, across: [] },
},
```

- **A slice's menu is its home, its places and its settings link.** Home is first and is drawn
  from `home` (Part D). The settings link is last.
- **`settings` moves from places to slices.** Settings → Your business is grouped by slice.
- **A role's menu names its slices**, and for a role that sees part of a slice (the coach), the
  places it sees there. A role with one slice and no other gets no links (Part C).
- **A pack suggests a slice** as it suggests a place: `PlaceSuggestion` gains `slice` (a neutral
  key, `shop`, `events`, `team`). The product maps it. An addition's screen or list lands in the
  slice its suggestion names, or the one the product's `absorbs` maps it to, else in a new slice
  of that key after the product's. It never removes or reorders the product's (ADR 1002).
- **Today is not a slice.** It is the first link across the top, and the landing page.

**The product check** (`products/src/check.ts`) adds:
- every place is in exactly one slice or across, never both (U2);
- a role sees at most five places of a slice besides its home and its settings link (U29, per
  role since 2026-12-02); the sidebar puts anything over at run time under "More";
- a slice's home names Today items its packs declare, and a queue of a `work` object or of a held
  object;
- a `log` object is in no tab, and a `setup` object only in a slice's settings (U31, ADR 1080
  decision 6);
- a role's slices and places exist, in the product's order;
- a slice with nothing a role may open is dropped for that role (as places are today).

**The host.** `places.mine` returns `slices` (each with its key, label, icon, home route, places
and their tabs, and its settings route) and `across`, besides today's `places`. The small shell
of a fixed-role account reads the same answer.

### Part C: links across the top, with dots

- **The top bar** (`routes/_app.tsx`'s header) holds, left to right: the business's name, Today,
  the slice links in the product's order, search, Ask AI and the account menu. The open slice's
  link is marked (`aria-current`).
- **A dot** sits on a slice with an item waiting for this person: a Today item of that slice that
  needs attention (Part D). It is a dot, not a number, with the count in its accessible name
  ("Shop, 6 waiting").
- **The sidebar is the open slice's menu**: Home, its places, then "<Slice> settings". Below a
  divider, "Across the business": People, Payments, Reports and Settings, as the role sees them.
  On Today, the sidebar shows the across links only.
- **On a phone** the links are one row that scrolls sideways under the top bar, the open one
  scrolled into view. The sidebar stays a drawer. Every link is 44px tall (U10).
- **One slice, no links.** When a person sees one slice, the top bar shows no slice links and the
  slice's menu is the app. A coach sees Today, Classes, Members, Programs and My shifts.
- **Old links keep working.** Routes do not change: `/x/<object>`, `/s/<pack>/<screen>` and the
  core pages stay. The app finds the slice of the page it is on (`whereIs`, extended to slices).
  A slice's home is `/home/<slice>`. A slice's settings is `/settings/business/<slice>`.
- **Place tabs stay** inside a place that has more than one tab, as today (U26 still holds).

### Part D: one Today, the dots and a slice's home

- **A Today item names its slice.** `todayItems` already exist in the contract. The host places
  each item in the slice that holds its pack's places. The host's own items are placed by the
  product (`today: { "host.approvals": "across" }`).
- **`today.get` groups by slice.** Its answer gains each item's slice and a `waiting` count per
  slice. The app draws one group per slice the person sees, in the product's order, each headed by
  the slice's name with "Open Shop" beside it. Tasks and approvals stay at the top.
- **The dots come from the same answer.** The app reads `today.get` once for Today and the top
  bar. Its 60-second cache holds; stage 83's live updates refresh it when built.
- **A slice's home** is one shared part, drawn from the slice's `home` declaration: its numbers
  (the Today items it names, with their comparison), then its queue's waiting rows with their
  in-place actions (Part F), then "See all". It answers U29's two questions: how it is going, and
  what needs doing. A slice whose pack needs more designs its home as a pack screen and names it
  instead.
- **Packs declare the items their homes need.** The Shop's are in Part I. Each other slice's
  rebuild step adds its own.

### Part E: one search across the top

- **Search sits in the top bar**, on every page, as the command palette does today (Cmd-K).
- **A hit opens in its slice.** The host answers `search.global` hits with their object as today.
  The app maps an object to its slice from `places.mine` (the slice whose places or settings hold
  it, else the slice of its parent for a `partOf` or `log`) and opens it there. A ticket opens
  its event at Who's coming, scrolled to the guest. An order to send opens on the Orders queue
  with its sheet open.
- **Hits are grouped by slice**, then places, tabs and settings by their names, as stage 79
  step 7 made them.
- **No new index.** Pack objects are already in `core_search`.

### Part F: in place, sheet and expanded sheet

Three shared parts, in `packages/ui` for the app and as `ui-*` blocks for pack screens:

- **`RowAction`, in place.** One button on a row, one tap, with undo (U20). A move that can be
  reversed is undone by its reverse move. A final move (an order marked sent) is held for five
  seconds with "Undo" in a toast, then made. A refusal shows on the row, from the message file.
- **`ItemSheet`, a sheet.** A side sheet on a laptop (420px, the list stays beside it, L3) and a
  bottom sheet on a phone. It holds what one action needs and its button, nothing more.
- **`ItemSheet` expanded.** The same sheet, widened (two thirds of the screen; full height on a
  phone). It shows the item's sections, as its page would, and "Open page" at the top.
- **The page** stays the generic record page or a pack's own.

**An object declares its depths** (`act`):

```ts
act: {
  inPlace: [{ tool: "markSent", when: { kind: "post" } }, { tool: "markReady", when: { kind: "collect" } }],
  sheet: { tool: "markSent", fields: ["courier", "tracking"] },
  expanded: { tabs: ["order", "buyer", "history"] },
}
```

- Each action is a tool of the pack or a state move. A tool's inputs are mapped from the sheet's
  fields, as `byHand.tool` maps a form's (ADR 1052).
- The check refuses an unknown tool or move, a sheet field the tool does not take, and a
  `when` on a field the object does not have.
- An object with no `act` opens its page, the rare case (U30).

### Part G: the queue and the library, from the role

- **The queue part** (a `work` object): opens on the `waiting` states, oldest first by default,
  with "6 to send" over it and the done ones behind a "Done" filter (D1, D3). Each row has its
  `act.inPlace` actions (D2). It works one-handed on a phone (D4). Where two people work it, it
  refreshes on stage 83's live updates when built (D6).
- **The library part** (a `library` object, and a `sold` object's catalogue): search, a filter
  for each select, relation and boolean field with counts (L1), the picture field as a thumbnail
  (L2), the list kept while one is open (L3), duplicate and archive (L4), "Used in" from the
  relations that point at it (L5), and an empty state from the message file (L6).
- **Archive.** A record nothing uses goes to the trash, as today. A record something uses is
  archived: a host-kept `archivedAt` the reconciler adds to any `library` or `sold` object's table,
  hidden from pickers and from customers. No core migration.
- **Both parts are drawn from declarations.** A pack ships a designed screen beyond them where its
  object needs it (the Programs builder, the roster).

### Part H: message files and the glossary

**Files.**
- One per pack: `packs/<id>/messages/en.ts`. One per product: `products/<id>/messages/en.ts`.
  Core and the app have theirs: `packages/core/messages/en.ts` and `apps/app/messages/en.ts`.
- A file exports a flat object of keys to strings, `as const`. Another language is
  `messages/<lang>.ts`, typed as a partial of the English file, so a missing key falls back to
  English and an unknown key fails typecheck.
- **Keys** are dotted and say where the words are: `orders.markSent`, `orders.sheet.tracking`,
  `catalogue.empty.title`, `errors.notReady`.
- **Strings** use a small subset of ICU MessageFormat: `{name}`, `{count, plural, one {# order}
  other {# orders}}`, `{kind, select, post {Post} other {Collect}}`, and glossary terms
  `{term:member}`, `{term:members}`, `{Term:member}` (capitalised). The formatter is a few hundred
  lines in `packages/sdk` (`messages.ts`) on `Intl.PluralRules`: no dependency, so the runner's
  bundle does not grow.

**The glossary.** `Product.words` becomes `Product.glossary`: each term with its one and other
forms (`member: { one: "member", other: "members" }`). The platform has neutral defaults
(`person`, `class`, `coach`, `session`, `pass`). A product overrides them; the gym says "member"
where the CRM says "client". A pack's messages use `{term:...}` wherever a glossary term is meant.
A client that needs other words is bespoke (ADR 1002 decision 6).

**What the files cover.** Staff screens, customer screens and web and native blocks, emails,
texts and notifications, and errors and validation messages a person reads. Manifest labels
(object, field and option labels, `byHand` words, screen and setting labels) stay in the manifest
as the English default: each has a derived key (`shop.object.item.label`) a translation file may
override, and a label may use `{term:...}`. Model-facing descriptions stay in English beside the
code.

**How screens read them.**
- The app: `useMessages("shop")` returns a typed `t(key, params)`. The product's glossary and
  messages come with `places.mine`'s answer (a small, cached object).
- A block: from its pack's `client/` package. `cos add` copies the pack's message file beside the
  block, and a client app may override a key in its own file. `cos diff` shows changed keys.
- The host (emails, texts, notifications): renders with the client's product glossary, server
  side.
- **Errors.** An operation's error and a tool's refusal gain a `key` and `params` beside today's
  English `message`, which the model keeps reading. The app shows the key's words.

**The checks.**
- **The inline-text lint** (`scripts/check-inline-text.mjs`, run by `pnpm lint`) reads the same
  files as the shared-parts check, plus pack and core mail and notification code. It refuses JSX
  text with a letter in it, a string literal in a person-facing prop (`label`, `title`,
  `placeholder`, `aria-label`, `alt`, `description`, `help`), and a literal passed to a toast.
  Its baseline (`scripts/inline-text-baseline.json`) counts what is there today, file by file,
  and only shrinks, as the shared-parts baseline does. A new file starts at zero.
- **The glossary lint** refuses a message that spells out a glossary term's word ("members") in
  place of `{term:members}`.
- **Every key used exists**: TypeScript refuses an unknown key.

**Moving over.** A slice's rebuild moves its screens' words and takes their files out of the
baseline. Screens no slice step touches move in the last steps. The baseline is empty at the end
of the stage.

### Part I: the Shop, what good looks like

Written from the screen standards. It is the starting draft for the Shop's interview with
mockups, which agrees the screens before they are built. The Shop's menu: **Home, Orders, Catalogue, Stock, Shop settings.**

**Home** (the slice home part, D1 to D3).
- Three numbers: Sold this week (money, against last week), Orders to send (attention when any),
  Low on stock (attention when any). Shop declares them as Today items: `soldThisWeek`, `toSend`,
  `lowOnStock`.
- Then the orders waiting, oldest first, each with "Mark sent" or "Ready to collect" in place, and
  "See all orders".
- On Today, the Shop group shows "6 orders to send" and "2 low on stock", with "Open Shop".

**Orders** (a day's-work screen, D1 to D6; `shop.shipment` is `work`).
- Opens on what waits: To pack, then Packed, then Ready to collect, with a count over each.
  Sent and collected are under "Done".
- **A row:** the order number, the buyer, what is in it (from the order's lines), post or collect,
  and how long it has waited.
- **In place:** "Mark packed"; then "Mark sent" for post or "Ready to collect" for collect; then
  "Collected". Each with undo. "Mark sent" is final, so it is held five seconds.
- **The sheet** (from "Mark sent ▾ With tracking"): Courier, picked from Shop settings' list with
  "Other"; Tracking number; "Mark sent".
- **The expanded sheet:** the order's lines with pictures, the buyer and their address, the
  payment, and the shipment's history; "Open order".
- Shop gains `shipment.courier` (a pack field, no migration) and `markSent` takes it. Courier
  names are a Shop setting (a list), with none set at first.

**Catalogue** (a library, L1 to L7, of `shop.item`, `sold`).
- Tiles with the first picture, the name, the price or price range, on sale or draft, and stock
  left. Search; filters with counts for category, where sold, state (draft, on sale, archived)
  and low stock.
- **New item** opens stage 84's sell editor on a new draft (stage 84 step 5). Opening an item
  opens the same editor. This stage does not redesign it.
- Duplicate (a draft copy with its variants, stock at nought) and Archive. "Used in" shows the
  orders it was on.

**Stock** (a day's-work screen over `shop.variant`).
- Opens on what is low (available at or under its reorder point), then everything, by item. Each
  row: the variant, in stock, held by orders being paid, available, reorder at, and its supplier.
- **In place:** a count stepper for a quick correction, saved through `stock.adjust` with the
  reason "Counted", with undo.
- **The sheet:** "Received stock" or "Adjust", with the amount and a reason, as `stock.adjust`
  takes.
- **Reorder:** a sheet listing what is low, grouped by supplier, with each supplier's quantities to
  order and a "Copy" button. Suppliers are reached from here and from People. The Suppliers tab
  goes.

**Shop settings** (a set-up page, S1 to S4).
- Delivery options (the generic table, as `setup` gives), your country, and the couriers list.
  Linked from Orders ("Delivery options") and from the Catalogue's empty state.

**Words.** Every word on these screens is in `packs/shop/messages/en.ts` and the gym's product
file. The Shop's files leave the inline-text baseline.

### Part J: the other slices

Each slice is rebuilt in its own step, after the Shop, with its "what good looks like" agreed in
a kim interview with mockups first. Each row is that interview's starting draft. What each holds:

| Slice | Menu (besides Home and its settings) | Its settings | What goes |
| --- | --- | --- | --- |
| **Gym** | Classes (the timetable with appointments, the class list, book someone in), Members, Programs (the library, the bank, the builder), Inbox | Class types (with drop-ins), rooms, coaches, closures, services, weekly classes, Bookings' settings | The Bookings, Appointments and Weekly classes tabs; "Who has what" becomes a section of each program |
| **Events** | Events (the catalogue and the sell editor), Check-in (today's events, guests ticked in place) | Ticketing's settings | The Tickets tab. Who's coming and "Add a guest" are on the event (the mockup) |
| **Online** | Courses (courses, bundles and course plans in one catalogue), Students | Themes | The Bundles tab; Progress leaves Settings |
| **Memberships** | Plans and passes, Who holds what, Payments due | Memberships' settings | The Memberships and Passes tabs under Members |
| **Team** | Roster, Time off, Pay, Procedures (with read status) | Patterns, qualifications, checklists, duties, sections, Rostering's settings | Patterns, Qualifications, Checklists, Read status and Check history as tabs; check history moves to Home |
| **Website** | Posts, Help pages, Forms (with their answers) | Categories, help topics, Forms' settings | Answers as its own tab; new answers are a queue on Home and Today |

- **Team's daily checklists** (the owner, 2026-12-02, in the foundations' review and its
  interview): a day's checklist stays given to a group (all staff, or a role), done by whoever
  gets to it first. Whoever ticks a step ticks it as themselves: the "Ticking as" picker and its
  "why you are ticking it for them" go. On Today, each checklist is a short row in Team's group
  opening the checklist in a sheet (built in the foundations); the Team step redesigns the
  checklist itself.
- **Across the business:** People (everyone; To review; recent activity), Payments (orders,
  refunds, failed payments, recurring payments, and payouts once the platform reads them), Reports
  and Settings.
- **One person page.** A person's page shows what they hold from every slice, grouped by slice:
  memberships and passes, tickets, courses, orders, programs. The tabs stay the product's
  (`recordTabs`).
- **The coach** sees Gym only, so no links: Today, Classes, Members, Programs and My shifts.
  Procedures to read become an item on the coach's Today, with "All procedures" from it.
- **The CRM product** (built in the foundations) has one slice: Home (Today), Inbox, Organisations, Leads and Deals, then its
  settings, and People, Payments, Reports and Settings across. It shows no links.

## What changes in stages 82 to 85

ADR 1080 says screen-building steps are checked against it before they are built. Platform steps
with no screens are unaffected. Their specs get a dated note pointing here when this spec is
agreed.

**Stage 82, rules, automations and pipelines.**
- **Step 3, the Pipelines pack:** declares roles. A pipeline and a stage are `setup`; a card is
  `work`, with a `queue` on its open stages and its move in place.
- **Step 6, nudges on Today:** nudges sit in their slice's group on the one Today. The send and
  dismiss actions use `RowAction` and `ItemSheet` (the draft in the sheet).
- **Step 9, rules and pipelines on screen:** "Members → Everyone" is Gym → Members. The pipelines
  board is a view inside Gym → Members, not a place. Rules and Pipelines' set-up sit in Settings
  across the business, under People, because they cover people of every slice. Words in files.
- **Step 10, automations on screen:** Automations and Messages sit in Settings across the
  business, under People. "To follow up" is in the Gym group of Today. Words in files.

**Stage 83, the live session, the TV and the app.**
- **Step 5, the Screens pack and the views:** declares roles. A screen (a paired device) is
  `setup`, in Gym settings; a slide is `library`. Its admin screens sit in the Gym slice.
- **Steps 7, 10 and 11, the coach's screens, chat and TV control in the app:** their words go in
  message files from the start (the lint refuses new inline text). Their common actions use the
  native sheet and in-place patterns. Slices are the admin's only: the app is unchanged in shape.
- **Step 9, tablet layouts:** unchanged, but a sheet on a tablet is a side sheet, as on a laptop.

**Stage 84, what you sell.**
- **Step 1, the shop's public half:** already in the combined batch. Its web blocks' words move to
  Shop's message file in this stage's Shop words, not in step 1 itself.
- **Step 2, the sell editor:** its words come from message files, not "the product's words"
  alone; a sold object's New button opens it from its slice's catalogue; it adds the `sold` role
  to the check's needs (Part A).
- **Step 5, the shop item editor:** opens from the Shop's Catalogue (this stage's step 2), not
  from Shop → Items. It takes `shop.item` off `SOLD_WAITING_FOR_EDITOR`.
- **Step 12, the event editor:** opens from Events → Events. The Tickets tab goes, with Who's
  coming and "Add a guest" on the event (this stage's step 4, ticket as a `log` with
  `byHand.on`).
- **Steps 13 to 15, plans and passes, courses, drop-ins:** open from the Memberships and Online
  catalogues. The drop-in section is on the class type's set-up page in Gym settings.
- **Step 17, the staff app's accent:** the logo goes in the top bar (Part C), not the sidebar.
- **Step 18, docs:** the pictures show the slices.

**Stage 85, chat between people.**
- **Step 5, the screens:** the admin's Chats on a person is on the one person page, across the
  business. Reports of messages are a `work` queue on Today and in Gym → Inbox. The blocks
  (`native-chats`, `web-chats` and the rest) read their words from message files from the start.
- **Step 7, docs and e2e:** the e2e journey starts from the top bar's search.

**Stage 79 and stage 80.** Stage 79's menu is replaced by slices; its record tabs, Settings
sections and search stay. Stage 80 (each place's Overview and its "what good looks like") was
reserved and never specced: this stage's slice homes and its per-slice "what good looks like"
take its place, and its roadmap line says so when this spec is agreed.

## Out of scope

- A second language. The files and the fallback are built; a translation is a later file.
- A language per person, and the account setting to pick one.
- The sell editor itself, readiness and the preview (stage 84).
- The customer's side of any slice, beyond moving its blocks' words to files.
- Arranging the menu by hand in the app (ADR 1000 rejected it).
- The native staff app's navigation. It keeps its shape; only its words move.
- Payouts as a new read. Payments shows them once the platform reads them (stages 52 and 61).

## How each step is built and reviewed

The owner decided this on 2026-12-02. Every step that changes screens goes through four parts, in
its own session and its own worktree:

1. **Agree what good looks like.** A kim interview with mockups agrees each screen of the step
   before anything is built. The interview's link goes in the PR. For the Shop, Part I is the
   starting draft; for the other slices, Part J's row.
2. **Build it.**
3. **The owner reviews it running.** The session starts a local dev server with the demo gym
   loaded, and opens a review over it:

   ```sh
   kim review start --run "PORT=5174 pnpm dev" --port 5174 \
     --route /home/shop --route /s/shop/orders --route /s/shop/catalogue \
     --route /s/shop/stock --route /settings/business/shop
   ```

   He pins comments on each screen at desktop, tablet and phone widths. The session fixes each
   (`kim review fixed <review> <pin> --reply "<what changed>"`), and he closes each pin. The step
   is not done while a pin is open.
4. **A PR, then merge.** The PR names each screen's kind and the lines it meets (screen
   standards), and links the interview and the review.

**The order:**
- **Foundations first**, as one step, reviewed the same way: object roles, slices with links
  across the top, in place, sheet and expanded sheet, the queue and the library, message files
  with the glossary and the lint, one Today and one search.
- **Then the Shop, end to end, as the pilot.**
- **Then the other slices in parallel, at most three at once:** Gym, Events, Online,
  Memberships, Team and Website. Then across the business, then the last words.

### Running a local dev server

- `pnpm dev` runs the staff app (`vite dev`, `apps/app`) with the runner as a second Worker and
  a local D1 database. The first run creates `.dev.vars` and applies the migrations
  (`scripts/dev-setup.mjs`).
- **The port** is `PORT`, default 5173 (`apps/app/vite.config.ts`, `strictPort`: it fails
  rather than move). The inspector port starts at 9229 and the Cloudflare plugin takes the next
  free one when it is in use.
- **Several at once work**, one per worktree, each on its own `PORT`. Each worktree keeps its own
  local database under `apps/app/.wrangler`, so sessions never share data. Avoid 5179 and 5183:
  the e2e suite uses them (`E2E_PORT`, `E2E_STATIC_PORT`).
- **Ports by session**, so nobody has to ask: foundations 5173, Shop 5174, Gym 5175, Events 5176,
  Online 5177, Memberships 5178, Team 5180, Website 5181, across the business 5182.
- **The demo gym.** Sign up as the first admin, then load it from Settings → Your business →
  General (`demo.step`; a few minutes; Clear removes it). Local development is a test
  environment, so it is allowed. It needs PR #609 (in the combined batch) on `main`.
- The desk origin follows the port: `http://desk.localhost:<port>`.

### What each session may touch

Parallel sessions must not edit the same files. The foundations step sets up the files so each
slice has its own:

- **The gym product is split by slice.** `products/gym/product.ts` imports one file per slice
  (`products/gym/slices/shop.ts`, `gym.ts`, `events.ts` and so on). The product's messages are one
  module, `products/gym/messages/en.ts`, built from one part per slice (`messages/en/shop.ts`).
- **The inline-text baseline is split by area** (`scripts/inline-text-baseline/<pack>.json`,
  `app.json`, `core.json`), so two sessions never edit one file.
- **Generated files** (`apps/docs` output, `apps/screens` pictures, the release golden) are
  regenerated after merging `main`, never hand-merged.

| Session | May change | Must not change |
| --- | --- | --- |
| Foundations | `packages/sdk`, `packages/core`, `packages/ui`, `blocks/ui-*`, `apps/app`, `products/`, `scripts/`, every pack's manifest (roles only), the CRM product | Any pack's screens or blocks |
| Shop | `packs/shop`, `products/gym/slices/shop.ts`, `products/gym/messages/en/shop.ts`, its baseline file, its e2e spec, its previews | Shared parts, core, the app's frame, any other pack |
| Gym | `packs/bookings`, `packs/programs`, `packs/equipment` (if question 1 says Gym), its slice files | As the Shop |
| Events | `packs/ticketing`, its slice files | As the Shop |
| Online | `packs/courses`, its slice files | As the Shop |
| Memberships | `packs/memberships`, its slice files | As the Shop |
| Team | `packs/rostering`, `packs/knowledge` (procedures, sections), `packs/dailychecks`, `packs/equipment` (if Team), its slice files | As the Shop |
| Website | `packs/content`, `packs/forms`, `packs/knowledge` (help pages, topics), its slice files | As the Shop |
| Across the business | the person page, Payments and People in `apps/app` and `packages/core` | Any pack's slice |

- **Team and Website both change Knowledge,** so they never run at the same time.
- **A slice that needs a shared part** the foundations step did not build opens a small
  shared-part PR (`packages/ui`, `blocks/ui-*`, or the app's frame), merged first, and builds on
  it. It never adds the part inside its slice.
- **A slice that finds the platform wrong** (a role check, the queue part) stops and says so, as
  AGENTS.md asks, rather than working around it in its pack.

## Acceptance criteria

**Every step that changes screens.**
1. Its "what good looks like" was agreed in a kim interview with mockups, linked in the PR.
2. The owner reviewed it running on the demo gym through `kim review`, and every pin is closed.
3. The PR names each screen's kind and the lines it meets, or which it leaves out and why.
4. Its screens' words are in message files, and its files' inline-text baselines are empty.
5. It changed only what its row of "What each session may touch" allows.
6. One e2e test per user journey it adds, its pictures shot and its pack overview current.

**Step 1, the foundations.**
1. **Roles.** `ObjectSpec` has `role`, `partOf`, `queue` and `act`. `validateManifest` refuses
   each rule in Part A's table, each by a test. Every pack object has its role from this spec's
   table, listed with its form in `object-roles.test.ts`. `navigation: "settings"` still works and
   warns. An installed extension without roles loads and is drawn as set-up. The `write-extension`
   skill says how to choose a role.
2. **Slices.** `Menu` has `slices` and `across`, `settings` by slice and `menus` by slice. The gym
   has the seven slices of ADR 1080 and the CRM one, holding only what exists today. The product
   check refuses each rule in Part B, each by a test. `places.mine` returns slices; a coach gets
   one. `PlaceSuggestion.slice` exists, and an addition can add a slice after the product's.
   The gym product and its messages are split into one file per slice.
3. **The frame.** The top bar shows Today and the slice links, with the open one marked and dots
   from `today.get`. The sidebar is the open slice's menu, then "Across the business". A coach
   and the CRM see no links (an e2e test). On a phone the links scroll in one row, 44px targets
   (`@phone`). Every old route opens inside its slice.
4. **Today and search.** `today.get` returns each item's slice and a waiting count per slice.
   Today shows one group per slice with "Open <slice>". The slice home part draws a slice's
   numbers and queue from its `home`. Search is in the top bar; a pack record opens in its slice,
   and a log or `partOf` record opens its parent at it (tests for a ticket and an order to send).
5. **Set-up lists** are in each slice's settings as Part J lists them, and the settings link ends
   each slice's menu.
6. **The parts.** `RowAction`, `ItemSheet` and the expanded sheet are in `packages/ui` and as
   `ui-*` blocks, with previews. A reversible action undoes by its reverse move; a final one is
   held five seconds and not made when undone; a held one is sent when the page hides. The sheet
   is a side sheet on a laptop and a bottom sheet on a phone. `act` is checked as Part F says.
7. **The queue and the library.** A `work` object's list opens on its waiting states with a
   count and its in-place actions; a `library` object's has search, filters with counts,
   thumbnails, duplicate, archive and "Used in"; archive hides a used record from pickers and
   customers. The generic list is used only for `setup`.
8. **Words.** The formatter (arguments, plural, select, glossary terms) has tests. Core, the
   app, every pack and both products have an `en.ts`. `Product.glossary` replaces `words`. Blocks,
   `cos add` and the host's mail and notifications read them. Errors and refusals carry a key.
   `pnpm lint` runs the inline-text lint and the glossary lint; the baselines hold today's counts,
   split by area, and only shrink. The frame's own words (top bar, sidebar, Today, search) are in
   files.
9. **Reviewed** on the demo gym: Today, a slice home, the frame on a phone, search, a sheet and a
   settings page.

**Step 2, the Shop.**
1. Its menu is Home, Orders, Catalogue, Stock and Shop settings, and nothing else.
2. **Home** shows `soldThisWeek`, `toSend` and `lowOnStock` (Today items Shop declares) and the
   orders waiting with their in-place actions. Today's Shop group and the dot appear when an
   order waits.
3. **Orders** is Part I's queue. `shipment.courier` exists and `markSent` takes it. "Mark sent"
   in place is held five seconds; the sheet sends courier and tracking; the expanded sheet shows
   the lines, buyer, payment and history.
4. **Stock** opens on what is low; a count corrected in place is saved as "Counted" and can be
   undone; Received stock and Adjust use `stock.adjust`; Reorder lists what is low by supplier.
   The Suppliers tab is gone.
5. **The catalogue** is the library part over items. New item and opening one open stage 84's
   sell editor. Duplicate copies an item and its variants as a draft; Archive hides a sold item
   and keeps it on its orders.
6. **Shop settings** holds delivery options, your country and the couriers list, linked from
   Orders.
7. Every Shop screen and block (stage 84 step 1's included), the Shop's emails and its errors
   read from message files.
8. One e2e journey: an order is paid, shows on Today and in Orders, and is marked sent with a
   tracking number from the sheet.

**Steps 3 to 8, the other slices** (Gym, Events, Online, Memberships, Team, Website). For each:
1. Its menu is Part J's, at most five places besides Home and its settings.
2. Its logs show on their parents and the person, with no tab and no New button. "Add a guest",
   "Give a pass" and "Give a course" are on their parent.
3. Its work objects are queues with in-place actions; its libraries use the library part; its
   set-up lists are in its settings; its sold objects open stage 84's editor from its catalogue.
4. Its home declares its numbers and its queue, and its Today items show in its Today group.
5. One e2e journey for its main job.

**Step 9, across the business.**
1. The person page shows what the person holds from every slice, grouped by slice.
2. Payments holds orders, refunds, failed payments and recurring payments.
3. People holds everyone, To review and recent activity.

**Step 10, the last words and the docs.**
1. Every inline-text baseline is empty.
2. `CONTEXT.md` has Slice and Object role; `docs/architecture.md` describes slices, roles and
   message files; ADRs 1000, 1050 and 1051 carry dated notes; the specs of stages 79, 82, 83, 84
   and 85 carry the notes of "What changes in stages 82 to 85"; generated docs and pictures are
   current; `SITE.md` is checked.

## Dependencies

- **Stage 84's editors.** Stage 84 step 2 (the sell editor) and step 5 (the shop item editor)
  before the Shop's catalogue (step 2 here). Step 12 before Events, step 13 before Memberships,
  step 14 before Online. This stage never redesigns the editor.
- **The combined batch** (`combined/2026-12-01-b`: PRs #608, #609, #613 to #617). Stage 81 steps
  3 and 4 change how a client names its product, and ADR 1052 adds `byHand.tool`; the
  foundations change `Menu` and build on them once merged. PR #609 is the demo gym every review
  runs on. Stage 84 step 1 (the Shop's public half) is on its own branch; the Shop step moves its
  words.
- **Stage 83 step 1, live updates**: the queue's D6 and the dots' refresh. Without it they poll,
  as today.
- **Stage 79**: built. Its menu is what the foundations regroup.
- **The owner's answers** to the questions below: question 1 before the foundations place
  Equipment, question 2 before they set the gym's glossary, question 3 before the Shop step.

## Migrations and numbers

Block CQ: migrations 1710 to 1729, ADRs 1080 to 1089. Blocks CO and CP are claimed in the combined
batch (#609 and #616), so this takes the next.

- ADR **1080** is written (the owner's decisions).
- ADR **1081** is written (tailored screens, with U33 and U34).
- ADR **1083**, message files and the glossary as built (format, keys, formatter, how a block
  carries them), and ADR **1082**, the `act` depths and the queue and library parts as built,
  both with step 1.
- **No migration is expected.** Roles, slices and messages are code. `archivedAt` and
  `shipment.courier` are pack fields the reconciler adds. A step that finds it needs one takes
  1710 onwards.

## Suggested build order

| # | Step | Session's port | Where |
| --- | --- | --- | --- |
| 1 | The foundations: roles, slices and the frame, Today and search, the parts, the queue and library, words and the lint | 5173 | sdk, core, ui, `blocks/ui-*`, app, products, scripts, every pack's manifest |
| 2 | The coach's hour (Today, the class list and its roll, booking someone in) plus Shop "orders to send" proving the queue; built as components and reviewed running | 5176 | Bookings, app, Shop (queue only) |
| 3 | The rest of Gym, then the rest of the Shop | 5175 | Bookings, Programs, Equipment, Shop |
| 4 | Events | 5176 | Ticketing |
| 5 | Online | 5177 | Courses |
| 6 | Memberships | 5178 | Memberships |
| 7 | Team | 5180 | Rostering, Knowledge, Daily checks |
| 8 | Website | 5181 | Content, Forms, Knowledge |
| 9 | Across the business: People, the person page, Payments | 5182 | app, core |
| 10 | The last words and the docs | none | everywhere, docs |

**In parallel:** step 1 alone, then step 2 alone. Then steps 3 to 9, at most three at once,
each when its needs are met, never 7 and 8 together. Step 10 last. The foundations are one step
and one review. If the PR is too large for CI, the session may land it as a short stack of PRs
merged in order, after the one review.

## Decided by this spec (open to override)

What ADR 1080 left open, decided here:

- **`partOf`** marks a child edited only inside its parent (variants, ticket types, a deal's
  people, discount codes). It is a mark, not a sixth role.
- **A log made by hand** is made only from where it shows (`byHand.on`): "Add a guest", "Give a
  pass", "Give a course".
- **Classes and appointments are `scheduled`** (amended 2026-12-02): the timetable is a week calendar opening on today. **Weekly classes are
  `setup`**, in Gym settings, linked from the timetable.
- **A discount is a `library`** and its codes a log of it. Offers sits under Payments.
- **A slice's menu holds five places at most per role (amended 2026-12-02), besides its home and its settings link.** The
  mockup's Shop menu is that shape. Gym is then Home, Classes, Members, Programs and Inbox, with
  Gym settings.
- **The coach's To read** becomes an item on their Today, so their one slice has five places.
- **Team's set-up screens** (patterns, qualifications, checklists) go to Team settings, so Team
  has Roster, Time off, Pay and Procedures.
- **Suppliers** leave the Shop's menu. They are reached from Stock (and its Reorder sheet) and
  from People.
- **Rules, pipelines' set-up, automations and messages** (stage 82) sit in Settings across the
  business, because they reach people in every slice.
- **The dots** are a dot with the count in its accessible name, from `today.get`.
- **A final move's undo** holds the action five seconds; a reversible move is undone by its
  reverse.
- **Message files are TypeScript** (`en.ts`), typed, with a small ICU subset and no new
  dependency. Manifest labels stay in the manifest as the English default with derived keys.
- **The words move slice by slice**, with baselines split by area that only shrink, empty at the
  end.
- **The CRM product is one slice**, shows no links, and is done in the foundations.
- **The gym product is split into one file per slice**, so parallel sessions do not collide.
- **Each session has a fixed port**, listed above.
- **Courier names** are a list in Shop settings, empty at first, with "Other".
- **Stage 80** is absorbed by this stage's slice homes and per-slice interviews.

## Risks

- **A big change to how the admin looks.** The foundations change the frame before any slice is
  rebuilt, so the first gym sees links across the top over today's screens for a while. Each
  slice step makes one slice good; the Shop goes first because the owner asked.
- **The foundations step is large.** It is one review by the owner's choice. The session may land
  it as a short stack of PRs after that review, so CI and code review stay manageable.
- **Roles that do not fit.** Some objects sit between two roles (a class is sold as a drop-in and
  worked as a class). The role is the floor; a pack designs more where it needs it.
- **Parallel sessions colliding.** The split product, split baselines and the table of what each
  may touch keep them apart; a shared part goes in its own PR first.
- **The inline-text lint finds thousands of strings.** The baselines keep it from blocking work;
  each slice shrinks its own. Step 10 may be large and may be split.
- **Holding a final move for five seconds** loses it if the tab closes. The held action is sent at
  once when the page hides.

## Status

Proposed (from the owner's interview of 2026-12-02). Each build step changes its own line here
(CONTRIBUTING.md, Working in parallel).

- **Step 1** — not built — needs: the owner's agreement to this spec, stage 81 step 3, the demo
  gym on main — The foundations: roles, slices and the frame, Today and search, the parts, the
  queue and library, words and the lint

- **Step 2** — built — PR #649 — The coach's hour, with "orders to send" proving the queue (the
  build order's row 2): Bookings' timetable as a week calendar, a class's roll in a sheet, today's
  classes by Now, Next and Earlier, booking someone in by name with what they hold; Today with
  what is up next first, checklists as tickable rows and takings as one line; the Shop's orders
  to send on the shared queue part; the shared parts `WorkRow`, `Tick`, `WeekCalendar` and
  `Thumbs`; `person.basics` says of how many uses; no migration; ADR 1082 amended

- **Step 3** — not built — needs: step 2 — Gym

- **Step 4** — not built — needs: step 2, stage 84 step 12 — Events

- **Step 5** — not built — needs: step 2, stage 84 step 14 — Online

- **Step 6** — not built — needs: step 2, stage 84 step 13 — Memberships

- **Step 7** — not built — needs: step 2 — Team

- **Step 8** — not built — needs: step 2 — Website

- **Step 9** — not built — needs: step 2 — Across the business: People, the person page, Payments

- **Step 10** — not built — needs: step 3, step 4, step 5, step 6, step 7, step 8, step 9 — The
  last words and the docs

## Questions for the owner

Answered by the owner on 2026-12-02, each as recommended:

1. **Equipment goes in Gym.** Faults go on Gym's home and on Today as a queue, and the equipment
   list goes in Gym settings.
2. **"Member" for everyone who trains.** A personal-training client is a member with a program.
3. **"Mark sent" emails the buyer** a short email with the courier and tracking number, from the
   Shop's message file.
