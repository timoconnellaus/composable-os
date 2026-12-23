# Screen standards

What a finished screen has. The [UI rules](ui-rules.md) judge what is on a screen; these say what
must be there. They were agreed with the owner on 2026-11-30, after the first client's staff app
went to staging with screens that broke few rules and still lacked most of what their job needs
(an exercise's form without four of its fields, no filters, nothing showing where an exercise is
used).

- **Every screen is one of five kinds.** A screen made of two (a library with its editor) meets
  both standards.
- **An object's role decides its kinds** (U28, ADR 1080):
  - a sold object gets a library (its catalogue) and an editor that meets E6 in full;
  - a scheduled object gets a calendar with its roll (a day's-work screen);
  - a work object gets a day's-work screen;
  - a library object gets a library and an editor;
  - a set-up object gets a set-up page;
  - a log gets no screen of its own and shows on its parent's record page;
  - a thing a person holds shows on the person, with a queue for the ones in trouble.
- **A PR that adds or changes a screen names its kind** and meets every line of that kind's
  standard, or says which line it leaves out and why, and the owner agrees. A line marked "where it
  applies" is left out without asking when it plainly does not apply, and the PR says so.
- **A finding about a screen cites the line it misses** ("misses L2"), as a finding against a UI
  rule cites the rule.
- **Primitives are shared; patterns are chosen; generic screens are a deliberate choice** (ADR
  1081). No screen hand-writes a primitive a shared part holds (a select, a labelled field, an
  error line, a button, a sheet); when the part is missing, adding it to the shared set is part of
  the work. Patterns (a queue row, a catalogue card, a calendar) are reused where they fit, chosen
  in the screen's design (its FigCraft frame, U33), and a part made for one screen is fine. A generic screen made from an
  object's fields is used only for set-up lists, and only where the design chose it.
- **A screen that fits a named pattern is a binding** (U37, ADR 1120, added 2026-12-03): the pack
  declares what fills each of the pattern's slots ([screen-patterns.md](screen-patterns.md)). The
  pattern meets its kind's lines that are about behaviour (D2's undo, D4, L3, L4, E2, E5, R4); the
  binding meets the ones about content (D1, D3, D5, L1, L2, L5, L6, E1, R1 to R3). Its PR names the
  pattern and links its FigCraft frame, which the owner agreed before the build (amended
  2026-12-08: the frame takes the place of the workbench approval; the workbench is dropped). A
  screen no pattern fits is a hand-written block, designed as a FigCraft frame the same way.
  (Amended 2026-12-23, ADR 1770: wherever this list says a screen's FigCraft frame, in the
  line above this one, in this one and in the next, read the mock-up the owner agreed. No
  frame is drawn for a new or changed screen.)
- **Every screen passes the tailoring tests (U34)** and is built from a FigCraft frame the owner
  agreed (U33, amended 2026-12-08; [`design/README.md`](../design/README.md)). The frame is drawn
  from the shared parts' components, and the built screen is checked against it. Money, dates and clock times come from
  the display helpers (`packages/sdk/src/display.ts`), never a formatter of the screen's own:
  `pnpm lint` refuses one (`scripts/check-display.mjs`).
- **Before a place is built or rebuilt,** its screens get a short "what good looks like", written
  from these standards and agreed with the owner.

## Page widths

A page has one of three widths, by its kind ([ADR 1316](adr/1316-three-page-widths.md), agreed
2026-12-22). There is no fourth, and a page's width does not change with its tab or its state.

- **Wide** fills the window, with no cap on any screen.
- **Standard** is centred, at most 1280 px.
- **Narrow** is centred, at most 768 px.
- On a phone all three are the full width with 16 px of padding.

| Kind of page | Width |
| --- | --- |
| A table or a list (People, Orders, Automations, Tasks, a library) | Wide |
| A board | Wide |
| A timetable or a calendar | Wide |
| A roster | Wide |
| A builder or an editor | Wide |
| A record page (a person, an organisation, a pack's record) | Standard |
| A dashboard, and Today | Standard |
| A detail page (an order, a subscription, an automation, a conversation) | Standard |
| A settings page that is mainly a table (Users, Audit log, Integrations) | Standard |
| Any other settings or set-up page | Narrow |
| A form or a wizard | Narrow |
| A feed (Inbox, Notifications, Activity, Approvals) | Narrow |
| A public page (Enrol, Order, Accept, Desk) | Narrow |

- **A page says its width once.** A page in the shell says it on its route
  (`staticData: { pageWidth }`); a pack's screen says it in the pack's manifest
  (`screens.<key>.width`). The page frame (`PageLayout`) applies it to the header, the body and
  the save bar, and the loading page takes the same one.
- **No width is written by hand.** A page outside the frame takes `pageWidthClass` from
  `packages/ui`. `pnpm lint` refuses a column centred at a `max-w-*` of its own in the app or a
  web block (`scripts/check-page-widths.mjs`).
- **A PR that adds a page names its width** beside its kind.
- **A design shows the page at 1440 px or wider** as well as at 1024 px.

## 1. A library: things you keep and pick from

The exercise bank, shop items, courses, procedures, forms, equipment, membership plans.

- **L1.** Search, and a filter for every attribute people choose by, with counts.
- **L2.** Each row shows enough to pick the right one without opening it, with a picture or
  thumbnail where the thing has one.
- **L3.** The list stays put while one is open, beside it or on its own page.
- **L4.** Add, duplicate and archive. Never a plain delete of something other records use.
- **L5.** Each one shows where it is used, so an edit or an archive is safe.
- **L6.** An empty library says what it is for and offers the first one, or a starter set.
- **L7.** Where it applies: bring many in at once, change many at once, and merge two that are the
  same.

## 2. An editor: making or changing one thing

An exercise, a program, a course, a form's questions, an event.

- **E1.** Every field the record has is on the form, or the pack names it as deliberately left out.
- **E2.** One rule for a form's fields, on every form of every product
  ([ADR 1317](adr/1317-one-rule-for-a-forms-fields.md), the owner, 2026-12-22). Each field says
  its own need (`need` on `Field`), and the rest follows from it:
  - only an optional field is marked, "(optional)" in grey after its label; a required field has
    no mark and no asterisk;
  - an optional field a form rarely needs starts behind a small link ("+ Add email"), and is shown
    once opened or when it holds a value;
  - the button is never held back for a missing field: pressing it goes to the first one, and
    each says under itself what it needs, in plain words ("Add a mobile number").

  Where a person is added, First name is required and Last name is optional.
- **E3.** Pictures and video are added and seen in place, not as a pasted link.
- **E4.** Related things are picked by search, never from a wall of buttons (U5).
- **E5.** It is clear whether changes are saved, and leaving with unsaved changes asks first.
- **E6.** Where customers see the thing (always, for a sold object): a preview of what they will see, and draft and published
  as different states.

## 3. A day's-work screen: what staff do during the day

Today, a class list, booking someone in, orders to send, the roster, faults to fix.

- **D1.** Opens on now: today, this week, what is waiting.
- **D2.** The common action is one tap, with undo (U20).
- **D3.** Shows what is left to do and what is done, with a count.
- **D4.** Works on a phone, one-handed, with 44px targets (U10).
- **D5.** Every action the pack supports for this work has a button here.
- **D6.** Where two people work the same list at once: it updates when someone else changes it.

## 4. A record page: one member, one class, one order

- **R1.** A header that says who or what this is, and its state, at a glance.
- **R2.** A few tabs, each a question (U26); the first answers what people most often come to find.
- **R3.** The actions for this record in one place, the common one first.
- **R4.** What happened to it, and who did it.
- **R5.** Related records are named and linked, never shown as ids (U14).

## 5. A set-up page: what the business offers and its rules

Class types, ticket types, booking rules, the pay period.

- **S1.** In Settings → Your business, under the place it is about (U25).
- **S2.** Each setting says what it changes, in the business's words, with a sensible default (U22).
- **S3.** A change that affects customers or money says what will happen before it is saved (U11).
- **S4.** Reached by a link from the day's-work screen it governs.

## Example: the exercise bank

A library with an editor. On 2026-11-30 it missed L1 (no filters, though an exercise has a theme, a
level, equipment and body areas), L2 (no thumbnail), L3 (the form opens above the list), L4 (no
duplicate or archive), L5, L6 (an empty bank said "No exercise matches."), E1 (four fields not on
the form), E2, E3 (a pasted link), E4 (every other exercise as a button) and E6 (no preview of what
a member sees).
