# Stage 190: Linked doors

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Visit, Linked door, Door
key, Door list), stages [169](169-getting-in.md), [157](157-needs.md), [158](158-rooms-members-book.md)
and [168](168-more-than-one-location.md), ADR
[2291](../adr/2291-may-they-come-in-now.md). New:
[2500](../adr/2500-doors-through-one-gatekeeper.md),
[2501](../adr/2501-a-doors-list-is-worked-out-ahead.md),
[2502](../adr/2502-cards-fobs-and-codes-of-ones-own.md),
[2503](../adr/2503-a-person-opens-a-door-never-an-ai.md) and
[2504](../adr/2504-what-a-door-says-happened.md).

## Status

**Spec agreed (owner, 2026-12-25).** Piece 50 of the gym app plan. Numbers: migrations 2700 to 2709,
ADRs 2500 to 2509.

- **All steps** — built — PR #1381 — Linked doors on a made-up lock company: the door's list (health holds, suspensions, pauses, an adult with a child and waivers that run out in it), cards, fobs and codes, "Open the door" in the app, Settings, Doors, and more than one person for one entry on Today; migration 2700, ADRs 2500-2504

## Goal

A door that opens by itself for the right people: by phone, card, fob or a code of their own. Who the
right people are is the answer "Getting in" already gives.

No real lock is connected, and no real door is turned on, by this stage. Which lock company comes first
is picked by what the first businesses have on the wall.

## What it is

1. **One interface to lock companies** (`gatekeeper-doors`): list the doors, give a person entry, take it
   away, open one, and what happened since. One company to a module, its key held by the business. A
   made-up company with a clock stands in for all of them.
2. **A list for each door**, kept by the host and sent ahead: who, when and with what. Something that
   changes the answer (a payment, a hold, a plan that ends, the hours, a document that runs out)
   changes the list within a minute.
3. **The door keeps the list,** so it works with no internet. One the host can't reach shows staff "Door
   not reached since 9:12 am", and goes on with what it knows, for two days at least.
4. **People can always get out.** That is the lock's own job. The set-up page says so, and a door is not
   turned on until someone has said they checked it. Nothing here can lock a door.
5. **Each door** is at a location, and may lead to a room. It opens for anyone who can come in, for some
   plans, for people booked in that room, or for people staff add.
6. **Ways:** "Open the door" in the app, only near it; a card or fob; a code of their own; their check-in
   code held up to the tablet.
7. **Cards and fobs** are given out on the person's page, the first and the next at a price each. A lost
   one is stopped at once.
8. **Visits:** a door opening is a visit. A refused try is kept with the reason, and their phone says why.
9. **More than one person for one entry** is on Today with the time, for a person to look at. Nobody is
   warned by it.
10. **Staff open a door from their phone,** and that is kept too.

## Settings

Settings, Getting in: "Linked doors" is a third way people get in. Settings, Getting in, Doors:

| Setting | Choices | Starts as |
| --- | --- | --- |
| Company | the one set up here | none |
| Each door | on or off, where, who opens it, a room, how near a phone must be, the tablet | off, everyone who can come in, 100 metres |
| Ways in | the app, a card or fob, a code of their own | the app |
| First card or fob, the next | amounts | free, $25 |
| Opens early for a booking | minutes, on Getting in | 15 |

## Left out, and why

- **A real lock company.** None is chosen. The interface has only been tried on the made-up one.
- **Weekly times** in what a door is sent: it is sent the exact times for the next three days instead
  (ADR 2501).
- **What one person may do at the door** (the drawing's screen 5): a hold can cover the door, a plan has
  its hours, and a door can be for people staff add.
- **Face scans, counting who is inside, turnstiles that sell tickets, and opening by an AI**, as the plan
  says.

## Changed from the plan

- A door's position is needed before the app can open it: with none, "Open the door" isn't offered.
  A phone can lie about where it is, so this keeps honest people from opening it by mistake; it is not
  what keeps others out.
- Only people with a card or code are worked out ahead. The app, the tablet and the desk ask as it happens.
- The ways in and the prices of cards are on Getting in, beside the choice of linked doors, not on Doors.
- The phone app asks where the phone is, so only an app whose `product.ts` says `mobile.app.doors` does it.
  No product here says so yet.
- The settings page for doors, the phone's buttons, the cards on a person's page, and the doors on Who's in now had no
  drawing. They are made from the parts of Getting in.

## Acceptance criteria

On the made-up door:

1. Every reason in "may they come in now" closes the door within a minute, and paying opens it again
   within a minute.
2. With the link down for an hour, people who could come in still can, and what happened arrives once
   afterwards, in order.
3. A 16 year old gets in at 10 am with someone on, and not at 10 pm.
4. Someone booked from 5:00 to 6:00 gets in from 4:45 and not at 6:01.
5. No extension, automation, assistant or AI can open a door, or learn a card's number or a code.
6. Untested: any real lock, and a real phone's position.
