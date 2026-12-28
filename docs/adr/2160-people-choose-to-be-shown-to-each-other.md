# ADR 2160: People choose to be shown to each other

Status: accepted, 2026-12-25 (stage 156). Adds to [ADR 2090](2090-records-people-make-for-each-other.md)
and [ADR 0433](0433-what-outsiders-are-told-about-places.md). Replaces the choice for issue #233 in
stage [31](../stages/31-bookings.md) (members see only how many places are left).

## Context

A gym's members want to see who else is coming to a class. Until now nobody outside the staff was
told who holds a place: only how many are left. Being named beside a time and a place is also how
someone is found by a person they would rather avoid, so it can't be on because the gym likes it.

Bookings knows who is booked. Community holds what people choose about each other. Neither may read
the other's records, and neither should decide who sees whom.

## Decision

1. **A person says yes, place by place.** A circle's `pause` part names boolean fields in `shows`:
   `classLists`, `boards`, `shoutOuts`. Each starts off, and the contract check refuses one that
   starts on.
2. **The yes is theirs alone.** Those fields are refused to everyone on the staff side, whatever
   their role: staff, the assistant, an import, and the pack's own tools on a staff call (the rule
   ADR 0810 has for a review's words). The member's own tool sets them.
3. **The host joins the two** (`circle.going`, `packages/core/src/visibility/shown.ts`). For a record
   with places whose object names a `going`, it answers how many of those holding a place said
   yes, and up to five of them by picture and short name ("Priya N"). Never whose the picture is.
   `going` names the setting, the states and the time it ends: people said yes to who is going, so
   who was at a class that is over or cancelled is told to nobody.
4. **Who may ask:** someone who holds a place on it, or a parent whose child does, or anyone with a
   live plan or pass to book with. Everyone else gets nothing, and so does everyone while the
   business's setting is off.
5. **Never a child,** by the host's one answer (`isMinor`), whatever is stored. A child is shown
   nobody and can't say yes.
6. **Never someone blocked,** either way round.
7. **It is read each time.** Nothing is copied to the class, so a person who turns it off is gone
   from every class at the next read.
8. **A picture opens only where its person is shown** to the caller: beside a post or comment they
   read (`circle.pictures`), or on a class list they see. `photo.open` asks the same question.

## Consequences

- "8 going" is the people who said yes, not the people booked. The tool's description says so, so an
  assistant doesn't take it for how full a class is.
- No table and no migration: the choices are the Community pack's own fields.
- A business without a circle shows nobody, whatever its setting says.
- Challenge boards and shout-outs ask the same fields when they are built.

## Considered

- **One switch for everything.** Someone happy to be on a challenge board may not want to be seen
  walking into the 6 am class.
- **The setting on Bookings' side, on each booking.** Asked again and again, and a change of mind
  would have to find every booking.
- **Counting everyone and showing those who agreed.** "9 going" over five names tells that others are
  there who don't want it known, and with "places left" it is a count twice.

## Amended 2026-12-27 (stage 184, [ADR 2441](2441-who-is-on-a-challenges-board.md))

The challenge boards and shout-outs this kept switches for are built. Whether one person may be shown
to another is asked in one place for all of them (`visibility/may-show.ts`).
