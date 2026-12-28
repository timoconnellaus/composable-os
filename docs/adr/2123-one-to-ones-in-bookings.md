# ADR 2123: One to ones are Bookings' appointments, set up on one screen

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 152). Amends ADRs
[0764](0764-appointments-in-the-bookings-pack.md), [0590](0590-routine-mail.md),
[1000](1000-places-and-presets-how-a-business-sees-the-admin.md) and
[1080](1080-slices-object-roles-and-words-in-files.md).

## Context

Appointments, services, coaches' hours and their passes were already in Bookings. What was missing was
a way for a member to book, for a coach to see their day, and for a gym to set one up without opening
five lists.

## Decision

1. **No new pack and no second kind of appointment.** A one to one is a `bookings.service` booked as a
   `bookings.appointment`. Everything the desk has already booked stays as it is.
2. **A service opens to members only when a person turns it on** (`service.bookable`, "desk" until
   then). One made before this stage stays the desk's. The public and members read a service, its
   lengths and its extras only while it is open and offered.
3. **Set up on one screen.** One tool reads it and one saves it: name, lengths and prices, who gives
   it and what each costs on top, room, gap, windows, what pays, video. Only a person at the screen may
   save. While it is being saved a new one is closed, so nobody books half of it. Who gives it stays
   the host's qualification, not a list on the service.
4. **It says why nobody can book it.** Nobody picked, someone without a staff account, or someone with
   no hours set: each is a warning on the screen, before a member finds an empty page.
5. **A coach's screen lists only their own.** The tools take no coach. They read the signed-in
   account's profile, and another coach's booking is answered as not there. Staff with the wider
   permission use the desk's lists.
6. **A product's settings may hold a screen** (`menu.settings.<place>.screens`), beside packs' settings
   and lists. The gym files "One to ones" under Class settings and no longer lists services there: the
   service's own page, with its photo, is a link from the screen.
7. **A confirmation may name the time a member picked.** ADR 0590 lets routine mail go without
   approval only when its words come from staff or the host. A booking's end is its start and the
   service's length, and its start is one the host offered, so both count as the host's. A time the
   host did not work out does not.
8. **The video link is never emailed.** It is read in the app or on the website by the person booked.

## Consequences

- A business on another product finds the two screens in search until its product gives them a place.
- The desk's "Book an appointment" takes a length and what pays, and lists what is still to pay.
- Text for the three messages is the gym's to change, and none goes out until a person connects the
  gym's email to them, as with classes.

## Amended 2026-12-27: more tools (stage 174, [ADR 2344](2344-your-coach-and-asking-for-another.md))

The member's tools gain their weekly times and their coach; the coach's gain holding a time and reviews due;
the desk's gain stand-ins, coach asks and somebody's coach.
