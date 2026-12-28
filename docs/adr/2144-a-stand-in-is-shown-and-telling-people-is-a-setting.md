# ADR 2144: A stand-in is shown, and telling people is a setting

Status: accepted, 2026-12-25 (stage 154). Amends [stage 31](../stages/31-bookings.md), decision 16
("nobody is told when a coach changes").

## Context

The owner decided in stage 31 that a change of coach is not worth an email. The timetable then showed
the new coach with no sign that anything had changed, and some gyms' members book for the coach.

## Decision

1. **A class keeps who usually takes it.** `usualStaffMember` is filled from its weekly class when the
   class is made and when the weekly class changes. Only the host writes it.
2. **A stand-in is anyone else.** When the coach on a class differs from the usual one, the timetable
   answers `standsInFor` and the screens show "Sam for Mia". A one-off class has no usual coach.
3. **Telling people is a setting**, "Tell people booked when the coach changes", off to start with. On,
   the people booked are emailed or texted as their other booking messages are.
4. **It is told for a class still to come**, whether one class changed or its whole weekly class did.
   Changes within two minutes make one message, one changed back makes none, and nobody is told that
   a class has no coach yet.

## Consequences

Decision 16 stands for every gym that leaves the setting off, which is all of them today.

Classes made before this stage have no usual coach until their weekly class next makes or changes
them, so a stand-in already arranged for the coming weeks shows as the coach alone. Nothing is
filled in for them: the host cannot know who was meant.

## Amended 2026-12-27: one to ones (stage 174, [ADR 2346](2346-a-stand-in-and-a-free-no.md))

A stand-in for a one to one is always told to its client, because they may say no. The setting here is for
classes.
