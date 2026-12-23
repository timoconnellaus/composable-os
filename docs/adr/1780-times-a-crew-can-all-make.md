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
2. **It does not judge a clash or a gap.** The shifts it gives are the roster every member of
   staff already reads (`staffing.week`), without the minutes kept free around them. The pack
   compares its candidates with them, because only the pack knows which shifts are at one place.
   The write still decides: `double_booked` is refused there as before.
3. **Who is told why.** A person who rosters is told who is not working and whether they are
   outside their hours or away. Anyone else, and an assistant acting for anyone, gets yes or no
   for the group and must be one of its people (`fit_own_group`).
4. **A crew role reaches it only by a record it reaches.** A pack role limited to the records
   that name its holder ([ADR 0755](0755-the-mine-reach-for-pack-roles.md)) may ask
   with `together` for a record of an object its reach covers, held as `record.get` is, and never
   with accounts it names itself. No other limited role reaches it.
5. **The travel gap is the pack's.** Jobs keeps `travelGapMinutes` (30 to start, 0 to 240): a
   time is offered only when each of the crew's other visits at another site is that far clear
   either side. Two visits at one site need no gap. A shift Jobs cannot place (another pack's, or
   a visit the caller does not read) counts as another site. Real driving times come later.
6. **Jobs offers and checks.** `moveTimes` answers a day's times for a visit, what else its crew
   has on that day, and the next day within fourteen that has a time when the day has none.
   `moveVisit` reports what a move goes against (`outside_hours`, `travel_gap`, and
   `not_working` where the caller is not told who) and, with `onlyIfClear`, refuses instead
   (`move_not_clear`, naming each, with `away` for a rosterer). The office's sheet asks with
   `onlyIfClear` first and again without it once the person has ticked "Move anyway".

## Consequences

- A tradie on a visit learns that a day has no time, never that someone is away.
- Someone who schedules but neither rosters nor is on the visit is not answered: `moveTimes`
  refuses them and `moveVisit` moves with the host's own warnings alone, as before. Whether
  scheduling should carry this read is open.
- The tradie's own move, which may never go past a caution, is a tool of its own and not built
  here: `moveVisit` stays the office's.
- A day's offer is one `staffing.fit` call; finding the next day with a time is up to fourteen
  more, each bounded.
