# Stage 101: Programs for clients and online programs

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md),
[stage 100](100-class-program-builder.md), ADRs
[1280](../adr/1280-online-programs-and-membership-access.md),
[1290](../adr/1290-class-programs-follow-the-timetable.md),
[1300](../adr/1300-the-class-program-builder.md) and
[1350](../adr/1360-one-program-builder-clients-and-online-programs.md); the skill `product-gym`;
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
reviewed. The decisions are [ADR 1360](../adr/1360-one-program-builder-clients-and-online-programs.md).

- **Step 1** — built — commit c07799a3c — One builder for class, client and online programs; kilograms; a session named on its tab

- **Step 2** — built — commit 2d0fbf099 — A client's program: training days, a save that reaches their sessions, the next program

- **Step 3** — built — commit 2ef63d1dd — Clients, under Programs

- **Step 4** — built — commit 2ef63d1dd — What the client did, beside each exercise

- **Step 5** — built — commit 2ef63d1dd — A small group

- **Step 6** — built — commit 7867a3364 — Online, under Programs, and the start rules

- **Step 7** — built — commit a0228ee81 — The sales page

- **Step 8** — in progress — branch `timoconnellaus/programs-build` — The member's side: session names, and Training for a program done in order

- **Step 9** — built — commit c0021f397 — Reviews, and a person's own dates

- **Step 10** — in progress — branch `timoconnellaus/programs-build` — The journeys end to end, the docs pages and the pictures

### What the built steps leave out

- Step 1: the older sheet's Weeks view and "Fill later weeks" are not in the shared builder, and
  the agreed design has neither: "The whole program" (every week in one grid), "One session across
  the weeks" and a phase's repeating weeks do their jobs. The sheet's code is kept, on no route.
- Step 3: the coach role does not hold `programs:clients`, so the Clients screen is the owner's and
  staff's; a coach keeps their own clients' screen from stage 41.
- Step 4: a session keeps no length and no reason for a skip, so a done session reads "Done 14 Dec".
  A block added from the library reads "Library", and "Changed for Nina" once written over (a
  group's and a class's read "Changed"); Save to library does not yet show the library's sets
  beside the person's.
- Step 6: the memberships that give a program are not named or chosen on the Online panel (every
  membership that includes online programs gives each one, ADR 1280); the panel says so in one line.
- Step 7: the banner is chosen from the media library's pictures (no upload on the page itself);
  the coach is a name and a line, not picked from the team, and has no photo; the session to try is
  shown on the page as its exercises and sets, since a session has no video; the page in the app has
  no banner picture; "Member's phone" (the preview of the member's side from the panel) is not built.
- Step 8: a named session keeps "Session 3" under its name on the member's day (web and app). A
  member's list of what comes after the next session ("Next" where a date would be) is not built.
- Step 9: a review is its writer's record, which the public reads only as a person at the gym
  published it (ADR 0810), so a new review waits for "Show" on the Sales page; nobody is told a
  review is waiting, and a member is not asked for one. Reviews are in no menu: a course that is
  not a program's has no screen to show or hide its reviews on yet.
- Step 10: the journeys for a client's program and an online program's start are in
  `apps/app/e2e/client-programs.spec.ts` and `online-programs.spec.ts`; the sales page, a review and
  a member's own date are tested against the real host (`apps/runner/test/courses.test.ts`,
  `programs-online-start.test.ts`); the sales page has its journey, at desktop and phone width, in
  `online-sales-page.spec.ts`. A member writing a review and keeping their own date have no browser
  journey yet. The marketing site still says the online set-up screen is not built.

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
9. The next online program is chosen from a list; a person is given it the day they finish.
10. Adding a client makes the person and the client in one step (`person.createWith`); a group's
    second and later new people are made one by one after it.
11. A client keeps no coach of its own: who looks after them is the coach on their program.
12. A member's own date starts them a few seconds after they keep it (an automation), not in the
    same press.
13. A sales page's words are fields of the course that sells the program, changed from the program
    (the write-up's decision 19). Who it is for, by the end, the coach and whether reviews show
    change at once; the summary, the banner and what is inside change when the page is done.
14. The session to try before buying is one session, shown as its exercises and sets on the page.
15. A review is allowed once a third of the program is done, one a person, under their first name.
    It shows once someone at the gym presses Show, not at once: the host lets only a person publish
    what a customer wrote, as written (ADR 0810). The write-up recommended "shown at once".
16. "Sold on its own" off closes the course's sale (its "On sale until"); a membership that includes
    online programs still gives it. A program is offered once its sales page is made and the program
    is published.
17. A course's page and a program's page are one shared page (`ui-sale-page`); a course gained the
    same fields.
18. Preview and docs pictures show no reviews, so nothing made up is drawn anywhere.
19. The library mark is in all three builders: "Library", then "Changed" (a class, an online
    program, a group) or "Changed for Nina" (one client).
20. **The program a program goes on to is given free to whoever finishes,** even when a course
    also sells it (the review of 2026-12-22 asked). Programs cannot see what Courses sells. Say if
    a sold program should be skipped: that needs the sale to be something Programs can read.
