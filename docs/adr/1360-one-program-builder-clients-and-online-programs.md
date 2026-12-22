# ADR 1360: One program builder; a coach's clients; when an online program starts

Status: accepted, 2026-12-22 (the owner agreed every screen of the mock-ups and said "Yes, build
both"; where the write-up listed a choice he had not answered, its recommendation is what was
built, listed in [stage 101](../stages/101-programs-for-clients-and-online.md) under "Choices left
for the owner"). Extends [ADR 1280](1280-online-programs-and-membership-access.md) (online
programs), [ADR 1290](1290-class-programs-follow-the-timetable.md) and
[ADR 1300](1300-the-class-program-builder.md) (the class program builder).

## Context

Stage 100 built a full-screen builder for a class's program. A program for one person and an
online program still opened the older sheet, with other controls and other words. A coach who
trains people one to one had no list of them: a program was given to a person from a dialog and
then found under "Who has what". An online program always started on a person's first day.

## Decision

1. **One builder.** A class's, a client's and an online program open the same builder
   (`program-page.tsx`). What differs is passed in as its edge: where Back goes, the tabs' words,
   whether there is a Publish, whether a set carries kilograms, what is shown beside an exercise.
   Nothing in the builder asks what kind of program it holds. The older sheet is no longer on any
   route.
2. **Kilograms belong to a person's program.** A class's program still carries no load (ADR 1290,
   and the host rule of ADR 1340). A client's and an online program's sets can.
3. **A session can have a name.** It is optional; without one the tab reads Session 1. It is
   written on the tab itself (double-click, F2, or Rename in the tab's menu), in all three, and it
   is what a member reads on their phone.
4. **A client is a record** (`programs.client`): one person or a small group, the days they train
   and their coach. A program made for a client names them (`program.client`). Their sessions fall
   on their training days; with no days they are numbered.
5. **A client's own program has no Publish.** Saving it changes their sessions that are not yet
   done (`x.programs.clientRefresh`); what is done or skipped is never touched. A program kept as a
   template still publishes and is given to a person as before.
6. **The next program is lined up, not started.** `x.programs.clientProgram` with `next` starts it
   the day after the current one ends; `x.programs.clientUndo` takes that back.
7. **What the client did is read beside the plan** (`x.programs.clientDid`): the last logged sets
   for each exercise, in the builder. In a small group the coach picks whose.
8. **When an online program starts is a setting of the program** (`starts`, `startsOn`,
   `startRule`): each person's first day; one date for everyone; or a number of days or weeks
   before or after a date of theirs (when they joined, when they got the program, when they
   finished another program, a date of their own such as a competition). The rule is applied in
   `x.programs.assign`, in the host. A person whose date is not known yet waits (assignment state
   `waiting`) and starts once it is. A person given a one-date program after it began joins the
   week everyone is on; after it has ended they start at week 1.
9. **A person's own dates** are records (`programs.keydate`: person, name, date), set by staff.
10. **Two permissions,** `programs:clients` and `programs:online`, for the two screens and their
    tools. The coach role does not hold them yet: a coach keeps their own clients' screen from
    stage 41.

## Consequences

- Programs has two more screens under its place, Clients and Online. Clients replaces "Who has
  what" in the gym's menu.
- Tools never delete (as before): a tool names the sessions a save leaves behind and the screen's
  hook deletes them.
- A pack's tool cannot call its own pack's tools through `ctx.ops`; `onlineStartWaiting` calls the
  `assign` handler as code.
- Not decided here, and not built: the sales page of an online program, reviews, a member setting
  their own date, and moving a person on to the next online program without staff. Stage 101's
  Status says which steps these are.
