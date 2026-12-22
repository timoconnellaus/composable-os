# ADR 1330: The timetable is changed where it stands

Status: accepted, 2026-12-16 (the owner's answers in the weekly class form interview and the
classes rethink, `.kim/plans/2026-12-16-classes-setup-rethink.md`, and his agreement to the
screens in `.kim/mockups/gym/classes-changes/` the same day). Designed in
[stage 99](../stages/99-classes-set-up-on-the-timetable.md).

## Context

The owner opened the timetable and the class list and found "a map to the source tables and not
an actual well thought through product". Each record behind a class had a screen of its own:
weekly classes were the series table (headed "Series"), dated classes a table whose one button was
"Add a one-off class", and a class type's programs had no screen at all. Setting up one class took
five places. The timetable itself could not add or change a class.

The cause is in the product, not one screen: `product.ts` makes a menu place from
`{ list: "pack.object" }` at no cost, so each table got a screen and no job did. The gym's menu has
22 such entries. Rule U25's example also listed "the timetable" as set-up that lives in Settings.

## Decision

1. **A schedule is changed on the schedule.** The timetable adds a class on the day it runs and
   changes a class from its own menu. There is no Edit mode and no screen of weekly classes. A
   series is a row on its class's page and a chip on the timetable, never a menu place.
2. **This class or every week is chosen first.** A class's menu names both, so nobody is asked
   "this one or all?" after the fact. Every week changes the weekly class from a date
   (`recurring.change`, ADR 0500).
3. **A change that moves booked classes moves the bookings and tells the people,** after saying
   how many before it is saved (U11). Ending a weekly class and closing dates do the same.
4. **What the owner calls a class is one page:** the class type's record page, titled by its name,
   with when it runs and its program (drawn by Programs). The gym's booking rules stay in Class
   settings; only a rule the class has of its own shows on its page (the owner, 2026-12-16).
   "Class type" is
   written only where the two meet.
5. **The coach is set on each class, not the weekly class.** A week's gaps are filled on the
   timetable's Coaches view, by "Same as last week", or on the roster. The staff timetable says "No
   coach"; Today lists the next 7 days' gaps.
6. **Area is a base record inside a Location,** with a capacity as a guide. It replaces Bookings'
   room, and Equipment's items stand in one. Picking an area never fills a class's capacity.
7. **A menu `list:` is for set-up and library objects only.** `pnpm lint` checks a product's menu;
   a table that links two things (a bridge table) is shown on both ends, never as its own screen.
   The gym's entries that break this today are listed as known in the check, each with its issue.
8. **U25 amended:** the timetable is changed on the timetable by those allowed; booking rules stay
   in Settings.

## Consequences

- Bookings gains operations (`classAdd`, `weeklyChange`, `weeklyEnd`, `classChange`, `close`,
  `coachSet`, `coachesCopy`, `noCoach`) and loses its made-by-hand series and one-off forms.
- A weekly class whose session differs by weekday is one series per weekday until a series can
  hold a session per weekday.
- The same split (a pattern apart from the schedule it makes) exists in Team's Patterns beside the
  roster; this decision applies there when it is redrawn.
- The rest of the gym's bridge-table places (Memberships and Passes, Stock, Tickets, Students,
  Answers, Faults, Patterns) are swept one issue at a time.
