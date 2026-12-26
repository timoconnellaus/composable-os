# ADR 2234: Turning 18 ends a parent's access

Status: accepted, 2026-12-25 ([stage 163](../stages/163-parents-and-children.md)). Amends ADR
[0540](0540-the-family-link.md), where a link was live until staff ended it.

## Decision

1. **A family link gives nothing from the dependant's 18th birthday**, on the business's own day. The
   visibility seam and the write guard read the birthday (`core_person_link_open`), so no job has to
   run on time for a parent to stop reading.
2. **Unless the grown child says it may stay** (`core_person_link.kept_at`), from four weeks before or
   any day after. They can change it at any time.
3. **Both are told** four weeks before, and the parent on the day.
4. **Payments carry on.** Who pays is not the link's to decide: a plan a parent pays stays theirs to
   pay, and to cancel, until one of them changes it.
5. **Staff may link to someone who is 18 or over** only by saying that person agreed. Links to people
   already 18 when this was released stay as they were: staff made them knowing it.
6. It is 18 whatever the signing age is. A business that signs from 16 still lets a parent of a 17
   year old book for them.
7. **A parent's debt stops holding them** (ADR 2202) on the same day, where the business has set that
   money a parent owes stops their children's bookings.

## Consequences

- Someone with no date of birth on file never turns 18 here. Their link stays until staff end it.
- A release before this one would let a parent read an adult child's records, so migration 2430 is
  marked breaking and is not rolled back across.
