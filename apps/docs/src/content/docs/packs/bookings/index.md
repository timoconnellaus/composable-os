---
title: "Bookings"
description: "A gym's or studio's timetable and the bookings members make on it, with places, waitlists, spending a membership's uses, attendance and drop-ins; and one-to-one appointments staff book."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

A gym's or studio's timetable and the bookings members make on it, with places, waitlists, spending a membership's uses, attendance and drop-ins; and one-to-one appointments staff book.


## What it is for

Bookings runs a gym's or studio's classes from the host. Staff set a weekly timetable once and the
host makes each week's classes from it, with their coach, room and places. Members see the
timetable on the business's site and in its app, book a class with their membership or pass,
cancel it, and join a waitlist when it is full. Parents book their children. A visitor pays for a
single class on the web. Coaches see the day's classes and tick who came. The business's rules
(how far ahead a class may be booked, when booking closes, when a cancel is late, which class
types only staff book) hold for everyone: members, staff, the assistant and any API call.

It also runs one-to-one sessions (appointments): the business's kinds of session (a 60-minute
personal training session), booked by staff for a client with one of its coaches, paid from a pass
that covers sessions or at the desk. A coach is never booked into a session over a class, a duty
or another session, and a private room is never taken twice.

It requires no other pack: its class types are its own. It spends the uses that
[Memberships](/packs/memberships/) holds, when that pack is installed. The Programs pack, a gym's
training, requires Bookings and assigns its class programs to Bookings' class types.

## Concepts

- **Class type** (`bookings.classtype`): a kind of class (Strength, Yoga, Kids), with its name,
  order and colour, and its own rules when they differ from the organisation's: how many days
  ahead it opens, when booking closes, when a cancel is late, when the waitlist stops, when the
  reminder goes, whether only staff book it, a drop-in price, and the set-up and pack-down
  minutes counted in its coach's pay.
- **Series** (`bookings.series`): a class type on chosen weekdays at a local time, with its coach,
  room and places. The host makes its classes ahead of time.
- **Class** (`bookings.class`): one dated class, made by a series or by hand. It has places, a
  coach and a room.
- **Booking** (`bookings.booking`): one Person's place in one class. Its state says where it is:
  booked, waiting, held while paying, cancelled, cancelled late, attended, no-show, moved and the
  rest.
- **Closure** (`bookings.closure`): dates on which a series makes no classes.
- **Room** and **coach** (`bookings.room`, `bookings.coach`): where a class is and who coaches it.
  A coach is a staff account with a coach profile.
- **The coach role** (`bookings.coach`): a staff role that sees the whole timetable and every
  class's list, books someone in (someone on file or a walk-in), finds anyone by name with what they
  hold and their bookings, and ticks names on today's classes only; no cancelling, moving or money.
  Programs and Rostering give parts of the same role (the same key, `coach`): with them installed,
  a coach also sees the clients they coach and their own shifts, and an admin gives one Coach.
- **Service** (`bookings.service`): a kind of one-to-one session: its length, a buffer before and
  after, the rooms it may use in order, the step its start times keep, and its own booking rules
  when they differ from the business's. Who gives it is a qualification (Rostering's), not a list
  on the service.
- **Appointment** (`bookings.appointment`): one booked session: a client, a coach, a service, a
  start and an end, and the room it takes. Its state is booked, cancelled, cancelled late, moved,
  attended, no-show, excused (a late cancel or no-show given back) or cancelled by the business.
  Staff book one from its list with "Book an appointment", which calls `bookAppointment`: the
  coach and room must be free, and it spends a session of what the client holds unless they paid
  at the desk.

## How the pieces fit

Every rule is the host's, declared on the pack's objects as behaviours; the pack's tools compose
the host's operations and add no rules of their own.

- A series declares [`recurring`](/reference/behaviours/#recurring): the host makes its classes in
  local time across clock changes, never on a closure's dates, and never over what staff changed
  by hand on one class.
- A class declares [`capacity`](/reference/behaviours/#capacity) and a booking declares
  [`claims`](/reference/behaviours/#claims): a booking holds a place by its state, and the
  database refuses a booking past the places, for every writer. A full class has a waitlist.
- A booking declares [`unique`](/reference/behaviours/#unique) (one live booking per Person per
  class) and [`allowance`](/reference/behaviours/#allowance): entering `booked` spends a use of the
  Person's membership or pass, and an in-time cancel gives it back.
- The booking windows and staff-only class types are time windows on the booking's
  [`states`](/reference/behaviours/#states), read from the class type or, when it is empty, the
  business's setting.
- A booking declares [`agreements`](/reference/behaviours/#agreements): when the business has
  attached a document (a waiver, a health form) to the booking point, nobody books without having
  agreed to it. See [Agreements](/capabilities/agreements/).
- A class declares [`staffed`](/reference/behaviours/#staffed) (its coach's shift, shared with
  [Rostering](/packs/rostering/)) and [`occupies`](/reference/behaviours/#occupies) (a room that
  takes one class at a time is never double booked).
- Drop-ins use [`sellable`](/reference/behaviours/#sellable): the booking is held while its order
  is unpaid and booked when the payment is verified.
- An appointment declares [`staffed`](/reference/behaviours/#staffed) too, with the service's
  buffer in its coach's time and a coach with a staff account required; the roster and the
  calendar feed show it as its service, never the client. It
  [`occupies`](/reference/behaviours/#occupies) its room (with the buffer), which the host chooses
  when staff name none: the first of the service's rooms free then. It spends a use of a pass or
  membership that pays for sessions and covers its service ([`allowance`](/reference/behaviours/#allowance)),
  unless booked paid at the desk. A cancel from "late from" (24 hours before unless the service
  says otherwise) is late and keeps the session, with no fee, as a no-show does; only a person
  excuses either, giving it back. 30 minutes after it ends the host marks one nobody marked as
  attended.
- Messages are automations that email members through the `email-send` gatekeeper on what the
  host did, as [routine mail](/packs/bookings/messages/) an admin can turn off. A member's reply
  goes to the reply address an admin sets on Settings → Your business → Routine email, if one is set.
- **Feedback after a class** is routine mail too (`feedback`, a follow-up a member can stop with
  one tap): a few hours after a member is ticked as come (`feedbackMinutes`, 3 hours by default),
  when a Forms form answered by personal link is chosen (`feedbackForm`, its address), the host
  emails a personal link to it, made for the booking's Person about that booking, good for a week. The host sends it at most
  once a month to a member, never to a child's own address (their parents or guardians get it),
  and never to someone who stopped follow-ups; the same link is the member's Needs your attention
  item, and the answer is tied to the booking. It needs the Forms pack, the business's site and
  Bookings' routine email turned on: an email with a personal link is never sent for approval.

**What a business's rules read** (stage 82, ADR 1020). Booking a class and attending one are
journey signals (`booked`, `attended`): the host keeps the last time each person had each, in the
write's batch. Attending is counted as well: each tick adds one to the person's visits for the
class's day (whenever the coach ticks it, or an import records it), and a tick taken back (or a class the gym cancels after it was ticked) takes one
off. From these the pack offers its measures: days since last visit (since they started, for
someone who never came), visits in the last days or weeks a rule says, their usual visits a week,
days since last booking, and whether they hold a place in a class in the next days.

**In the admin's menu** the pack names no section of its own (ADR 1000). Its lists (classes, series,
bookings, appointments) and its screens (Timetable, Today's classes, Book someone in) suggest the place `bookings`, and
its settings and set-up lists (class types, rooms, coaches, closures, services) are about the same
place. Where they sit is the client's preset's (the gym's Classes), each place a few tabs over the routes that exist; with no preset, the menu has one place per suggested key. Its settings and set-up lists are edited in Settings → Your business, under the same place.

**On a record page** the pack adds sections to tabs packs share (ADR 1000, U26): a person's
bookings and appointments are sections of their `bookings` tab (beside Ticketing's tickets), and a
class's roll leads that class's `bookings` tab, above its list of bookings. A series'
classes and a service's appointments are tabs of their own (`classes`, `appointments`).

## The staff screens

A class is a scheduled thing: it is drawn on a week calendar and opened to its roll.

- **Timetable** (`bookings/timetable`): the week of classes, opening on today. Each class is a
  block at its time with its coach, its room and how many are booked against its places
  ("12 / 16"), and "Full" with how many wait. On a phone it is a strip of the seven days and the
  chosen day's classes as rows. Pressing a class opens its roll beside the calendar.
- **The roll**: who is coming, each checked in with one tap and taken back with the same tap;
  "Everyone's here" checks the rest in after five seconds unless undone; once the class has
  started a name can be marked as not come. The waitlist follows, in the order people joined. A
  refusal (the roll is not open yet, another day's class) shows on the row it is about.
- **Today's classes** (`bookings/classList`): how many classes are on and how many are still to
  come, then the classes under Now, Next and Earlier. A row is two lines (the time and the
  class; who takes it and where) with how full it is, and opens the roll.
- **Book someone in** (`bookings/desk`): type a name and the people on file show with what they
  hold beside them ("2 of 2 left this week", "Unlimited", "Nothing to book with"). Choose one,
  then tap the class: they are booked at once, with Undo. "Paid at the desk" is on by itself when
  they hold nothing to book with. A full class offers the waitlist. "Someone new" opens the name
  fields only then, and says when someone of that name is already on file.
- **Up next** (`bookings/today`): the top of Today. A coach's own classes and other shifts, the
  one on now first; someone who coaches none sees the business's next classes.

What someone holds is the host's read of them (`person.basics`), so the screens work with or
without Memberships. The day view (`day`) says how many wait for each class, which classes are
the caller's own, and their other shifts on those days when a roster is installed.

## Main flows

1. **Set the timetable.** Staff make a series for each regular class; the host makes its classes
   ahead, at least as far as the longest booking window any class type sets.
2. **Book.** A member books from the timetable (`book`) within the class type's window. The host
   holds a place and spends a use; a member with nothing to spend is refused. Staff book a member
   or a walk-in (`bookFor`), optionally paid at the desk, which spends no use.
3. **Wait for a place.** In a full class, a member joins the waitlist, spending nothing. When a
   place is given back before the cut-off, the host moves the first waiter in and spends their use,
   or passes them over when nothing they hold can pay.
4. **Cancel.** A member's cancel (`cancel`) is resolved by the host's clock to cancelled (use given
   back) or cancelled late (use kept); the preview shows which before it is confirmed.
5. **Book for a child.** A parent with a family link books their child (`me.family`, `book`).
6. **Drop in.** A visitor, or a member with nothing to spend, pays for one class on the web
   (`buy`); a paid drop-in cancelled in time, or by the business, owes the money back, which a
   person approves.
7. **Take attendance.** From an hour before the class, a coach ticks who came (`day`, `roster`,
   `markAttended`, `markAll`). After the class, the host makes the bookings still booked no-shows,
   only when someone was ticked.
8. **Move or cancel.** Staff move a booking to another class (`move`) in one batch, or cancel a
   class (`cancelClass`, a person's act or a person's approval of an assistant's request), which
   cancels its bookings and gives their uses back.
9. **Book a session for a client.** Staff book an appointment (`bookAppointment`) with a coach,
   or with whichever qualified coach is free then; the host refuses a clash and says what it was
   made with (the coach away, not qualified, outside their open hours, the client busy). Staff
   move it (`moveAppointment`, the session moving with it), cancel it (`cancelAppointment`, in time
   or late by the clock), mark it attended or a no-show (`markAppointment`), excuse a late cancel
   or no-show (`excuseAppointment`, a person only), give it to another coach
   (`reassignAppointment`), or cancel it for the business (`cancelAppointmentByUs`, a person's
   act); the coaches' day (`coachDay`) lists each coach's classes, appointments and duties.
10. **Tell people.** The host emails confirmations, waitlist news, changes, cancellations, a
   reminder before the class with an add-to-calendar file, and drop-in refunds; staff are told of
   a class whose list was not taken.
11. **Ask for feedback.** Choose a Forms form in the settings; members ticked as come are asked
   by email (`feedbackAfterClass`) and in the app, and answer once by their personal link.

## What is built

Stage 31a's steps 3 to 9, as the code has them:

- the pack's objects, the timetable read and booking and cancelling within the windows;
- spending and giving back a membership's or pass's uses, and the waitlist with promotion;
- the family link (booking for a child);
- attendance, the coach role, no-shows, moving a booking and cancelling a class;
- drop-ins paid on the web, and their refunds through approval;
- the messages, the reminder with its calendar file, the dashboard, and the web and native
  blocks; the staff screens in the admin: the timetable by week, a class's roll, today's classes
  and booking someone in (stage 86 step 2);
- the class as its coach's shift (stage 45) and the room it occupies (stage 49);
- a section of the member's My account (stage 48): the timetable with their bookings and a linked
  child's, shown once they or the child have a booking, where a parent books and cancels for the
  child; the blocks read who they act for from the host's `me.family` (the `family` tool stays
  for the API);
- appointments booked by staff (stage 49's step 5): services, appointments and their states,
  paying from a pass or at the desk, late cancels and no-shows with no fee, excusing, moving,
  reassigning and the coaches' day, under `bookings:desk` or the grantable
  `bookings:appointments`;
- feedback after a class by a personal link to a Forms form (stage 29's step 5).

Not in the code: `cos bookings import` (31a's step 10), and members booking appointments
themselves, appointment emails, outside practitioners, paying per session and standing
appointments ([stage 49](/planned/)'s later steps).


## Reference

Generated from the code:

- [Data model](/packs/bookings/data-model/)
- [Operations and tools](/packs/bookings/tools/)
- [Permissions and roles](/packs/bookings/permissions/)
- [Screens](/packs/bookings/screens/)
- [Messages](/packs/bookings/messages/)
- [Settings](/packs/bookings/settings/)
- [Decisions](/packs/bookings/decisions/)

The specification is stage 31's, [31-bookings.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/31-bookings.md).

This page is [bookings/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/bookings/docs/overview.md), written by hand beside the code.
