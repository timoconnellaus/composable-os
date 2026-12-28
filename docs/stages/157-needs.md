# Stage 157: Needs

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Level, Skill, Needs, Ask
first), stages [144](144-ages.md), [147](147-levels-and-skills.md) and [169](169-getting-in.md), ADRs
[2041](../adr/2041-ages-checked-wherever-someone-books-or-buys.md) (the two moments a rule about a
person is asked), [2060](../adr/2060-one-place-that-says-whether-a-person-may-book.md) (the order of
refusals), [2070](../adr/2070-levels-and-skills-are-one-list.md) and
[1340](../adr/1340-rules-on-a-documents-content-and-refs-that-refuse-a-delete.md). New:
[2170](../adr/2170-a-thing-says-what-it-needs-and-a-pack-says-what-can-be-needed.md),
[2171](../adr/2171-needs-are-asked-where-ages-are.md),
[2172](../adr/2172-ask-first-is-a-request-staff-answer.md) and
[2173](../adr/2173-the-door-asks-for-the-same-needs.md).

Status: **spec agreed (owner, 2026-12-25)**. Progress is in the Status section.

## Goal

One setting, "Needs", on a class type, a one to one, a plan or a pass: a level or higher, or a skill.
People without it are told what they need and how to get it.

Piece 17 of the gym app plan. Numbers: ADRs 2170 to 2179, no migration. Drawings:
`.kim/mockups/gym/classes` (why someone can't book, the class page, the timetable's label, and "Who
can book" on a class type) and `.kim/mockups/gym/coaching` ("+ Needs" on a one to one).

## What it is

1. **Needs** is a list. Each is a level in a set (this or higher, or no higher than another: "White belt
   to Orange belt") or a skill. All of them, or any one.
2. **For** everyone, or people under an age: "Under 17 needs Induction".
3. **Asked wherever ages are**: a member's booking, staff's, an AI's, the next on a waitlist, a class
   booked every week, a plan starting and a pass bought or given. Staff see the reason in orange and
   may press "Book anyway".
4. **Who books it**, on a class type: members, staff only, or members once staff say yes ("Ask first").
   Ask first shows "Ask for a place", which puts the person on Today, and staff press Yes or No.
5. **Which plans cover a class** stays as it was. The refusal now names them, with a button to each:
   "Reformer is in Unlimited and the Reformer pack."
6. **How to get it**: a skill says where people get it, a class type or a one to one. The refusal has
   that button. With neither, they ask at the desk.
7. **The class page** shows "Needs Reformer Intro" before anyone presses Book, with a tick once they
   have it.
8. **A booking already made stays** when a skill runs out. Staff see "Reformer Intro missing" beside the
   name on the class's list.
9. **The door** (stage 169) has the same setting for each location. **Rooms** members book
   (stage 158) have it on their set-up screen, and say it on the room's page.

## Settings

| Setting | Where | Choices | Starts as |
| --- | --- | --- | --- |
| Needs | a class type, a one to one, a room, a plan, a pass type, Getting in | levels and skills, all or any | none |
| For | beside each Needs | everyone, or people under an age | everyone |
| How people get it | a skill, in Levels and skills | a class type, a one to one, ask at the desk | ask at the desk |
| Booked by | a class type | customers, staff only, customers once staff say yes | customers |

A gym that changes none of these works as it did. Without the Levels pack there is nothing to choose, so
"Needs" is not shown and nothing is asked.

## Not here

A course that must come first (piece 47); a doctor's letter (piece 37); certificates of national bodies;
opening and closing times for asking; an alert to staff's phones when someone asks.

## Done when

1. A Yellow belt can't book a Green belt class on any surface, and is told what is needed.
2. Marking the skill done lets them book straight away.
3. A White to Orange class refuses a Green belt politely.
4. A 16 year old needs the Induction and a 30 year old doesn't, for one class.
5. With the Levels pack left out, Bookings behaves as before.

`apps/runner/test/bookings-needs.test.ts` holds all five on the shipped packs.

## Changed from the plan

- **"Someone without it" on the class's list is for whoever may book people in**, because the host tells
  staff alone whether somebody has a level.
- **A plan's own page** shows what is needed in place of Join, and the app's plan list shows it in words.
- **Someone booked in is let in at the door** without what the door needs, or nobody could come to their
  own induction (ADR 2173).
- **Turning the Levels pack off opens nothing.** What needed a level still does, because its records are
  still there. Staff take the need off the class.
- **Only a member's own refusal names the plans.** Staff read why nothing pays: Bookings reads no plans or
  passes for staff.

## Status

- **All steps** — built — PR #1337 — Needs on class types, one to ones, rooms, plans, pass types and the door, Ask first, plans named in a refusal; ADRs 2170-2173, no migration

**2026-12-27, stage 175.** An event can need something too, and its ticket types ask for it (ADR 2350).
