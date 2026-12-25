# Stage 153: When and how much people can book

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md), ADRs
[0503](../adr/0503-time-windows-and-staff-only-on-the-transition-engine.md) (windows),
[0505](../adr/0505-window-numbers-through-two-relations-and-settings.md) (a class type's number over
the setting), [0493](../adr/0493-the-allowance-behaviour.md) (what a plan pays for),
[0520](../adr/0520-a-waitlist-on-a-claimant.md) (the waitlist), and this stage's
[2130](../adr/2130-a-window-reads-a-clock-time-and-the-plan-someone-holds.md),
[2131](../adr/2131-limits-on-how-much-one-person-books.md) and
[2132](../adr/2132-class-settings-are-sentences-and-a-class-type-shows-its-differences.md); the
skills `product-gym` and `write-extension`; code: `packs/bookings`, `packs/memberships`,
`packages/core/src/records/{windows,limits}.ts`.

Status: **spec agreed (owner, 2026-12-25)**.

## Goal

A gym sets when booking opens and closes, for whom, and how much one person may hold, on one page
that reads as sentences. Members see when booking opens before they press, and a refusal says what
to do next. Staff see the same line and carry on.

## What it builds

1. **Class settings**, one page for the gym's usual rules, in this order: Booking, Cancelling,
   Waitlist, On the day. A class type's own page shows only what differs, with "Change a rule".
2. **Booking opens** a number of days before, at the same time of day or at a clock time.
3. **Booking closes** when the class starts, or minutes or hours before.
4. **Different for a plan**, or for people paying per class: another number of days, another
   closing time. The longest window of what someone holds wins.
5. **Limits**, each optional: the most held at once, the most in a day, two classes at the same
   time, two in a row. Live bookings and waitlist places count.
6. **A plan used up** says its number and names the gym's plan that covers more.
7. **Staff** are not bound. They see the line and book anyway, with a reason if they give one.
8. **"Booking opens Thu 8:00 am"** on the class, before anyone presses it.

## The settings

| Setting | Choices | A new gym starts with |
| --- | --- | --- |
| Opens | Days before; the same time of day, or a clock time | 7 days, the same time |
| Closes | When the class starts, or a time before | When it starts |
| Different for a plan, or paying per class | Days, closing time | Nothing |
| Most held at once, in a day | A number | Off |
| Two in a row | Minutes that must be between | Off |
| Two classes at the same time | Allowed, not allowed | Not allowed; allowed for a gym already running |

## Acceptance criteria

1. A member on a plan with 14 days books 10 days out; a drop-in is told when it opens for them.
2. "8:00 am, 7 days before" opens at 8:00 am local time on both sides of a clock change.
3. Booking the same minute from two phones never goes past a limit, a place on a waitlist and a
   drop-in being paid for included.
4. A class moved to a time that overlaps another booking keeps both and tells the staff member.
5. Every refusal has its own code and sentence in the timetable's list, never "changed".
6. A gym already running keeps every rule it had: overlaps stay allowed, no limit is set.
7. The same pack in a trades business has none of the gym's words and no limit until one is set.

## Not here

What a cancel or a no-show costs (piece 24), the waitlist's own changes (25), check-in (33),
limits for one person (06).

## Decided by this spec, open to override

- **A class type's own number stands beside a plan's**, and the longer wins. With no plan, the
  class type's own number is everyone's, whatever people paying per class have.
- **A plan keeps its window when this week's visits are used up.** They still hold the plan.
- **Two in a row** is the minutes that must be between two classes, so a gym with ten minutes
  between classes can still stop back-to-back ones.
- **"At once" counts a class until it ends**, then no more.
- **A visitor with no account** who pays for one class can't be counted: nobody knows who they are
  until they pay.
- **One-to-ones** keep their own booking window and are not counted against classes.
- **The plan offered** when visits run out is the cheapest step up on sale: the fewest visits
  above theirs in the same period, or unlimited.

## Suggested build order

1. The host: windows with a clock time and a plan's number, limits, and the two reads.
2. Bookings and Memberships: the settings, the fields, the refusals and what staff see.
3. The screens: Class settings, a class type's differences, the timetable on the web and phone.

## Status

The gym app row in `docs/parallel-work.md` gives piece 13 migrations 2330 to 2339 and ADRs 2130 to
2139: used here are 2330 and 2130 to 2132.

- **Step 1** — in progress — branch `claude/project-thread-0xrq2u` — The host: windows with a time of
  day and a plan's days, limits held in the database, `capacity.entry` and `capacity.clashes`

- **Step 2** — in progress — branch `claude/project-thread-0xrq2u` — Bookings and Memberships: the
  settings, a plan's and a pass type's own days, each refusal's code and sentence, and staff booking
  anyway

- **Step 3** — in progress — branch `claude/project-thread-0xrq2u` — The screens: Class settings, a
  class type's own rules, when booking opens on the web and phone timetables and the drop-in page,
  and what staff read at the desk and on the timetable

Not built, and where it goes: "Tell me when it opens" on a class (its mock-up shows it; it needs a
message of its own), a plan's days in the plan editor (stage 151, built since; they are set in
Class settings, and saving the plan there keeps them), and "Usual rules" beside each row of the class types list, which
is the host's generic list.
