# Stage 168: More than one location

Read first: [`AGENTS.md`](../../AGENTS.md); stage [64](64-multi-location.md) (this is its steps 3, 4 and
most of 7, with one of its rules changed), [ADR 0910](../adr/0910-locations-a-base-record-inside-the-one-organisation.md)
and [ADR 0911](../adr/0911-located-and-agree-and-the-located-zone-default.md) (locations, `located`), stage
[145](145-opening-hours-and-special-days.md) (opening hours), stage [151](151-plan-prices.md) (plan prices),
[ADR 0493](../adr/0493-the-allowance-behaviour.md) (what a plan or pass is spent on); code:
`packages/core/src/locations/`, `packages/sdk/src/by-location.ts`, `packs/bookings/`,
`packs/memberships/`.

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A gym opens a second location as a copy of the first and changes only what is different there. A
plan says where it works. A member picks their location once, and can look at another.

A business with one location sees no new word anywhere: no picker, no filter, no name of the place.

## What a business can do

1. **Add a location like another one.** "+ Location" copies the rooms, the week's opening hours and
   whatever already differs at the one it is copied from. It never copies people, bookings,
   payments or classes. Then the name, the address, the phone, the time zone and the rest are its
   own.
2. **Say what is different at a location, where the setting is.** Every setting that may differ has
   one line under it: "Same at every location", then "+ Different at a location". There is no second
   settings page for each location. It holds for when booking opens and closes, the late cancel
   time, when a waiting list stops, the reminder, who a class or a plan is for (ages), the drop-in,
   plan, pass and one to one prices, whether only staff book a class, and which one to ones are
   offered.
3. **Say where a plan or a pass works**: every location, the member's home location, or the ones
   chosen. A class somewhere else reads "Not in your plan", with the plan that has it.
4. **Give one plan its own price at a location.** A member pays the price of their home location.
5. **Decide what members do with their home location**: whether they move it themselves, how soon
   after joining, how long between moves, and which payment the new price starts with.
6. **Look at one location, or all of them**, in the reports, the orders and today's classes.
7. **Close one location for a day** and leave the others open.
8. **Give each location a page**: its hours, a map link, how to get there, step-free access, a
   lift, an accessible toilet, a hearing loop, showers, lockers and a photo.

## What a member sees

With more than one location, the Book tab names the one they are looking at and lets them pick
another. The phone remembers it. Their home location is in Account, where they can move it if the
business lets them; it says what they will pay and from when before they agree. Each location has
its page in the app and on the website.

Times are in the class's own zone. When that is not the phone's, the time says which zone it is in.

## Rules

- **The host decides, not the screen.** Whether a plan works at a class's location is asked in the
  same place for a member's booking, the front desk, an AI client, the waiting list and a standing
  booking.
- **The usual value stays where it was.** What differs is kept apart, so a location with nothing of
  its own follows a change to the usual one.
- **Opening a location never decides what a plan covers by itself.** Each plan and pass that works
  everywhere, or at chosen locations, is answered yes or no, and the answer holds for the people
  who have it already.
- **Moving home never changes a payment already taken**, and never happens by itself.
- **A room's location is the class's.** A class cannot be in a room at another location.

## Settings

| Setting | Choices | Starts as |
| --- | --- | --- |
| Where it works | Every location, their home location, chosen ones | Every location |
| Members can change it themselves | On, off | On |
| The first change | From joining, or some days after | From joining |
| Between changes | None, or some weeks | None |
| The new price starts | The next payment, the one after it, or they keep the price they have | The next payment |

## Not here

Limits or extra fees at other locations. Moving someone's home by itself. Franchises with several
owners. More than one brand. Closing a location for good (it can be closed since stage 64, and its
members are not moved).

## Acceptance criteria

- A gym with one location sees no new word anywhere.
- Moving the cancel rule to 12 hours at one location changes only it.
- A home-only member is refused elsewhere by every route, and shown the plan that covers it.
- A class in another time zone is booked and reminded at the right moment.
- Copying a location copies no people, bookings or payments.
- Three locations share one pass while a fourth stays out of it.
- A member moves their own home after the first 30 days, then not again for 8 weeks.
- A new location is refused until every plan that needs an answer has one.
- Closing one location for a day cancels its classes and nothing at the others.
- A report for one location counts a class where it was held and a member at their home.

## Suggested build order

1. The host: values by location, where a plan works, home locations, opening a location.
2. Bookings and Memberships use them.
3. Settings: Locations, "Different at a location", the plan editor.
4. The member app and the website.
5. Reports, orders and today's classes by location.

## Status

- **Step 1** — built — PR #1333 — The host

  Migration 2480 only adds. ADRs 2280 to 2286.

- **Step 2** — built — PR #1333 — Bookings and Memberships

- **Step 3** — built — PR #1333 — Settings and the plan editor

- **Step 4** — built — PR #1333 — The member app and the website

- **Step 5** — built — PR #1333 — Reports, orders and today's classes

  What differs from the plan. Staff are not limited to their own locations: that is stage 64 step
  5, which changes who may read what and is a step of its own, so every member of the staff still
  sees every location. A limit on where somebody works (ADR 2461) holds for what they change.
  "Different at a location" is under joining fees; it is not under notice, which is not built yet,
  nor under an offer, which comes off each location's own price, nor under the wording, nor under
  the limits on how much one person books, which count their classes at every location. Who
  looks after what is not built. Emails do not name the location. The mock-up's "opens on" date and
  telling members about a new location are not built. The books and bookkeeping periods stay the
  whole business's.
