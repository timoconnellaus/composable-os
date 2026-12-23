# ADR 1780: The times a crew can all make

Status: accepted, 2026-12-23 (stage 104; the owner's answer of the same day: a visit is moved only
to a time that works, the office may go past hours, leave or the travel gap with a warning, a
tradie may not, and nobody is ever in two places at once).

## Context

A visit moves with its whole crew in one write ([ADR 0751](0751-times-that-follow.md)), and the
host refuses the write when anyone would be in two places (`double_booked`). Everything else was
found out only by trying: a move outside someone's usual hours came back as a warning after it
was saved, someone away was told only to those the host tells
([ADR 0625](0625-restricted-pack-permissions.md)), and a visit ten minutes after another across town was
nobody's business. The Move sheet offered any time and the phone offered a free-typed one.

To offer only times that work, something has to answer before the write. The facts are the
host's: the roster (`core_staff_time`), usual hours and time off. Usual hours and time off are
read only by their person or someone who rosters, so a pack's tool called by a tradie cannot
work the answer out itself, and must not be handed the reasons.

## Decision

1. **`staffing.fit` answers whether a group can work at some times.** A tool-only read for a
   shipped pack: for some staff accounts, or for the people on the shifts that follow a record's
   times (`together`: a visit), it gives each person's live shifts in a window of at most seven
   days and, for each of up to 64 candidate spans, whether everyone is inside their usual hours
   and not away. With `together`, the record's own shifts are left out, being the ones moved.
   Someone with no usual hours works at any time; hours kept for some kinds of work only are an
   appointment book's and are not usual hours.
2. **It does not judge a clash or a gap.** The shifts it gives are times, the object and the
   record's id, as the roster read gives them (`staffing.week`), without the minutes kept free
   around them. The pack
   compares its candidates with them, because only the pack knows which shifts are at one place.
   The write still decides: `double_booked` is refused there as before.
3. **Who is told why.** A person who rosters is told who is not working and whether they are
   outside their hours or away. Anyone else, and an assistant acting for anyone, gets yes or no
   for the group, must be one of its people (`fit_own_group`), and asks only from yesterday to
   21 days ahead (`fit_window`), so being on one visit with someone does not open that person's
   year. A record with nobody on it answers every time as working.
4. **A crew role reaches it only by a record it reaches.** A pack role limited to the records
   that name its holder ([ADR 0755](0755-the-mine-reach-for-pack-roles.md)) may ask
   with `together` for a record of an object its reach covers, held as `record.get` is, and never
   with accounts it names itself. No other limited role reaches it. This is new for such a role,
   which has no roster read otherwise: on a visit it shares, a tradie sees when the others on it
   are booked over those days (times only, no site or customer of a visit they are not on), as
   the drawn Move visit screen shows.
5. **The travel gap is the pack's.** Jobs keeps `travelGapMinutes` (30 to start, 0 to 240): a
   time is offered only when each of the crew's other visits at another site is that far clear
   either side. Two visits at one site need no gap. A shift Jobs cannot place (another pack's, or
   a visit the caller does not read) counts as another site. Real driving times come later.
6. **Jobs offers and checks.** `moveTimes` answers a day's times for a visit, what else its crew
   has on that day, and the next day within fourteen that has a time when the day has none.
   `moveVisit` reports what a move goes against (`outside_hours`, `travel_gap`, and
   `not_working` where the caller is not told who) and, with `onlyIfClear`, refuses instead
   (`move_not_clear`, naming each, with `away` for a rosterer). Where the host does not answer
   the caller, or the visit is more than one call reads, `onlyIfClear` refuses as
   `move_not_checked` and a plain move goes ahead with the host's own warnings. The office's sheet asks with
   `onlyIfClear` first and again without it once the person has ticked "Move anyway".

## Consequences

- A tradie on a visit learns that a day has no time, never that someone is away.
- Someone who schedules but neither rosters nor is on the visit is not answered: `moveTimes`
  refuses them, `moveVisit` with `onlyIfClear` refuses as `move_not_checked`, and a plain move
  goes ahead with the host's own warnings alone, as before. Whether
  scheduling should carry this read is open.
- A crew account does not read Jobs' settings, so it is offered times by the 30 minute gap even
  where the business chose another. The tradie's own move must carry the business's gap.
- The tradie's own move, which may never go past a caution, is a tool of its own and not built
  here: `moveVisit` stays the office's.
- A day's offer is one `staffing.fit` call; finding the next day with a time is up to fourteen
  more, each bounded.

## Amended 2026-12-24: the office's sheet, as the owner agreed it

The owner agreed the drawing of the office's Move sheet on 2026-12-24
(`.kim/mockups/trade/move-a-visit/times-that-work.html`), and it is built
(`packs/jobs/blocks/jobs-schedule/move.tsx`, written by hand: ADR 1770). Three things changed to
build it:

- **`moveTimes` judges a time of the caller's own.** With `check` (a start), it also answers
  what that time goes against: who would be in two places (`clash`), whose visit at another
  site is inside the travel gap (`near`), and who is not working (`notWorking`, to someone who
  rosters; otherwise only `working`). The sheet shows this as the time is chosen, so the rule
  stays the host's and the screen holds none. It also answers the job's title and who is rung
  about the move (the tenant, else the customer: name and phone).
- **The sheet does not ask twice.** It sends `onlyIfClear` for a time that was offered or that
  goes against nothing, and leaves it off only once the person has read what the time goes
  against and ticked "Move anyway". A clash has no tick: the sheet will not send it, and the
  host refuses it whatever is sent.
- **A reason is kept.** `moveVisit` takes a `reason` and keeps it on the visit (`movedReason`)
  with who moved it; putting the visit back clears it with the rest.
- **Nothing is sent unjudged.** While the host has not answered for a time the office chose, or
  its answer failed, the sheet sends nothing. A time the host answered for but could not judge
  is shown as not checked, and moves only with the tick. So is a time chosen by someone the
  host does not judge times for (`move_times_reader`: they schedule, but neither roster nor
  are on the visit): the plain move the Consequences above describe now takes that tick.
- **A whole-day visit moves by its day.** It keeps its hours, so the sheet offers days, not
  times, and the host judges each day at those hours (`wholeDay`, with `checked` always given).
  Only someone away counts against it: its hours are the job's, not a person's, and it stays on
  its site, so usual hours and the travel gap are left out. `moveVisit` judges it the same way
  (before this it judged a whole-day visit not at all).
- **A move clears the arrival window.** The window the customer was told was for the old time,
  so `moveVisit` and a tradie's own move clear it unless a new one is given with the move. The
  sheet's Undo gives the old one back.
- **A move back with a reason is a move.** Putting a visit back where it came from wipes the
  record of the move only when no reason is given (the Schedule's Undo); with one, it is kept
  as a move of its own.
