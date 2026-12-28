# ADR 2334: Who is here, and who has stopped coming

Status: accepted, 2026-12-27 (the owner, for all pieces of the gym app plan; stage 173). Builds on [ADR 2290](2290-a-visit-is-one-record.md) (a visit is one record) and
[ADR 0626](0626-the-rostering-pack-and-bookings-additions.md) (what a coach reaches).

## Context

A coach greets people better who knows it is their first class, or their birthday. The desk wants to
know who owes money. A gym wants to know when somebody with a plan has stopped coming, while a call
can still help. All of these are facts about a person that a coach's account does not hold.

## Decision

1. **`person.listMarks` answers yes or no** for the people on one class's list: here for the first
   time, birthday today, owes money. Never a date, an age or an amount.
2. **A child's birthday is never said.** Their date of birth is for a parent and the staff who need
   it.
3. **A coach reads marks for today's classes**, the ones whose list they may open. Pack code only:
   no assistant can ask it.
4. **`visit.stopped` lists people with a running plan and no visit in so many days**, longest away
   first. Left out: somebody on hold, suspended, paused, already leaving, or whose plan has not started.
   After a pause or a suspension the days are counted from its end. It answers nothing until the
   business has kept visits for that many days, or a gym would be told on its first day that
   everybody has gone.
5. **It is on Today once for each time they stop.** Staff press "Done" and it goes. If the person
   comes in and stops again, it comes back. `bookings.stopped` remembers who was looked at.
6. **A group is a word on the booking**, for that class only. Nobody outside staff reads it.
7. **A coach is shown the faces on today's classes, and nobody else's.** `photo.profile.get` and
   `photo.serve` are open to a pack role that reads people's basics and is held to today on a list
   of people (a class's bookings). `mayOpen` answers only for somebody on a class that starts today
   or is running now, in a state the list shows (`healthNotes.states`: booked, ticked, missed or given
   away, and not cancelled or only waiting), and asks again each time the picture is sent. A child's photo is held the
   same way. On another day's list the coach sees initials. A coach still can't open a private file
   this way or take a picture down.

## Considered

- **A follow-up task.** Follow-ups are one person's list. This is anybody's at the desk, and it goes
  by itself when the person comes in.
