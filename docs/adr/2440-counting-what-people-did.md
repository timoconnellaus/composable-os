# ADR 2440: Counting what people did towards something

Status: accepted, 2026-12-27 (stage 184). Builds on
[ADR 2030](2030-records-only-their-customer-and-their-coach-read.md) (a workout somebody keeps to
themselves), [ADR 2290](2290-a-visit-is-one-record.md) (visits) and
[ADR 2322](2322-tests-results-and-goals.md) (results).

"30 classes in 8 weeks" needs a count of things other packs keep. Community can't read Bookings'
records for every business that has one and not the other, and a count written down goes wrong the
first time a class is ticked late.

## Decision

1. **Two declarations that never name each other.** `counted`, on a record that says someone did
   something: an attended booking is a `class`, a finished session is a `workout`, a test's result is
   a `result`. `tally`, on a record that puts a person in something with a start, an end and a target:
   which of those kinds count. The host joins them. Any pack may declare either, so a new kind of
   thing to count is a line in the pack that has it.
2. **The count is worked out each time it is asked for, and kept nowhere.** A class ticked late, or
   unticked, changes it at once. No job, no number to put right.
3. **One class is one**, by `counted.once` (its class), however many bookings of it there are. It
   counts in every challenge it is for.
4. **Days are the business's.** A challenge runs from the start of its first day to midnight at the
   end of its last, in the business's time zone.
5. **What someone did in its days before they joined counts.** They are shown it before they join.
6. **Staff put a count right with a record beside it** (`tally.added`): so many more or fewer, with
   why, which the person reads. What was counted is never changed for a challenge's sake.
7. **Body weight and body fat can't be counted.** Neither body scans nor goals declare `counted`, and
   they never may. The Community pack also refuses a challenge named for one, or about a test named
   for one.
8. **Asked three ways, from a pack's tool only, about that pack's own object:** `tally.mine` (the caller's own), `tally.board`
   ([ADR 2441](2441-who-is-on-a-challenges-board.md)) and `tally.list` (staff, everybody's). A
   workout somebody keeps to themselves counts for them; staff learn the number and the day of the
   last one, and nothing else of it.
9. **Challenges are in the Community pack**, not one of their own. They need its groups, its posts and
   the switch that says who may be shown. They work with members' posts off, and with no other pack: a
   business with Community alone counts visits and numbers people log.

## Consequences

- No table and no migration.
- A challenge costs a read of each person's records when a board or the staff page opens. The board
  shows 100 and the staff page 1,000 people.
- A record moved to another day, or in the Trash, stops counting or starts to at the next read.

## Considered

- **A counter on each entry, moved by an automation.** Quicker to read, and wrong after the first
  tick that is taken back, a merge of two people or a missed event.
- **A Challenges pack that requires Bookings and Programs.** A trades business that runs a walking
  challenge has neither.
- **Counting from the day someone joins.** The keenest people would lose what they did in week one
  for joining in week two.
