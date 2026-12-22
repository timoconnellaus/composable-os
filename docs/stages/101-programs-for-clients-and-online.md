# Stage 101: Programs for clients and online programs

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md),
[stage 100](100-class-program-builder.md), ADRs
[1280](../adr/1280-online-programs-and-membership-access.md),
[1290](../adr/1290-class-programs-follow-the-timetable.md),
[1300](../adr/1300-the-class-program-builder.md) and
[1350](../adr/1350-one-program-builder-clients-and-online-programs.md); the skill `product-gym`;
code: `packs/programs`, `packs/courses`, `products/gym/product.ts`. The agreed pictures are the
mock-ups in `.kim/mockups/gym/client-programs/` and `.kim/mockups/gym/online-programs/`; the
write-up with the owner's decisions is
`.kim/plans/2026-12-21-programs-for-clients-and-online.md`.

Status: **built from the approved mock-ups on the owner's instruction of 2026-12-22 ("Yes, build
both"); awaits his review.** No spec was agreed before the build, as for stage 100: this file was
written with the build and records what was built and what it decided on its own.

## Goal

A coach writes a client's program, and an online program, in the builder a class's program is
written in. Around it, a client has their training days, their program and the next one, and what
they did beside what was planned; an online program has how it is offered, when each person
starts, who is on it, what follows it, and a page that sells it.

## Decided by the owner

- One builder for classes, personal training and online programs. Only what surrounds it differs.
- A session can have a name ("Chest and shoulders"). It is optional: without one it stays
  Session 1. The name is written on the session's tab by a double-click, with Rename in the tab's
  menu; no separate field. The same in the class builder. Members see the name on their phones.
- An online program starts the day each person gets it, on one date for everyone, or a number of
  days or weeks before or after a date: when they joined the gym, when they got the program, when
  they finished another program, or a date of their own such as a competition.
- An online program has a sales page with a banner picture, made on the "Sales page" screen.
- Buying is on the web only. The member app shows the same page with no price and no Buy.
- Wherever a person is added: First name (required) and Last name (optional). Every form says
  which fields are required and which are optional, in grey words after the label.
- Pictures and reviews in the mock-ups are sample data. No review is ever made up.
- Where the write-up lists a choice he has not answered, its recommendation is built and listed
  under "Choices left for the owner".

## Suggested build order

1. One builder: a client's and an online program open the builder a class's does; the class's own
   things move to its edge. Kilograms in a person's program. A session named on its tab
   (double-click, F2, Rename), in all three.
2. A client's program: their training days, sessions on those days or numbered, a save that
   reaches the sessions not yet done, and the next program.
3. Clients, under Programs: the list and a client's panel.
4. What the client did, beside each exercise in the builder.
5. A small group: one program, each person's log beside it.
6. Online, under Programs: the list and a program's panel (offered, starts, people, next program),
   with the start rules in the host.
7. The sales page: its fields, the Sales page screen, the page on the gym's website and in the
   member app.
8. The member's side: a session's name and number, and Training for a program done in order.
9. Reviews, and a person's own dates (a competition).
10. The journeys end to end, the docs pages and the pictures.

## Acceptance criteria

- A client's program and an online program open in the same full-screen builder as a class's, with
  the Add box, Undo on the row, Save to library and the week strip.
- A set in a client's program can carry kilograms; a class's still cannot.
- Double-clicking a session's tab writes its name on it; Enter keeps it, Escape leaves it, and an
  empty name gives the number back. Rename in the tab's menu does the same.
- A client with training days has sessions on those days; one with none has them numbered.
- Changing a client's program changes their sessions that are not yet done, with no Publish.
- The Clients screen lists the coach's clients with days, program and next session.
- The Online screen lists online programs with when they start, how they are offered and people.
- No screen shows a review nobody wrote.

## Status

Built on the owner's instruction of 2026-12-22, on branch `timoconnellaus/programs-build`; not
reviewed. The decisions are [ADR 1350](../adr/1350-one-program-builder-clients-and-online-programs.md).

- **Step 1** — built — commit c07799a3c — One builder for class, client and online programs; kilograms; a session named on its tab

- **Step 2** — built — commit 2d0fbf099 — A client's program: training days, a save that reaches their sessions, the next program

- **Step 3** — built — commit 2ef63d1dd — Clients, under Programs

- **Step 4** — built — commit 2ef63d1dd — What the client did, beside each exercise

- **Step 5** — built — commit 2ef63d1dd — A small group

- **Step 6** — built — commit 7867a3364 — Online, under Programs, and the start rules

- **Step 7** — not built — needs: step 6 — The sales page

- **Step 8** — not built — needs: step 1 — The member's side: session names, and Training for a program done in order

- **Step 9** — not built — needs: step 7 — Reviews, and a person's own dates

- **Step 10** — in progress — branch `timoconnellaus/programs-build` — The journeys end to end, the docs pages and the pictures

### What the built steps leave out

- Step 1: the older sheet's Weeks view and "Fill later weeks" are not in the shared builder. The
  sheet's code is kept, on no route.
- Step 3: the coach role does not hold `programs:clients`, so the Clients screen is the owner's and
  staff's; a coach keeps their own clients' screen from stage 41.
- Step 4: a session keeps no length and no reason for a skip, so a done session reads "Done 14 Dec".
  A block changed for one client carries no "Changed for" mark against the library.
- Step 6: Offered is read from the course that sells the program and is not changed here: no price,
  no memberships line and no "Sold on its own" switch. The next program is recorded; nothing moves a
  person on to it. A person waiting for another program to be finished starts when staff open
  Online. Staff set a person's own date; a member cannot.
- Step 8: a session's name already shows on a member's screens; the "Session 3" line under it and
  the Training screen for a program done in order are not built.
- Step 10: the journeys for a client's program and an online program's start are in
  `apps/app/e2e/client-programs.spec.ts` and `online-programs.spec.ts`; the marketing site still
  says the set-up screens for an online program are not built.

### Choices left for the owner

Each is built as the write-up recommended, or as said here where it gave none.

1. Clients replaces "Who has what" in the gym's Programs menu.
2. A client's own program has no Publish: a save reaches the sessions not yet done.
3. A program kept as a template still has Publish and "Give to a person".
4. The weight column reads "Weight (kg)".
5. "When they joined the gym" is the day the person was put on file.
6. A person given a one-date program late joins the week everyone is on; after its last week they
   start at week 1.
7. When a counted start leaves too few weeks, the program is fitted to the weeks there are.
8. The Clients and Online screens have their own permissions, held by the owner and staff, not by
   the coach role.
9. The next online program is chosen from a list, and nobody is moved on to it yet.
