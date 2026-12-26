# ADR 2070: Levels and skills are one list, and a level is a record that is never rewritten

Status: accepted, 2026-12-25 (stage 147).

## Context

Belts, swim levels, "beginner to advanced", an induction and a licence are the same thing: an
ordered list with something to do before each step, or one thing on its own. Programs already has
progressions (ADR 1270), which are levels of one exercise chosen from the bank.

## Decision

1. **A new general pack, `levels`, that requires nothing.** Programs' progressions stay as they
   are: they say which exercise a person does today, and nothing here reads them.
2. **One set is one entry of the list.** `kind` is `levels` or `skill`. A lone skill is a set
   holding one skill and no level, so one list, one page and one "Parents see it" serve both.
3. **Reaching a level is a record** (`levels.standing`), as is having a skill (`levels.done`). A
   move up is one create. The level a person is at is the highest-ordered level they have a live
   record for, so there is no second place that says it. `unique` over the live state refuses a
   second record when two coaches press at once. Moving down marks the higher ones undone.
4. **What is left is worked out when it is read.** Classes are counted from Bookings' attended
   marks, time from the day the level was reached, and a skill against the day it runs out. No
   count is kept, so there is nothing to correct when a mark is taken back.
5. **Bookings is a declared part** (`needs: ["bookings"]`, ADR 1130): class types, the classes to
   attend, skills done after a number of classes, and the class's Levels screen exist only beside
   it. Without Bookings the pack has levels, skills and time.
6. **Other packs ask `x.levels.holds`** (the stage spec, "The question other packs ask").

## Consequences

- A business that changes the order of its levels changes where people are, because the highest
  one they hold wins.
- Working it out on each read costs a handful of reads for a class. A whole set's list reads every
  mark since each person reached their level, however many there are, asking for 100 people at a
  time: a count cut short would be wrong with nothing said.
- A level somebody is at cannot be removed until they are moved.

## Amended 2026-12-25 (stage 157, ADR 2170)

`levels.level` and `levels.skill` declare `needed`, so a class type, a one to one, a plan, a pass or a door
can need one first, and the host answers whether a person has it. A skill says where people get it
(`fromClass`, `fromOneToOne`; neither: they ask). A level, a skill or a set that something needs can't be
removed until that is changed. `x.levels.holds` stays for staff, automations and other packs.
