# Stage 169: Getting in

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Visit, Door code, On
hold, Opening hours, Person's code), stages [51](51-kiosk-check-in.md), [145](145-opening-hours.md)
and [146](146-on-hold.md), ADRs [0783](../adr/0783-a-persons-code-the-rotating-app-code-cards-and-the-pin.md),
[2050](../adr/2050-opening-hours-and-special-days.md) and
[2060](../adr/2060-one-place-that-says-whether-a-person-may-book.md).

## Status

**Spec agreed (owner, 2026-12-25).** Piece 29 of the gym app plan. Numbers: migrations 2490 to 2499,
ADRs 2290 to 2299.

- **All steps** — built — PR #1330 — Getting in: visits, may they come in now, the door code, the Get in button, the check-in tablet, Settings and Who's in now; migration 2490, ADRs 2290-2293

## Goal

A member knows from their phone whether they can come in now, and if not, what to do. The business
knows who came. It works with the door the business has: staff, or a keypad with one code.

## What it is

1. **Visits:** one record of a person coming in: who, where, when, how, and the booking if there was
   one. One visit for one person in three hours. Everything that counts visits reads it.
2. **May they come in now:** the question of stage 146, with a place and a time. It looks at a hold,
   their plan or pass, the hours, whether anyone is on, their age, what they have signed and what
   they owe. The first thing that stops them is shown with the step that fixes it.
3. **When a plan gets in:** any time it is open, when someone is on, set hours with several
   stretches a day, or only for their bookings.
4. **When nobody is on:** by plan, from an age (18 to start), and only after an extra agreement if the
   business attaches one.
5. **Get in**, a button on every tab of the member's app. It shows the door code in big figures with
   "Don't pass it on", or their own code for the tablet, or "The door won't open yet" and why.
6. **One door code** staff change in Settings. The app shows the new one at once to people who may
   come in. Admins are reminded to change it. Each showing is recorded.
7. **For a booking,** the button is there from 15 minutes before it starts.
8. **When nobody is on,** the same screen has a call to emergency services, the after-hours number,
   and where the defibrillator and first aid kit are.
9. **The tablet and staff** check in anyone, with or without a booking. Staff see who came in the last
   three hours, and who couldn't get in. Members are not told how busy it is.

## Settings

Settings, Getting in: how people get in (staff let them in, to start); the code, and a reminder to
change it (8 weeks); money owed for more than 7 days; how long before a booking (15 minutes); the age
when nobody is on (18); the help lines; and when each plan gets in.

## Left out, and why

- **A photo of the member:** piece 10 was not on main. Its setting is not shown. The desk's list has no
  picture yet. (An induction as a reason was built in [stage 157](157-needs.md).)
- **A linked door** ("The door opens when you're near"): piece 50. The setting offers two ways in,
  not three.
- **What one person may do at the door** (the drawing's screen 5): a hold can cover the door (stage
  146), and a plan has its hours. One person's own hours at the door are not built.
- **More than one location:** settings, the button and Who's in now follow the location since stage
  168. A tablet still stands at the main one.
- **Sending a message** from "Message the {business}": the reason says so, with no button, until the app
  has messages.

## Changed from the plan

- A pass bought once starts at "only for their bookings", not "any time we're open" (ADR 2291).
- The code's screen is headed "Get in" with the place's name, not "Tonight's code", because it is
  shown at any hour.
- Who's in now has no drawing. It is made from the parts of the person's Getting in.

## Acceptance criteria

1. Each reason in 2 stops the code showing with its own sentence. The tablet shows only "Please see the
   desk".
2. A 16 year old sees the code at 10 am with someone on, and not at 10 pm.
3. Someone put on hold a minute ago can't keep reading the code on a screen already open.
4. The code is in no email, log, alert or AI's answer.
5. Checking in to a class and passing the tablet makes one visit.
