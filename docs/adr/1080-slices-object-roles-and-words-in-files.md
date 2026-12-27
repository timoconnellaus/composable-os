# ADR 1080: Slices, object roles and words in files

Status: accepted, 2026-12-02. Agreed with the owner in an interview that day; its plan and mockups
are in `.kim/plans/2026-12-01-how-screens-are-designed-slices-and-rules.md` and `.kim/mockups/`.
Amends [ADR 1000](1000-places-and-presets-how-a-business-sees-the-admin.md): a product's places are
grouped into slices. Widens [ADR 1050](1050-a-record-is-made-by-hand-only-as-its-object-declares.md)
and [ADR 1051](1051-a-list-offers-only-the-view-types-its-object-declares.md): an object's declared
role now decides its screens, not only its form and its view types.

## Context

The first gym's staff app went to staging with 14 places and 47 tabs in the owner's menu. 23 of
those tabs were the generic list a pack gets for any object it declares; 14 were screens designed
for their job, and 8 of the 14 were in Team. Events, the shop and memberships, the parts that earn
money, had no designed staff screen at all. Their customers' side (the catalogue, checkout, my
tickets, the course player) was designed.

The owner hit the results in one afternoon:
- a "New ticket" form with a Name and a Void state;
- a free-text time zone;
- a calendar of shop items;
- an event as a generic form.

Each was patched (ADRs 1050 to 1052, U27), but the cause is the default itself. Declaring an object
gives it a table, a record page and a form for nothing, so nobody has to decide what its screens
are for, and nobody does.

The owner, the same week: "everything is a list isn't really how products work"; the sidebar has
"too many" items; and "these rules are essentially the product. The way this product is built is as
much the product as what is built."

## Decision

### 1. Every object declares its role, and the role decides its screens

A pack's object says which of five things it is. `cos ext check` fails an object with no role.

| Role | Examples | What it gets |
| --- | --- | --- |
| `sold` | event, shop item, membership plan, pass, course | a catalogue with pictures; an editor with a live preview of what the customer sees, with draft and on sale as states (stage 84's sell editor); its sales on its slice's home |
| `work` | an order to send, an equipment fault, a time-off request | a queue that opens on what is waiting, one-tap actions with undo, a count of what is left |
| `library` | exercise, procedure, help page, form | search, filters with counts, thumbnails, duplicate and archive, where each is used |
| `setup` | class type, room, ticket type, delivery option | a plain table in its slice's settings |
| `log` | booking, ticket, enrolment, logged set | no tab and no create form; shown on its parent and on the person, made by what creates it (a sale, a booking) |

A role is the default, not a cage: a pack may design a screen beyond it. But it may never fall back
to a screen below it. A `sold` object never gets the generic form; a `log` never gets a tab.

### 2. Slices

A **slice** is an area of the business with its own work: its own home, a short menu and its own
settings. It does not have to sell anything. The gym product's slices are:
- Gym (the day-to-day: Today's work, classes, members, programs, inbox)
- Events
- Shop
- Online (courses and online programs)
- Memberships
- Team
- Website

**People**, **Payments**, **Reports** and **Settings** sit across all of them.

- **Links across the top** move between slices. A slice with something waiting shows a dot. The
  open slice's own menu is the sidebar. On a phone the links are one scrolling row.
- **One Today across every slice** is where the owner lands. It lists what needs doing in each
  slice, with a way into the slice. Each slice's home goes deeper: how it is going and what needs
  doing.
- **One person page for the whole business**, showing what the person holds from every slice.
- **Money:** each slice's home shows its own sales. Refunds, failed payments and payouts are one
  Payments place across the business.
- **No switcher with one choice.** A coach who works only in Gym sees no links; a product with one
  slice shows none either, and the slice is simply the app.
- **One search across the top** finds anything in any slice and opens it in its slice.
- **The product decides the slices.** A product lists its slices, and each pack says which slice its
  screens belong to. An addition can add to a slice or add a new one; it never takes one away
  (ADR 1002).

### 3. Act where you are

An item can be handled at four depths:
1. in place, on its row;
2. on a sheet;
3. on an expanded sheet;
4. on its own page.

Each object's design chooses which depths it gets and what each shows. A shop order to send gets
"Mark sent" in place and a sheet for the courier and tracking number. An exercise may only get its
page. Going straight to the page is allowed, but it is the rare case, not the default.

### 4. A tab exists only where someone goes to do something

Rows reached from somewhere else show on their parent, not as a tab of their own:
- bookings on the class;
- tickets on the event;
- enrolments on the course.

A ticket is made by selling one, so staff use "Add a guest" on the event. There is no "New ticket"
form.

### 5. Every word a person reads lives in message files

- **One file per pack and per product,** keyed, English first.
- **What they cover:** staff screens, customer screens and website blocks, emails, texts and
  notifications, and errors and validation messages.
- **What stays in the code:** descriptions written for the model (tool and operation descriptions)
  stay in English beside it. They change with the code, and the model reads English whatever
  language staff use.
- **A check fails on text written inline.**
- **Each product has a glossary of its terms** (member, class, coach, session, pass). Messages refer
  to it, so a product changes a term once and it changes everywhere. The gym says "member" where
  the CRM says "client".
- **Translation becomes adding a file.**
- **Existing screens move to files as each slice is rebuilt,** not in one change.

### 6. Set-up lists move into their slice's settings

Class types and rooms go to Gym's settings; ticket types to Events'; delivery options to Shop's. A
plain table is right there (S1 and S4 in the screen standards).

### 7. The Shop is rebuilt first

The Shop is the worked example the rules are tested on. The owner named it as the first thing to go
on the website (stage 84), and it was entirely generic. Events follows, reusing the sell editor.

## Consequences

- **Screen-building steps wait.** The screen-building steps of stages 82 to 85 are checked against
  this ADR before they are built. Platform steps with no screens are unaffected.
- **Roles are added to every object** across the existing packs, and the check fails until each has
  one.
- **Product menus change shape.** `products/gym/product.ts` and `products/crm/product.ts` group their
  places into slices; the menu and the coach's menu are drawn from them.
- **The generic list, record page and form stay as parts.** They are what a `setup` object gets, and
  what a designed screen is built from. They are no longer what every object gets by default.
- **New UI rules:** U28 to U32 in `docs/ui-rules.md` record these as rules a review can cite. The
  screen standards map each role to its kind of screen.

## Amended 2026-12-02: the second review

A clean-room second review of every staff screen reached the same verdicts as the first audit and
pushed back on parts of this decision. The owner agreed, in an interview that day (plan in
`.kim/plans/`):

- **A sixth role, `scheduled`,** for things that happen at a time: a class, an appointment, a
  shift, an event on its day. It gets a week calendar and a roll with check-in. A **held** thing (a
  membership, a pass someone holds) lives on the person, with a queue on Today for the ones in
  trouble; it is not a log and gets no tab.
- **The menu cap is five items per role** (what one person sees), not per slice. Overflow says
  where it goes: the slice's settings, or "More".
- **The coach's hour is rebuilt first:** Today, the class list and booking someone in, with
  "orders to send" built alongside only to prove the queue pattern. The rest of the Shop follows.
- **"Remove" is a fourth audit verdict.** Screens that exist only because a table does
  (Bookings, Tickets, Passes, Memberships, Students, Who has what, Recent activity, and their
  record pages) are deleted, not redesigned.

## Amended 2026-12-03: declared screen patterns

Agreed with the owner in an interview that day
([ADR 1120](1120-declared-screen-patterns-and-bindings.md)):

- **What a role gives is a pattern, bound by the pack.** Decision 1's "what it gets" is drawn by a
  shared pattern from the object's binding, not worked out from the role and the fields.
- **Act where you are (decision 3) stays declared as `act`** (ADR 1082). The binding declares
  what the row and the screen show around it.
- **A `work` object that moves through stages may get a board** in place of a queue.

## Note, 2026-12-22 (ADR 1400)

Decision 5's glossary is built ([ADR 1400](1400-a-products-own-words.md)): `Product.glossary`, the
formatter and the terms. The term keys are stage 78's (`customer`, `staffmember`, with `business`
added), not the first list here (member, coach). Message files and the inline-text lint are not
part of it.

## Amended 2026-12-26: one side menu in place of slices ([ADR 2700](2700-one-side-menu-behind-a-switch.md))

Agreed with the owner that day, and for every business since 2026-12-27:

- **Decision 2, slices across the top, is replaced** by one menu down the side that is the same on
  every page. The cap of five items per role is replaced by twelve areas, Settings among them, and
  six pages in each.
- **Decision 6, settings in each slice, is replaced** by one Settings with a menu of its own. The
  set-up lists stay plain tables, in the line of the area they are about.
- **What stays:** one Today, one person page, one search, no switcher with one choice, and
  decisions 1, 3, 4 and 5.

Slices still group a product's places for Settings and for the names of the app's pages; nobody sees
them as a menu.
