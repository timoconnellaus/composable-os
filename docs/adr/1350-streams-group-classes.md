# ADR 1350: Streams group classes

Status: accepted for the build branch, 2026-12-22. The owner decided streams in the class set-up
click-throughs (2026-12-17 and 18, `.kim/plans/2026-12-16-designing-from-the-users-objects-the-rules-and-a-review-of-t.md`,
"streams, a plan view and a calendar view" and "A class is added inside its stream") and asked for
them to be built on a branch on 2026-12-22. Decisions 4 and 6 open a field to the public and are
his to confirm before this merges ([ADR 0402](0402-staff-and-customers.md)). Built in
[stage 102](../stages/102-classes-set-up-in-streams.md).

## Context

The owner's gym runs many classes that belong together: "Squat and hinge" is Strength, "Hips and
Hammies" and "Shoulders and spine" are Mobility. Staff want to set up and read classes in those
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
- Streams are not on the Programs plan (`programs-builder/class-plan.tsx`): grouping its rows by
  stream is a read of `x.bookings.streams` and is left for the build that owns that screen.
- Changing a class's times from its stream (this date or every week, ADR 1330's operations) is
  still stage 99's.
