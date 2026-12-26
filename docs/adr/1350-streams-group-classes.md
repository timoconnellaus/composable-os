# ADR 1350: Streams group classes

Status: accepted for the build branch, 2026-12-22. The owner decided streams in the class set-up
click-throughs (2026-12-17 and 18, `.kim/plans/2026-12-16-designing-from-the-users-objects-the-rules-and-a-review-of-t.md`,
"streams, a plan view and a calendar view" and "A class is added inside its stream") and asked for
them to be built on a branch on 2026-12-22. Decisions 4 and 6 open a field to the public and are
his to confirm before this merges ([ADR 0402](0402-staff-and-customers.md)). Built in
[stage 102](../stages/102-classes-set-up-in-streams.md).

## Context

A gym runs many classes that belong together: say "Barbell basics" is Strength, and "Morning
Mobility" and "Stretch and reset" are Mobility. Staff want to set up and read classes in those
groups, and members want to see which group a class is in. Bookings had nothing above a class type:
a class type carries a colour of its own, and that is all.

In the click-through a class is "what runs" with its days and times, and a stream groups classes
and gives them their colour and icon. In the pack the thing with a name that runs is the class
type (ADR 1330, decision 4: what the owner calls a class is the class type), and each of its times
is a weekly class (`bookings.series`).

## Decision

1. **A stream is Bookings' own object,** `bookings.stream`: a name (one stream per name), a colour
   and an icon, each from a fixed list kept in the pack (`packs/bookings/streams.ts`), and an
   order. The list of colours has no red: red is what needs attention. It is a general
   pack's object: a yoga studio or a swim school groups its classes the same way.
2. **A class type is in one stream at most,** by `classtype.stream`. The stream is not copied onto
   weekly classes or dated classes: it is read from the class type each time, so moving a class to
   another stream is one write and nothing is left stale (as the owner chose for a member's
   session number, 2026-12-22).
3. **A stream deleted leaves its classes on, in no stream.** Nothing rewrites the class types: a
   class type whose stream is gone reads as in none, for staff and members, and a stream restored
   from the Trash has its classes again.
4. **Members and the public see the stream with a class.** `x.bookings.timetable` and `classGet`
   answer each class's stream (name, colour, icon), read through the public's own reads. For
   that a stream's name, colour and icon are public, and a class type's `name`, `order` and
   `stream` are public where its name and order were for signed-in members only. A class's title,
   public already, is its class type's name, so this tells the public nothing new but the stream.
   The class type's booking rules, price and pay minutes stay unread by members and the public.
5. **A class is added inside its stream, by one operation.** `x.bookings.classAdd` makes the class
   type, in the stream given, and one weekly class for each time, each time with its own days: a
   class at 6 am and 6 pm is two weekly classes (the owner, 2026-12-17). The weekly classes are
   made all or none (`record.createMany`). A name a class that is on already has is refused; a
   class type of that name with no weekly class on is taken up again, so a call that stopped after
   its first write is finished by calling again. It sets no coach (ADR 1330, decision 5).
6. **Setting classes up is its own permission,** `bookings:timetable`, on `classAdd` and on the
   set-up read `x.bookings.streams`. Any member of staff holds it; no pack role does, so a coach
   sees none of it (the owner, 2026-12-16). It is not grantable to a coach.
7. **A stream is made, changed and removed as a record** (`record.create`, `record.update`,
   `record.delete` on `bookings.stream`) and a class moves to another stream by `record.update` on
   its class type: the host's own rules and audit, and no tool that deletes.

## Consequences

- The stream's colour is a class's colour on the staff week. `classtype.colour` is still there and
  still unused by the staff screens; it is left alone until the owner says whether a class in no
  stream keeps a colour of its own.
- A class type's name and order are now public. A deployment that kept a class type's name from
  the public while showing its classes' titles had no way to do so before either.
- Programs' Plan lists its classes under their streams (`programs-builder/class-plan.tsx`), read
  with `record.list` on `bookings.stream`, their colours from Bookings' client. An account that
  cannot read the streams sees the classes in one list, as before.

## Amended 2026-12-22: a class's times, a move, a closed day

The owner asked for the rest of the click-through the same day. Decided with it:

8. **A class's times are changed from a date, by one operation.** `x.bookings.classTimes` takes
   every time the class is to have from the date: a time left out ends the day before, a new one
   starts, a changed one moves its classes. `x.bookings.classMove` moves one class, or its weekly
   class from that class's date (the calendar's drag). Both sit on the platform's
   `recurring.change`, which now previews ([ADR 0500](0500-recurring-a-weekly-rule-in-local-time.md),
   its note of this date). These stand in for stage 99's `weeklyChange`, `weeklyEnd` and
   `classChange`.
9. **Nothing booked moves or is cancelled unasked.** Each of `classTimes`, `classMove` and
   `closeGym` first answers `confirm` with the classes and bookings it would move and cancel, and
   is done only when called again with that count; a count that no longer holds is refused. The
   people booked are told by the automations already there (`classChanged`, `classCancelled`).
10. **These are a person's act** (`personApproves`), with `bookings:timetable`: a person's own
    call runs, an assistant's or an automation's waits for approval. A coach holds none of them.
11. **Closing the gym is a closure made from the calendar** (`closeGym`), and opening it again
    removes the closure (`openGym`). What a closure cancelled stays cancelled: the host does not
    bring a cancelled class back, and the people booked were told.
12. **A member's bookings carry the stream** (`x.bookings.mine`), read as the timetable reads it.

## Amendment, 2026-12-22 (the owner's decision the same day)
Decision 4 opened a class type's `name`, `order` and `stream` to the public for every class type.
The owner decided visitors see only what they can book. So:

- The public and members read those three fields only of a class type that is not booked by staff
  only (`public.when: { field: "staffOnly", is: false }`; the condition is new, ADR 0438's note
  of this date). A staff-only class type is not found by its id, in a list or by its name.
- A member reads those fields of a class type they are booked into, whatever its rule
  (`customerVia` from their booking's `classType`), so their bookings show its stream.
- Staff read every class type as before. A coach's role reads classes, not class types; their
  day shows each class under its class type's name.
- Not changed: a scheduled class of a staff-only class type is still on the public timetable
  under its own title, with no stream, and booking it answers "This class is booked by the gym.
  Ask at the desk." Hiding those classes is the owner's to decide.

## Note (2026-12-25, stage 168, ADR 2280): a class type at a location

A class type is the whole business's. Its booking rules, ages and drop-in price may differ at a
location, and each class and weekly class is at one.

## Amendment, 2026-12-25 (stage 154)
Beside its stream a class has **labels**, the gym's own words that members filter by
([ADR 2145](2145-the-timetable-is-filtered-by-the-host.md)). A class is in one stream and has any
number of labels. A class type may also be left off the public website, which hides its classes from
visitors and not from members ([ADR 2140](2140-what-the-public-reads-can-follow-a-setting.md)). That is
apart from "booked by staff only", which decision 4 and its amendment above still govern.
