# ADR 2040: A date of birth, and who is a child

Status: accepted, 2026-12-25 ([stage 144](../stages/144-ages.md), piece 04 of the gym app plan).
Amends ADRs [0803](0803-a-birthday-as-day-and-month-on-person.md) (no year is kept) and
[0642](0642-acceptances-a-record-nobody-changes-and-who-may-agree-for-whom.md) (the host never works out an age). Builds on ADRs
[0540](0540-the-family-link.md) (the family link) and
[0675](0675-consent-to-be-contacted.md) (nobody sends a child news). Migration 2240.

## Context

The host kept no date of birth on purpose, so it could not say that a class is for 16 and over, or
that a linked child has grown up. Staff marked a teenager by hand and had to remember to clear it.
A business now needs ages, and most of the dates it will hold are children's.

## Decision

1. **The full date is its own table, not a field of Person.** `core_person_birth_date`: the person,
   the date, who gave it (the person, a guardian, staff) and when. It is in no `rec_*` view, so no
   list, filter, search, export, dashboard, pack or assistant can read it, now or by a later change
   to a view. It is erased with the person.
2. **Five operations read or write it.** Staff: `person.birthDate.get` and `person.birthDate.set`, by
   a person only. A customer: `me.birthDate.get` and `me.birthDate.set`, for themselves or someone they
   act for. `person.ages` gives staff whole years, for today only: an age on any day asked for would
   let the date be searched out a day at a time. An AI, an automation, extension code and an import are
   refused all five. The audit log says a date was set, changed or removed, never what it is.
   An AI is given no age by `person.agesFit` either, only which things fit. What it is still told is a
   refusal's own sentence ("Zoe is 15. Barbell Basics is for 16 and over."): the business wants the
   reason said whoever books. With the birthday's day and month (ADR 0803), an AI that is refused for
   someone can work out their year. That is accepted: it needs a booking refused for that person, it
   is only for staff who may see them, and every try is in the audit log.
3. **A customer gives it once.** After that the business changes it. Someone a parent acts for
   cannot give their own: they could make themselves an adult.
4. **The birthday follows the date.** Setting the date sets the day and month (ADR 0803), and while a
   date is held they change only with it. Removing the date leaves them.
5. **With a date, the date decides who is a child.** A child is under the signing age (18, or 16: the
   business's setting) on the business's own day. With no date it is a live dependant, as before.
   Someone staff marked is a minor whatever their date says. A 29 February birthday counts on 1 March
   in a year with no 29th.
6. **It is worked out when asked, never written.** One SQL function, `core_person_child`, is read by
   the host (`personFacts`, `visibility/guardians.ts`) and by the triggers that guard an agreement, so
   the two cannot disagree and nothing runs on a birthday.
7. **A guardian agrees only for a child.** For a linked person old enough by their date, the
   guardian's agreement is refused and their own counts. The link still lets the guardian book for
   them and read their bookings: ending that is the family's choice (piece 23).
8. **A merge keeps the survivor's date**, or the duplicate's when the survivor has none. An AI may
   not merge two people when a date would change or be lost.

9. **A guardian answers only for a child who has one.** A form's link and its receipt go to the
   guardian for a child with a live parent linked. Someone under the signing age with nobody linked
   gets their own, and their answers are theirs. News and offers go to no child either way.

## Consequences

- The migration changes a rule existing rows were written under, so it cannot be rolled back by
  putting the old version of the platform back: an agreement made by a grown dependant would be
  refused by the old trigger. No existing row is rewritten or refused: with no dates held, the new
  rule answers as the old one.
- News and offers stop for someone whose date says they are a child even with no parent linked, and
  start for a linked person who has grown up, if they agreed to them.
- Importing dates of birth is not built: they are typed by staff or given by the person.

## Amended 2026-12-25: a parent gives it when adding a child (stage 163, [ADR 2230](2230-a-parent-adds-their-own-child.md))
A parent who adds a child gives the child's date of birth with the name. It is still given once, and
changed by staff only.
