# The program builder for clients and for online programs: mock-ups

**Status: mock-ups only, 21 Dec 2026. Nothing here is built; no product code, operation or pack
changed. For the owner's review.**

22 Dec: a session can be named, in both click-throughs (the owner's question on "Build an online
program": "Can sessions be named? E.g. chest and shoulders"). All six loops were recorded again
under the same names. Later the same day, from his answers: the name is written on the session's
tab (double-click), and an online program can start so long before or after a date of each
person's.

The class program builder (stage 100) drawn in two more places, so the builder is the same in all
three and only its edge differs.

## Where things are

| | Click-through | Recorded loops |
| --- | --- | --- |
| Personal training | `.kim/mockups/gym/client-programs/program-a-client.html` | `.kim/recordings/gym/client-programs/program-a-client/`: "Program a client", "Change a library block for one client", "Next program for a client with no set days" |
| Online | `.kim/mockups/gym/online-programs/build-an-online-program.html` | `.kim/recordings/gym/online-programs/build-an-online-program/`: "Build an online program", "Offer it and set when people start", "On a member's phone", "Buy an online program", "Make the sales page" |

Both work at 1280 and at 390. The videos are not in git (as for the class ones): `kim record
<mockup>` makes them again, and `kim library` was not run tonight.

Source: `apps/screens/waiting/walks/program/` (`client-main.tsx`, `clients.tsx`, `people.ts`;
`online-main.tsx`, `online-programs.tsx`, `online.ts`, `member-phone.tsx`, `sales-page.tsx`,
`sales-editor.tsx`, `covers.tsx`; `shell.tsx`). Both pages
use the class click-through's own `builder.tsx`, `palette.tsx`, `palette-box.tsx`,
`program-palette.tsx` and `pieces.tsx`. Built with `node design/tools/walk.mjs <out.html> --page
program/client-main.tsx` (or `online-main.tsx`). Checked by
`node apps/screens/scripts/check-client-and-online-programs.mjs`.

## What is the same in all three

- The full-screen builder: weeks along the top, the sessions, blocks with a place to add before,
  between and after.
- The Add box (Cmd K): library blocks and sessions, exercises, and this program's other sessions
  first. Enter adds, Shift Enter adds another, Undo on the row.
- Save to library on a block or a session, with "Use that one", "Update it" and "Save as new".
- Next program, from the same search box.
- A session's name (22 Dec). Double-click a session's tab and write the name on it: the words are
  selected, Enter or a press elsewhere keeps it, Escape leaves it as it was, and nothing written
  goes back to "Session 1". F2 on the tab does the same, and so does Rename in the menu beside the
  tabs (for a phone, where there is no double-click). The tab is no narrower while it is written
  on. The name is the open session's in every week of the program. The number or day stays with
  it: the tab reads "1 Chest and shoulders", and the line over the blocks, the Add box and the
  client's list read "Session 1 · Chest and shoulders". A session saved to the library is offered
  its own name. Names come with a program that a next one is started from. At most 40 characters;
  a long one is cut short on its tab, and the tabs scroll sideways on a phone.

## What differs, at the edge

**A client (one person or a small group)**

- Opened from Clients (Programs), a list of the coach's people with their days, program and next
  session. A client's panel has their training days, the program they are on, the next one, and
  their sessions as planned, done or skipped.
- Sessions are on the client's own days (Monday, Thursday). With no days set they are numbered and
  done in order (Session 1, 2, 3), and the list says "Next" where a date would be.
- Beside each exercise: what the client did. "Did 5, 5, 5, 4 @ 67.5 kg" for a session that is
  done (bold when it is not what was planned), "Last time …" for one still to come. The session's
  line says "Done 14 Dec, 44 min" or "Skipped 17 Dec, sore wrist".
- A block added from the library is marked "Library". Once it is written over it reads "Changed for
  Nina", and Save to library shows the library's sets beside hers before anything is kept.
- Kilograms are written in the program, and left out of what goes to the library.
- A small group has one program. A switch in the builder picks whose log is beside the plan.
- Next program is on the client's panel, starting the Monday after this one ends.

**An online program**

- Opened from Online (Programs), a list with when each starts, how it is offered and how many
  people are on it.
- Sessions are numbered, and can be named. Nobody's log is beside the plan.
- Offered: included with the memberships that include online programs (read from Member settings),
  and sold on its own for a price, or not.
- Starts, one of three (22 Dec). "The day they get it" (it was "Each person's first day"; the
  day they start, buy or are given it, which is what the code does today). "One date for
  everyone". "Before or after a date": a number of days or weeks, before or after one of four
  dates: they join the gym, they get this program, they finish another program, or a date of their
  own that the gym keeps for them (Competition, Holiday). It is set as the sentence it reads as,
  "Starts 2 weeks after they join the gym", and the Starts column and the member's phone say the
  same ("starts 8 weeks before your holiday"). "Before" is offered only for a date of their own,
  the one date here that can still be ahead. Before a date, one more choice: "With fewer than 8
  weeks to go", start at the week that ends on time, or at week 1.
- People: with the day they get it, how many are in each week; with one date, how many have
  joined; with a date counted from, how many have started, start later, and have no such date.
- Next program follows when each person finishes.
- "Member's phone" and "Member's view" show the member's side, and "Sales page" the coach's
  side of it: see "The online program's page" below. A named session goes by its name there, with
  "Session 1" first in the line under it, since they are done in order.

## What the real builder must change for PT and online

Read from `packs/programs` on this branch. The parts stage 100 says assume no class do hold up:
`palette-box.tsx`, `add-palette.tsx` (it is given only a program id), `save-to-library.tsx`,
`session-reads.tsx`, `client/library.ts`, `library.ts`. The rest:

1. There are two builders. Only a class program opens the new one
   (`program-editor.tsx:312`, `kind === "class"` → `ClassBuilder`). A client's and an online
   program still open the older sheet (`BuilderView`, `builder-parts.tsx`). Stage 100 lists "one
   builder for class and client programs" as out of scope. This is the main piece of work.
2. The class's edge is inside the builder's page. `class-builder.tsx` (1,800 lines) is one
   component holding the week strip, the session pills, undo and the Add box together with the
   class's own things: the class type and months under the title (`useClassTypes`,
   `useProgramAssignments`), Publish and versions, "Same session every day". It has to be split
   into a program page that is told who the program is for, and an edge for each of the three.
3. No kilograms anywhere in it. Adding strips them (`insertBlocks(…, true)` and
   `replaceBlocks(…, true)` at `class-builder.tsx:420` and `:1458`), the set table offers no load
   column (`class-session.tsx:1670`, `columnsToOffer` gives % of best, RPE and tempo only), and
   `classProblems` refuses a load. A client's program needs the column and needs kilograms kept on
   add. The library screen's own editor uses the same class session, so it has none either.
4. Nowhere to show what the person did. The class card has no place for it. The older sheet
   shows where a person stands on an exercise (`x.programs.standing`: best, one-rep max) but not
   the sets they logged in that session last week. Needs a read by assignment, week and session,
   and a column on the card; for a small group, one per person.
5. Whose the days are. A class's sessions are numbered (ADR 1290). A client program can still
   date a session with `day` written on the session in the layout (`layout.ts:509`), so today the
   days belong to the program. In the mock-up they belong to the client, and none means "in
   order". `assign` would take the client's days, or number a person's sessions as it already does
   for online (`numbered`, `tools.ts:466`), and the session pills would be named by day.
6. Next program is for a class type only. `classNext`, `classQueue`, `classUnqueue`,
   `classRefresh`, `next-program-palette.tsx` and `class-plan.tsx` are all keyed by `classTypeId`,
   and the palette lists only class programs (`next-program-palette.tsx:93`). A person has no
   queue: `assign` makes their dated sessions at once and refuses a program that is not published.
7. A change does not reach a client's coming sessions. `assign` says: "Editing the program
   later changes none of them; publish a new version and assign again." A class has
   `classRefresh` after Publish; a person's assignment has no equal. A coach changing Thursday's
   session for one client expects Thursday to change.
8. The Add box would flood. `libraryFind` lists the sessions written in every other program of
   the same kind (up to 200 programs), and says whose only for a class (`about` is the class
   type's name). With a program per client that is hundreds of rows with no person's name. It also
   means a client's program cannot take a class's session, and the other way round.
9. The library is the gym's, one of each name. Saving from a client's program raises two
   things the class did not: what happens to the client's kilograms, and whether any coach may
   "Update it" from one client's program.
10. No small group. `assign` takes one person; ADR 1280 says a program is given to several
    people one at a time and "nothing is grouped". One program with three people's logs beside it
    needs a group, or a program that knows the people it was assigned to together.
11. Levels. A class card shows every level of a progression. A person's should show the level
    they are on (`levels`, `levelSet` exist), and an online one how many people are at each
    (`levelCounts`). Not drawn tonight.
12. Online set-up has no place in the new builder. `sessionsPerWeek`, `where` and
    `startLevel` are plain controls in the older sheet (`program-editor.tsx:1320`).
13. How it is offered is another pack's. An online program is sold as a course (ADR 1280):
    the price is Courses', and "included" is the Memberships plan's "Includes online courses",
    which gives every online program at once. The Online panel in the mock-up reads both. Programs
    cannot hold a price.
14. One date for everyone does not exist. An online program is assigned when a person first
    opens it. A start date needs to be held on the program (or its course), with everyone assigned
    from it, and a rule for someone who joins late.
15. Nothing follows an online program. "Next program, when each person finishes" needs a link
    from one program to the next and something that assigns it on the last session.
16. The member's Training screen assumes dates. `training-view.tsx` is generated with fixed
    groups "Also today" and "This week". A numbered program wants "Next" and what comes after it.
    The page before starting (Start, Buy, Join) is Courses' today.
17. Words. Some of `gym.programs.*` name a class ("No class has this program yet").
18. The mock-ups are not the real cards. They are built from the click-through's builder, the
    one the class design was approved in, not from `class-session.tsx`. The real card is richer
    (the set table, kinds of block, the warm-up, phases, one undo for the page). The pictures show
    the edges; they do not prove the real card at these edges.
19. Session names (22 Dec). The data has it: a session's `name` in the layout. Three things
    set or show it today, and they do not agree.
    - The class builder already names a session on its pill, number kept, written to every week
      (`class-builder.tsx:1100`, `renameSession`; "Rename" in the pill's menu). A client's and an
      online program do not open that builder (item 1), so they get this only when they do.
    - A client's and an online program can set it today in the older sheet: the session's title
      is an edit-in-place field (`builder-parts.tsx:2206`, `gym.programs.sessionName`). It writes
      the session of the open week only (`setSession`, `client/index.ts:977`), where the pill
      writes every week. It is not marked optional, and the name takes the number's place
      (`client/builder.ts:543`).
    - The member's session screen shows the name alone, and for a session with no name the one
      word "Session", with no number (`session-screen.tsx:127` and `:591`). The mock-up shows
      "Session 1" for those, and for a named one the name with "Session 1" in the line under it.
      The Training list and the page before starting need the same.
    - Saving a session to the library offers the program's name and then the session's
      (`sessionSaveName`, `client/library.ts:141`: "Strength at home Chest and shoulders"). The
      mock-up offers the session's name alone.
    - The Add box's rows for a program's sessions, and "Next program" started from another, have
      to carry the name; check `libraryFind` for the first.
    - The owner's answer (22 Dec): name it by double-clicking the tab. The class builder
      should get the same double-click on its pill, beside the Rename it has, with F2 for the
      keyboard. Its approved mock-up stays as it is.
    - Written on the tab there is no label to mark optional. Clearing the name gives the number
      back, which is how it shows that a name is not needed.
20. A start counted from a date (22 Dec). What the code holds today: an assignment has one
    fixed `startDate`, required, and an `endDate` (`index.ts:403`). `assign` is given that date
    (`tools.ts:317`) and makes the person's sessions at once, an online program's numbered and
    dated only as a suggestion. An online program is assigned the day a person first opens it.
    Nothing holds a rule. What is new:
    - The rule on the program (or its course): how many days or weeks, before or after, which
      date, and what to do with too few weeks left.
    - The dates. The day they joined the gym: Memberships knows it (`joined`,
      `memberships/index.ts:730`); Programs does not read it. The day they got the program: the
      assignment's own. The day they finish another program: its last session done, which
      nothing marks today (item 15). A date kept for a person, such as a competition: I found
      none in `packs/programs` or `packs/memberships`; it is a new field on a person, named by
      the gym, and the member may need to set it.
    - Something that waits. A person who has the program but whose start is ahead has no
      assignment yet, or one that starts later; the rule has to be worked out again when their
      date is set or moved, and the program assigned when the day comes.
    - A start partway in. Ending on time with too few weeks left means starting at week 4 of 8:
      `assign` always starts at week 1.
    - Reads for the coach: who has started, who starts later and when, who has no date.

## Starts counted from a date: the awkward cases

Proposed rules. Only the first sentence of each is drawn (the People counts, and the choice
for too few weeks); the rest is for the build.

| Case | What happens | The coach sees | The member sees |
| --- | --- | --- | --- |
| The person has no such date (no competition date; or "they join the gym" for someone who bought it with no membership) | A date of their own: they have the program and it waits. Join the gym with no membership: counted from the day they got it | People: "have no competition date", with their names, and a place to set it for them | "Add your competition date to start", and the date field |
| The start worked out is already past (joined the gym a year ago, "2 weeks after they join") | Starts the day they get it | Counted under Started | Start, as for a program with no rule |
| Their own date has passed | As for no date | The same list, the old date beside the name | "Your competition was 14 Mar. Add the next one to start" |
| They get it late, before a date, with fewer weeks left than the program has | The coach's choice on the program. Ends on time: they start at the week that still ends on the date. Week 1: they do all of it and run past the date | Started, at week 4 | "Starts at week 4, to finish by 14 Mar", or the end date if it runs past |
| Their date moves after they have started | Nothing moves by itself | A line on the person: the program now ends 2 weeks before the new date | Asked once: keep going, or fit it to the new date |
| The other program is dropped | This one does not start by itself | People: "left Handstand at home", with Start now for each | The program, with Start |
| The other program is paused | It waits; the count runs from the day they do finish | Start later, with no date yet | "Starts 1 week after you finish Handstand at home" |
| The gym is closed that day | An online program is done at home, in order, on any day: the start does not move. A program done at the gym would move to the next open day | Nothing | Nothing |

For a personal training client the same idea fits in one place: Next program, which today starts
the Monday after the one before ("after they finish") and could also count back from the client's
competition. The coach of one client usually just picks the date, so it is not drawn; the rule
and the dates kept for a person would be shared.

## The online program's page (22 Dec)

The owner, watching "On a member's phone": "Needs a more rich experience. Like a banner image
or something. We're trying to sell stuff here aren't we?"

What is drawn, at a phone's width and a web page's (the Phone and Web switch), in the gym's
own colours and fonts (the member app's theme, which the web shares):

- The list, "Online programs": a card for each with its cover, name, summary, length, and the
  price or "Included with Unlimited". A program with no photo has its name on the gym's colour.
- A program's page for someone who has not got it. The banner photo with the name and the
  summary over it. Length, sessions a week, minutes a session, what they need. Who it's for. By
  the end. A session to watch before buying. The coach, with a photo and a line. What's inside,
  a row for each stretch of weeks, opened on a press. Reviews. The price and Buy stay in view:
  a bar at the foot of a phone, a card that stays beside the page on the web. A member whose plan
  includes it sees "Included with Unlimited" and Start in the same place.
- The page of someone doing it: a shorter banner with "Week 2 of 6", how many sessions are done,
  the next session as the one large press, and what comes after it.
- The coach's side, "Sales page", on a program's panel: the banner photo, Summary, Who it's for,
  By the end, Equipment, Minutes a session, Coach and a line about them, the session to watch,
  and whether reviews show. Every field is marked optional. The member's page is beside it and
  changes as it is written. With nothing filled in the page is the name on the gym's colour, the
  length, and what's inside; with a photo and a summary it is a banner.

Where the pattern came from: the usual shape of a single program's page in fitness apps, as I
know it (a full-width picture with the promise over it, the outcome before the outline, the
coach as a person, something to watch free, the price fixed in view). I opened no app or site
for this and took no design, name or picture from one.

The pictures: every banner, cover and the coach's photo is a stand-in drawn in code
(`covers.tsx`), a simple figure or piece of kit on the gym's colour. No photograph is used and
nothing comes from anywhere else. A looping video in the banner is not drawn.

The reviews are sample data and say so on each one ("Priya · sample review"). In the product
only a member who has the program writes one, and a program with none shows no Reviews heading
at all, as Hips in ten minutes does here.

What Courses has already (an online program is sold as a course, ADR 1280):

- On a course: `summary`, `description`, `cover` (an image), `trailer` (a video), a level; all
  readable by the public (`packs/courses/index.ts:116`).
- A catalogue and a course page on the gym's site, with Buy, the terms to agree to first, and
  "Watch the preview" on a lesson marked as one (`courses-catalogue`, `courses-course`).
- A catalogue and a course screen in the app, with no price and no Buy: buying is on the web
  only, by the owner's decision, and the block lint holds the app to it (`noPurchase`, ADR 0478
  and 0490). Both app screens are plain rows today, with no cover drawn.

So the page drawn here is the gym's web page, on a phone's browser and a laptop's. What is new:

- Fields: who it's for, by the end, equipment, minutes a session, the coach and a line about
  them. `summary` and `cover` are reused; `trailer` could be the looping banner.
- The session to watch. Courses marks a lesson as a preview; a program's preview is one of its
  own sessions, shown without an assignment.
- What's inside, read from the program's weeks, and how many sessions there are.
- Reviews: a new record (who wrote it, the program, stars, words), written only by someone who
  has it, with a way for the gym to hide one.
- Parts the member's side does not have: a banner with words over a picture, a cover card, the
  buy bar with a price in it, a review, the coach's card, a progress bar. The buttons, rows,
  headings and the next-session card are the member app's own.
- The Sales page screen with the member's page beside it.
- The app's catalogue and course screen drawn with covers.

Whether one page should serve everything the gym sells: yes for the frame, no for the middle.
The banner, the summary, the facts, the reviews and the bar with the price and the one button are
the same for a course, a membership and a class pack. The middle is each one's own: weeks and
sessions for a program, lessons for a course, what is included and the terms for a membership,
how many classes and when they run out for a class pack. I would build the frame once with a
place for that middle, and start with online programs and courses, which already share a record.
Only online programs are drawn.

## Decisions for Tim

Each is a choice the class design did not have to make. The mock-ups build the first option.

1. Where a coach finds clients. Built: Clients, under Programs, in place of "who has what".
   Other: only on a member's Training tab. Recommend Clients, with the same panel reachable from
   the member's page.
2. Whose the training days are. Built: the client's, set on their panel; none means sessions
   are numbered and done in order. Other: days written into the program (today's data), or always
   numbered. Recommend the client's: a program can then go to another client unchanged.
3. What the coach sees of what was done. Built: beside each exercise, this session's sets if
   done, else the last time's. Other: only where the person stands (best, one-rep max), as the
   sheet does now. Recommend both in time; the logged sets first.
4. Kilograms and the library. Built: left out when a client's block is saved. Other: kept, as
   a starting weight. Recommend left out: one person's weights are wrong for the next.
5. Marking a library block. Built: "Library", then "Changed for Nina", on a client's program
   only. Other: no mark (as the class builder), or the mark in all three. Recommend the mark in
   all three; it costs one small label.
6. Publish for one person. Built: none shown; the program reads "Saved" (the class
   click-through shows none either, the real builder has it). Recommend: for one client a save
   reaches the sessions not yet done, with no Publish; an online program keeps Publish, since it
   reaches many people at once.
7. Where a client's next program is added. Built: on the client's panel, from the Monday
   after this one ends. Other: clients as rows on the Plan. Recommend the panel; the Plan with
   fifty clients is unreadable.
8. A small group. Built: one row in Clients, one program, a switch for whose log shows. Other:
   a program each (they drift apart), or a class of three on the timetable. Recommend one program.
9. Where online programs are built. Built: Online, under Programs. Other: in the Online slice
   beside Courses. Recommend Programs for writing it; Courses keeps selling it.
10. Which memberships give it. Built: every membership that includes online programs gives all
    of them (ADR 1280), shown but not changed here; plus "Sold on its own" with a price. Other:
    choose the memberships for each program. Recommend as built until a gym asks for the other.
11. When people start. Built: each person's first day, or one date for everyone. Not settled:
    with one date, a late joiner. Recommend they join at the week everyone is on, as in a class.
12. What follows an online program. Built: a next program each person moves to when they
    finish. Other: nothing; it just ends. Recommend the next program.
13. A class's session in a client's program. The Add box in the mock-ups offers the library
    and other clients' sessions, not classes'. The real search does the same by kind. Recommend
    allowing it, with whose it is named on the row.
14. Where a session is named (22 Dec). Answered by the owner: "Like double click the name of
    the session". Built: written on the tab by a double-click, with F2 and Rename in a menu
    beside the tabs for the keyboard and for a phone. The separate "Session name" field is gone.
    The real class builder gets the same double-click (item 19).
15. A named session's number (22 Dec). Built: always kept ("1 Chest and shoulders",
    "Session 1 · Chest and shoulders"), and on the member's phone in the line under the name.
    Other: the name alone, as the member's screen does today. Recommend kept: online and
    no-set-days sessions are done in order.
16. What a saved session is called (22 Dec). Built: its own name when it has one, else the
    program's name and its number. Other: always the program's name first, as the real one does.
    Recommend its own name; the coach can change it before saving.
17. When people start (22 Dec, replaces the first half of 11). The owner asked: "Why the first
    day? What about a date relative to their first day or relative to another date?" Built:
    three choices, the third a number of days or weeks before or after one of four dates. Open:
    whether a member may set their own date (recommend yes, the coach can change it); which
    dates a gym keeps for a person (recommend the gym names them, starting with Competition);
    and the default for too few weeks (recommend "the week that ends on time", since the point of
    counting back is to end on the day). More dates can be added to the list without another
    control.
18. Buying in the app (22 Dec). Today the app shows no price and no Buy, by your decision
    (ADR 0478, 0490); buying is on the web. The page drawn is the web page. Open: what the app
    shows someone who has not got a program. Recommend the same page without the price and
    button, with "Included with Unlimited" and Start for a member who has it. Showing a price
    in the app means the app stores' own payment and their cut.
19. Where the words are kept (22 Dec). Built: on the program's own Sales page screen. Other:
    on its course, in Courses. Recommend one set of fields on the course record, edited from
    the program, so a course and a program are sold by the same page.
20. Reviews (22 Dec). Built: shown when the coach leaves them on; sample data. Open: who may
    write one (recommend anyone who has done a third of it), and whether the gym approves each
    first (recommend shown at once, the gym can hide one).
21. The session to watch (22 Dec). Built: the coach picks one session. Other: a single exercise
    clip, or the course's trailer. Recommend a session, since it is already written and shows
    what a day is like.
22. One page for everything sold (22 Dec). Recommend the shared frame described above, starting
    with programs and courses.

## Left as it was

The class click-through's page and recordings (`.kim/mockups/gym/class-programs/`) were not
rebuilt. Its source gained optional parts for these two (`builder.tsx`, `palette.tsx`,
`program-palette.tsx`, `model.ts`). Built from source again, the class page is as before but for
one thing: its Add box now lists this program's other sessions first, as the owner asked on 20 Dec
and the real builder does. The session name field is off for the class page in this source
(`named` on `Builder`); the real class builder names a session on its pill.

## What the build did (22 Dec)

Built on branch `timoconnellaus/programs-build` as stage 101
(`docs/stages/101-programs-for-clients-and-online.md`, ADR 1360). The spec's Status says what each
step built and what it left out.

Built: the one builder for all three; kilograms in a person's program; a session named on its tab;
the client record with training days; Clients under Programs with a client's panel and Add client
(First name, Last name); a client's program saved straight to their sessions; what they did beside
each exercise; a small group; the next program; Online under Programs with a program's panel; the
start rules in the host, with people waiting for a date.

Built after the owner agreed the whole online design (the same day): the sales page and "Sales
page" on the Online panel, with "Sold on its own" and its price; the same page in the member app
with no price and no Buy; reviews; a member keeping their own date; people starting and moving on
to the next program without staff; "Session 3" under a named session; the library mark ("Library",
"Changed for Nina").

Different from what is written above:

- A review does not show at once (decision 20). The host lets only a person at the gym publish
  what a member wrote, so a new review waits for "Show" on the Sales page; "Hide" takes it off.
- The session to watch (decision 21) is a session to try: its exercises and sets on the page. A
  session has no video.
- The banner is chosen from the gym's pictures; there is no upload on the page.
- The coach is a name and a line, with no photo and no pick from the team.
- The Online panel does not name or change the memberships that give a program (decision 10).

Not built: the member's phone preview from the Online panel, a member's list of what comes after
the next session, and the library's sets shown beside a person's in Save to library.

Where a decision above had no answer, its recommendation was built. The ones that shaped the build
are listed in the spec under "Choices left for the owner".
