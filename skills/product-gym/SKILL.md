---
name: product-gym
description: What the Gym product is - who it is for, its 14 packs, the gym's words, the owner's slices and places and the coach's menu, the decisions behind them, the known gaps and where its files live. Read before any work that touches the Gym product (products/gym/, its packs, menu, words, setup, demo or scenarios), or a client that runs it.
---

# The Gym product

Describes extension contract version 1.

## Who it is for

An independent gym or studio that runs classes and appointments, has coaches on a roster, sells
memberships, passes, programs, courses, event tickets and a small shop, and has a website. The
owner runs it from the admin, coaches from their own cut-down menu, and members book and train in
the member app. It is not for big chains or multi-site franchises.

The Gym is one definition, `products/gym/product.ts`, built once; every gym runs it (see
[Product](../../CONTEXT.md) in `CONTEXT.md`).

## Packs

The 14 packs in `product.ts`. Each is **general** (a business of another kind would install it
unchanged) or **domain** (serves one kind of business); see
[General pack and domain pack](../../CONTEXT.md).

| Pack | Tier | What it gives a gym |
| --- | --- | --- |
| `bookings` | general | The timetable of classes from weekly series, rooms, coaches, and members' bookings |
| `content` | general | Blog posts and categories for the website |
| `courses` | general | Video courses sold singly or in bundles, watched lesson by lesson |
| `dailychecks` | general | Opening, closing and cleaning checklists, ticked off each day |
| `equipment` | general | A register of the gym's equipment and the faults reported on it |
| `feedback` | general | Review comments on the running app, for building it: on local development and staging only, never used by a live gym (stage 105) |
| `forms` | general | Enquiry, sign-up and feedback forms and their answers |
| `knowledge` | general | Staff procedures read and confirmed, and help pages for members |
| `memberships` | general | Membership plans paid monthly and class passes bought once |
| `programs` | domain | The exercise bank, programs and logged training |
| `rostering` | general | Who works when: duties, shifts, offers, time off |
| `shop` | general | Things sold online or in person, stock, and shipments to send |
| `signage` | general | The screens on the gym's walls (its TV) |
| `ticketing` | general | Events, ticket types and tickets, with check-in at the door |

## Words

The gym's word next to the platform's. Each row links to its `CONTEXT.md` entry, which is the
definition; nothing is redefined here.

| Gym says | Platform says | Entry |
| --- | --- | --- |
| member | a person with a membership or pass | [Membership](../../CONTEXT.md), [Pass](../../CONTEXT.md) |
| coach | the `staffmember` pack role | [Coach](../../CONTEXT.md), [Staff member](../../CONTEXT.md) |
| timetable | classes made by series | [Class](../../CONTEXT.md), [Series](../../CONTEXT.md) |
| weekly classes | series | [Series](../../CONTEXT.md) |
| pass | pass (of a pass type) | [Pass](../../CONTEXT.md) |
| freeze | pause | [Pause](../../CONTEXT.md) |
| cancelled by the gym | a class cancelled by staff with a reason | [Cancelled by the gym](../../CONTEXT.md) |

`words` in `product.ts` is empty today. The gym's words are the menu labels (for example
"Timetable", "Weekly classes", "Everyone").

## Screens

The staff app is in slices (stage 86, ADR 1080): links across the top, the open slice's places as
the sidebar with its settings link, then the places across the business. The owner's menu (the
`admin` menu; `member` and `viewer` see the same menu, cut down by what they may open):

- **Today** (the landing place, first across the top, with the count of what waits for review):
  today's page with its checklists, tasks, approvals ("Waiting for you") and the desk.
- **Classes**: Timetable (the Bookings pack's staff week, `bookings/timetable`; a class opens a
  small card with its coach and bookings, and "Open class" its class list in a panel beside the
  week; Book someone in; for staff, never a coach, a Calendar and Classes switch: Classes lists
  each stream with the classes in it, a class is added inside its stream in a panel beside the
  page, and a class in a stream has its colour on the week; a class's panel changes its times,
  location and capacity from a date and ends it; their week is on an hour scale, where a class is
  dragged to another day or time or made longer, this week or every week, the gym is closed for
  a day or more and opened again, one location is shown alone, and a phone has a strip of the
  week's days over one day's hours; a change that touches booked classes says how many bookings
  move or are cancelled first), Bookings, Appointments, Weekly
  classes ("New weekly class" takes a row for each time, each with its own days), Equipment (the
  register and faults); Class settings.
- **Programs**: Programs (the Programs pack's builder, `programs/builder`: the list, and a
  program opens in it to be edited where it stands; there is no generic list of programs), the
  Plan (`programs/plan`, stage 100: the classes' programs along the weeks, with "Next program" where
  a class's last one ends), the Library (`programs/library`, stage 100: blocks and sessions saved
  to add to any program from the builder's Add box; a block is made there), the
  exercise bank, who has what, and Progressions (their list until the library screen is drawn;
  each person's levels and level changes are left out of the menu, and so are the gym's phases and
  saved warm-ups, kept in the class program builder). The builder is "the sheet" (the owner,
  2026-12-12): a block is a letter in the margin with a line down it, an exercise a flat row whose
  sets are a grid of cells typed into, a progression a ladder of levels each with its own sets, a
  week's sessions tabs (a class's by day, one person's numbered). One person's program shows where
  they stand on each exercise beside it. "New program" opens its own page, for a class or for one
  person. Its frames are on the Programs page of `design/apps/gym.figcraft` ("Session", "New
  program"); a ladder's rungs are **levels**, never steps. Decided and built 2026-12-13 (stage 93 steps 20
  and 21, ADRs 1290 and 1300, PR #912): a class program's sessions are numbered with no weekday
  and it starts on a Monday (the demo's sessions are Push and pull, Legs, Skills), and its
  builder is Hevy-like cards: the gym's phases as labels on a strip of weeks, looped
  repeats, block kinds, no weights, saving as you go with Publish. Mockups:
  `.kim/mockups/class-builder-*.html`.
- **Members**: Members (everyone, memberships to sort, memberships, passes) and Inbox; Member
  settings.
- **Events**: events and their tickets; Event settings.
- **Shop**: what to send, items, stock, suppliers.
- **Online**: Courses (courses, bundles, students).
- **Team**: Team home, roster, time off, pay, procedures, patterns, qualifications, checklists,
  read status, check history.
- **Website**: Website (posts, help pages, forms and their answers) and Screens (the TVs on the
  wall).
- **Across the business**: People (to review, recent activity), Payments (orders and recurring
  payments), Reports (dashboards), Settings.

A slice where something on Today needs attention (a `today.get` item of one of its packs) has a
dot. At laptop widths the links that do not fit go under "More"; on a phone they are a row under
the bar that scrolls sideways. Why the slices are these, and what the design draws that is not
built (a slice's Home, the Door), is in `docs/design/decisions.md` (2026-12-11).

The coach's menu (`staffmember`): Today, then **Classes** (Timetable), **Programs**, **Members**
and **Team** (**My shifts**: their shifts, shifts on offer, time off, calendar; **To read**:
procedures they must read). My shifts and To read are in no owner's menu.

A member's page has six tabs: **Overview**, **Bookings**, **Training**, **Payments**, **Messages**,
**Paperwork**. A supplier's page has its own five.

`absorbs`: Bookings' suggested place is the Timetable.

Settings by slice: Classes (streams, class types, rooms, coaches, closures, services), Members (plans, pass
types), Online (courses), Events (ticket types), Shop (delivery), Team (duties, sections), Website
(categories, help topics). Rostering's own Team settings screen (the trades' page) is left out:
a gym sets Rostering on Settings, under Team.

## Theme

The staff app wears the `Gym` brand, on the web and the phone: `theme: "Gym"` in `product.ts`
(the navy frame, the lime main action, round buttons, bold capital headings; light and dark, as
each person chooses). The colours are the library's (`design/tokens/tokens.css`,
`[data-brand="Gym"]`); change them in the design library, never in the app. A gym's own brand
(`Ghetto Movement`) is its member app's and website's; the staff app never takes it, only its
logo and accent ([ADR 1041](../../docs/adr/1041-a-clients-brand-and-the-pages-it-hosts-for-buyers.md),
amended 2026-12-11).

## Decisions

The reasons are written elsewhere; read them, do not copy them here.

- [ADR 1000](../../docs/adr/1000-places-and-presets-how-a-business-sees-the-admin.md): places and presets.
- [ADR 1002](../../docs/adr/1002-products-built-once-added-to-or-bespoke.md): products built once, added to, or bespoke.
- [ADR 1160](../../docs/adr/1160-a-product-holds-its-whole-composition.md): a product holds its whole composition.
- [ADR 1420](../../docs/adr/1420-a-product-may-turn-build-off.md): the gym has no Build
  (`build: false` in `product.ts`): no Build link, page or builder, enforced by the host. Saved
  views and dashboards stay, made from a list's views, from Dashboards and by the Assistant.
- [ADR 1260](../../docs/adr/1260-a-screen-as-a-records-page.md): a screen as the page of an
  object's records. A link to a program opens the builder on it.
- [ADR 1270](../../docs/adr/1270-training-types-and-body-areas.md): an exercise's training type
  (ten fixed keys) and body areas (five); the gym's old body areas are now "Joints and regions".
  Amended 2026-12-12: progressions, whose rungs the gym calls levels (never steps), and each
  person's level on one, which a coach sets and the member moves up one at a time.
- [ADR 1280](../../docs/adr/1280-online-programs-and-membership-access.md): online programs (the
  `course` kind, shown as Online), done from the day a person joins in numbered sessions, sold as
  a course; a membership plan ticked "Includes online courses" gives every online course; the
  program library and linked copies.
- [ADR 1290](../../docs/adr/1290-class-programs-follow-the-timetable.md): a class program's
  sessions are numbered 1, 2, 3 (no weekday); each class in the timetable runs one of them, set on
  its series, and a class type runs a queue of programs from a start week. Amended 2026-12-22
  (issue #909): a member reads the weekly class of a class they booked and its session number,
  nothing else of it (ADR 0402 amended), so their class shows its own session, not the week's.
- [ADR 1350](../../docs/adr/1350-streams-group-classes.md): a stream groups classes ("Strength",
  "Mobility") and gives them a colour and icon; a class type is in one at most; members see the
  stream's name with a class; a class is added inside its stream, a weekly class for each time;
  its times are changed from a date, a class is moved alone or every week, and the gym is closed,
  each asking first with the bookings it moves or cancels, and each a person's act.
- [ADR 1300](../../docs/adr/1300-the-class-program-builder.md): the class program builder: the
  gym's phases (Base, Build, Peak, Deload, Test), kinds of block, the set table, a coach's note no
  member sees, saved warm-ups.
- [Stage 79's spec](../../docs/stages/79-places-and-presets.md).
- The mockups in [`.kim/mockups/`](../../.kim/mockups/).

## Known gaps

`product.ts` names what the mockups drew that has nothing behind it yet, and leaves it to stage 80:
**Overdue** in Payments, **Mine** and **Unassigned** in Inbox, and Reports' own pages.

Of the class set-up click-through (`.kim/mockups/gym/classes-changes`), stage 102 built streams, a
class added inside its stream, the panel beside the page with a class's times changed from a
date, the week on an hour scale with dragging and stretching, closing the gym, the location
filter, the phone's week strip, an empty half hour pressed to add a class there, Undo after a
class is moved (alone or every week) or its change saved, the stream on a member's bookings
and the Plan's classes under their streams. One day's time changed on a class that is on several
days keeps that day's bookings (`recurring.split`). Not built: on the plan, bars pulled and slid
and a week pressed to open the calendar; dragging on a phone; the filter by coach; locations
added in place; Undo after adding. Its list is in
[stage 102's spec](../../docs/stages/102-classes-set-up-in-streams.md).

A gym set up before 2026-12-22 that never chose a time zone counts in UTC until an admin sets one
in Settings → General: nothing asks for it yet (the app asks only while setup is open). A bespoke
copy (`cos product copy gym`) does not carry `setupRequires` yet.

## Where things live

- `products/gym/product.ts`: packs, menu, words, theme.
- `products/gym/setup.ts`: the set-up records every gym starts with (safety and front-desk
  sections, two help topics, the News category), and one upgrade for gyms already running:
  `equipment:location-from-place`, which carries each item's old free-text place into its
  Location (Equipment 0.2.0, `fieldOptions.carry`) once. An equipment item's **Location** is a
  pick-or-add list (the owner, 2026-12-11): never call it a place, which is a menu section.
- `setupRequires: ["timezone"]` in `product.ts` (the owner, 2026-12-22): the gym's time zone is
  chosen before setup closes. The setup wizard offers the device's zone on its Organisation step
  and has no Skip until a zone is chosen; the host refuses `setup.finish` until then. Everything
  that counts "today" for a gym (Programs for staff, coaches, members and the wall screens) reads
  that one zone (`settings.timezone`).
- `products/gym/demo/`: the demo gym (its class program and client programs in `training.ts`).
- `products/gym/scenarios/`: scenario tests.
- `products/released.json`: the release's packs per product; a pack a product drops is retired here.

A client names its product once, `COS_PRODUCT` (`cos client add --product gym`), and adds to it
with `COS_ADDITIONS`. A client that needs more taken away or renamed starts from a copy:
`cos product copy gym` (bespoke).

## Rules

- Packs stay general and never know they are in Gym.
- A change to the Gym product reaches every gym at the next release.
- A gym that needs something removed or renamed is bespoke; do not edit Gym for one gym.
- A change to `products/gym/` updates this skill in the same PR.
