# ADR 2473: A need can leave out people already known

Status: accepted, 2026-12-27 ([stage 187](../stages/187-free-class-and-first-weeks.md)). Builds on
[ADR 2170](2170-a-thing-says-what-it-needs-and-a-pack-says-what-can-be-needed.md).

## Context

A gym that starts asking for a starter course, or a first assessment, asks it of new people. The members it
already has would be turned away from the classes they come to every week.

## Decision

1. **A need may say since when** (`since`, a day). Somebody who had been here before that day doesn't need it.
   Having been here is a membership or a pass, as for "new people" (ADR 2300). The settings screen offers "new
   people, from today".
2. **A starter course is not a new thing.** It is a pass for so many sessions, a skill that is done by itself
   after so many classes, and classes that need the skill. The refusal already has the button to book it.
3. **An assessment is the same with a one to one.** A skill may be done by itself after the one to one that
   gives it (`autoOneToOne`), when it is marked as attended.
4. **Staff can mark the skill** for somebody who trained elsewhere, which opens the same classes at once.

## Consequences

- There is no course object, no second kind of booking and nothing new at the door.
- The day is kept with the need. Somebody new who joins later is asked, whatever else changes.
