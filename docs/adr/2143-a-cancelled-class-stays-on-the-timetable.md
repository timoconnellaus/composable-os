# ADR 2143: A cancelled class stays on the timetable

Status: accepted, 2026-12-25 (stage 154). Amends
[ADR 0553](0553-attendance-the-coach-role-moves-and-cancelling-a-class.md) (cancelling a class) and
[ADR 0500](0500-recurring-a-weekly-rule-in-local-time.md) (closures).

## Context

A cancelled class vanished from the timetable. Someone who missed the email turned up, or thought
they had the wrong day. The reason staff typed was sent word for word in the email, so staff either
wrote nothing useful or told everyone about a coach's health.

## Decision

1. **A cancelled class is public like a scheduled one**, until it would have ended. It is crossed out,
   says "Cancelled", and cannot be booked.
2. **There are two reasons.** `membersReason` is what members read, on the timetable and in the email.
   `cancelledReason` stays the staff's own and is in no outside read. Reasons written before this
   stage are in the second, so none of them starts to show.
3. **Staff may fill in one.** With only the members' reason given, it is used for both. With only the
   staff reason given, members read "Cancelled" and no more.
4. **The next one of its kind is on the row**: the first scheduled class of the same class type after
   it that the reader may see.
5. **A closure passes its words on.** `recurring.closures.copy` names the class's fields a closure
   fills when it cancels. "Closed for Australia Day" reaches every class it cancels, from **Close the
   gym** and from the list of closures alike.
6. **It is only text.** The host does not read the staff reason for names or health words, and does
   not copy it across.

## Consequences

The email about a cancelled class reads `class.membersReason`. A gym that has changed that email's
wording and used the old reason in it is asked to look at it again, as for any changed blank.

A tool that lists classes for a customer now has to look at the state. Programs does: a cancelled
class names no session for the day.
