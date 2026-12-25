# Stage 145: Opening hours, staffed hours and special days

Read first: [`AGENTS.md`](../../AGENTS.md); stage [64](64-multi-location.md) and
[ADR 0910](../adr/0910-locations-a-base-record-inside-the-one-organisation.md) (locations),
[ADR 0762](../adr/0762-open-hours-and-free-times.md) (when a member of staff takes appointments: a different
thing), [ADR 0500](../adr/0500-recurring-a-weekly-rule-in-local-time.md) (weekly classes and closures), stage
[36](36-inbox.md) step 5 (the inbox's hours); code: `packages/core/src/locations/`,
`packages/core/src/recurring/index.ts`, `packs/bookings/`.

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A business says when it is open, when someone is on, and what is different on a public holiday.
Its rooms, its member app and its website all read the same hours, and later its doors do.

A business that sets nothing works as it did before: nothing says it is open or shut, and nothing
is refused for being outside hours.

## What it is

1. **Two weekly shapes for each location: Open and Staffed.** Each is a list of days, a from and a
   to. A day may have several stretches. A stretch that ends at or before it starts runs past
   midnight; one that ends when it starts is the whole 24 hours. Not set is not the same as none:
   not set says nothing, none says "nobody on".
2. **Special days.** A date, a name, and for Open and for Staffed one of: the usual hours, other
   hours, closed. The public holidays of the location's state or country are listed for the next 12
   months, each on the usual hours until someone changes it. The dates ship as data with their
   source. Nothing is fetched.
3. **The shape other things carry.** An object declares `keepsHours`, naming a choice field whose
   answers are the same as the business, only while staffed, or its own hours. Rooms have it here.
4. **One question the host answers** (`openingHours.now`): is this location open, is it staffed, is
   each room open, and when does each next change. Staff, members and the public may ask it.
5. **A special day and the timetable's closure are one thing to a person.** Making either shows in
   both. A special day that stops classes shows how many are on that day and how many people are
   booked, and cancels them only when a person says so, through the closure the timetable makes.

## Settings

| Setting | Choices | Starts as |
| --- | --- | --- |
| When members can be here | 24 hours every day, or set times by day | Not set |
| When someone is on | Times by day | Not set |
| A room is open | Same as the gym, only when staffed, its own hours | Same as the gym |
| A public holiday | Usual hours, other hours, closed | Usual hours |
| Public holidays for | A state or country the platform has dates for | From the business's country, when it has one set of dates |

They are on Settings, Opening hours: a set-up page, narrow, saved with one Save. A special day is a
page of its own. The words "gym" and "members" are the product's.

## What a member sees

The member app's Account has the gym's page: "Open now", "Staffed until 7:30 pm", each room's
hours, and what is coming up ("Good Friday, 26 March: no staff, no classes"). It says why a room is
shut: "Open while staff are on".

The public website reads the same answer without signing in. It never holds a note, a staff name or
the reason typed on a timetable closure.

## Not here

Doors (piece 29). Rooms a member books (piece 18). A switcher between locations (piece 28): the
hours are kept for each location, and the page sets the main one's.

## Acceptance criteria

- 6:00 am to 12:00 pm and 3:30 pm to 7:30 pm on one day are kept and shown right.
- A gym open 24 hours with staff in the day reads "Open 24 hours", and "Staffed until 12:00 pm" at
  11 am.
- On the night the clocks change, "open" is still right.
- Closing Good Friday cancels that day's classes only after the count is shown and confirmed, and
  tells the people booked.
- The public reads the hours without signing in, and reads nothing else through them.
- A closure made on the timetable is a special day in Settings; a special day that stops classes is
  a closure on the timetable; undoing either undoes both.
- A room that is open only while staffed is shut when nobody is on, and says why.
- A business that has set nothing is told nothing and refused nothing.

## Suggested build order

1. The hours, the special days, the holiday dates and the question the host answers.
2. Rooms carry the shape; closures and special days are one thing.
3. Settings, Opening hours, and a special day's page.
4. The gym's page in the member app.

## Status

- **Step 1** — built — PR #1297 — The hours and the question

- **Step 2** — built — PR #1297 — Rooms and closures

- **Step 3** — built — PR #1297 — Settings, Opening hours

- **Step 4** — built — PR #1297 — The gym's page in the member app

  What differs from the plan: no web block (a website reads `openingHours.now` itself). The page
  in the member app is a row called "Opening hours", with the location's name under its title. Its
  words live in the client package, so the phone and a website say the same. Days that repeat are
  one row with day buttons, not a row a day as drawn. A closure over several days is changed on the
  timetable, and closing from Settings waits for one open location (ADR 2053).

## Note (2026-12-25, stage 169)

Getting in reads these hours: whether it is open and whether someone is on (ADR 2291).
