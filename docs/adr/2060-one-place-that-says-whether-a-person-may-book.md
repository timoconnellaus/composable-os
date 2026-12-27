# ADR 2060: One place that says whether a person may book

Status: accepted, 2026-12-25 (stage 146). Builds on
[ADR 0644](0644-enforcement-nobody-pays-or-books-without-what-is-due.md) (the shape of a check in the
transition engine) and
[ADR 0503](0503-time-windows-and-staff-only-on-the-transition-engine.md) (a refusal that says what
staff may do).

## Context

A business stops a person booking for many reasons: staff asked for it, a health answer, a
suspension, classes missed, money owed. Each written on its own would have its own refusal, its own
words and its own end, and a door, a waitlist and a booking screen would each have to know all of
them.

## Decision

1. **A hold is a row** (`core_person_stop`, migration 2260): the Person, a kind, the words they
   read, a private note, from, until, what it covers (bookings, the door, or both), who set it and
   who ended it. Several can be live and the latest end wins. "Until" is a day: it ends at midnight
   as that day begins, in the business's zone.
2. **One question** (`peopleMay` in `packages/core/src/person-stops/may.ts`): may they book, may they
   come in, from when, and the reasons, each with its words and its step (message the business, or
   pay). A later rule adds a hold of its kind, or a reason the host works out
   (`addComputedReason`), and writes no refusal of its own. The answer is worked out when it is asked, from the
   rows and the clock, so a hold ends on its minute with no job.
3. **Money owed is the first reason worked out** (`person-stops/computed.ts`): a balance or an
   invoice past its date, or a subscription whose payments fail, for more than the days the
   business sets. No setting means it never stops anyone. It is over as soon as it is paid.
4. **An object says its records book a Person** (`personRules` in the SDK, a shipped pack's
   declaration only): the Person, the states that count, when it starts, its zone, what kind of
   thing it is. The transition engine asks before such a record is made, taken from a waitlist, or
   given to another Person, for a customer, staff, pack code, an AI and the host alike. The batch
   carries a guard on what was read, so a hold set in the same moment wins.
5. **The order of refusals** is: on hold, the object's own windows, ages
   ([ADR 2041](2041-ages-checked-wherever-someone-books-or-buys.md)), agreements, then what this one
   person can book ([ADR 2063](2063-what-one-person-can-book.md)).
6. **Book anyway.** A person on the staff may book someone the answer refuses, with a reason:
   `anyway: { rules, reason }` on the pack's tool, the shape ages defined (ADR 2041). Its two rules here,
   `person_on_hold` and `person_limited`, need a reason; ages do not. The reason and the rules passed
   are kept on the record (`anywayReason`, `anywayRules`), in the same two fields as ages. Never a customer, an AI, an automation, or a tool a person only
   approved. It is about that Person: a record given to someone else is asked about them afresh, and
   the reason is cleared. It passes only the rules staff were shown (`rules`): someone on hold who is
   also too young is refused for the hold, then for the age, and booked once staff pass both.
7. **Who may see what.** `people:hold` is a new permission: admins hold it, and others by a grant.
   Setting, ending and listing holds is for a person holding it (`actors: ["human"]`, not on MCP).
   `person.hold.list` is the only operation that answers with the note. `person.may` tells other
   staff, an AI and a pack that someone is on hold and until when, never why. The person reads their
   own words through `me.may`, for themselves or a child linked to them. The audit row of a refused
   booking keeps only what `details.logged` names, the sentence without the words or the steps, because
   staff and an AI read it.
8. **A visitor's paid place stands.** Someone on hold who pays as a visitor, not signed in, can't be
   refused without telling a stranger who is on hold. The place is theirs and admins are told.
9. **Merging** keeps a live hold of either Person. **Erasing** removes the holds, limit and emails.

A held person can still sign in, pay, read messages and cancel. A hold on a child is the child's
own: it doesn't stop the parent.

## Consequences

- A pack's tool reads refusals without the reason, because a pack runs with its own permissions and
  its answers can reach an AI. Staff read why on the person's page.
- The door does not ask yet: piece 29 of the gym app plan calls `peopleMay` with what it covers.
- Migration 2260 only adds tables. The code before it runs beside them.

## Amended 2026-12-25 (stage 160, ADR 2202)
Money owed is now read from the failed payments and owed orders the host keeps, so the refusal says the
amount. A child is held for a plan of their own that was not paid for only when the business holds
children too.

## Note, 2026-12-25: the door asks (stage 169)

[ADR 2291](2291-may-they-come-in-now.md) asks this question first, for a hold that covers the door,
then adds the place and the time.

## Amended 2026-12-25: too many late cancels or no-shows (stage 164)

The host itself may now start a hold (kind `missed`, no `set_by`), when a business's own rule says how many
in how many days ([ADR 2240](2240-what-a-late-cancel-or-a-no-show-costs.md)). It is refused, emailed and
ended as any other. A free place on the day may still be booked where the business allows it.

## Amended 2026-12-25 (stage 157, ADR 2171)

Needs (a level, a skill) come after ages and before agreements in the order of refusals. `needs` is a rule
staff may pass with "Book anyway", with or without a reason, as ages are.

Amended 2026-12-26 (stage 180, [ADR 2400](2400-a-warning-is-a-record-and-the-steps-are-the-businesss.md)):
a hold of the kind `suspended` is made and ended by its warning, never by `person.hold.start` and
`person.hold.end`.

## Note, 2026-12-25: a health check is a reason (stage 177)

[ADR 2371](2371-a-health-check-holds-and-only-the-person-hears-why.md) adds a reason whose words are
only for the person and the health team, and one that holds some things and not the rest.
