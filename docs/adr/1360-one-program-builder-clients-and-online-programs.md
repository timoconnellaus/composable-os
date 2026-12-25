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
  Status says which steps these are. (Decided and built since: the amendment below.)

## Amendment, 2026-12-22: the sales page, reviews, starts without staff, the library mark

Built the same day, after the owner agreed the whole online design. It changes points 4 and 9 and
decides what "Consequences" left open.

- **A client keeps no coach of its own** (point 4). Who looks after a person is the coach on their
  program (`assignment.coach`) and the team; a second field on the client said the same thing
  twice. Adding a client makes the person and the client in one step (`person.createWith`, which
  now fills a field that holds many people).
- **A member keeps their own date** (point 9). `x.programs.keyDateSet` is open to a customer for
  their own date, and `x.programs.startsMine` tells them what their program waits for.
- **People start, and move on, without staff.** Two automations: a kept date starts whoever
  waited for it, and a person's last session done starts what waited for that program and gives
  them the program that follows it (`after`), from that day.
- **A program is sold as a course, written from the program.** The course's outline is a section
  for each week and a lesson for each session (`salesOutline`); Programs does not depend on
  Courses, so the Online screen makes and changes the course with the person's own calls. The
  page's words are fields of the course (who it is for, by the end, equipment, minutes, the coach,
  whether reviews show), read by the public and changed at once; the summary, the banner and the
  outline are the course's published content.
- **One page for a course and a program** (`ui-sale-page`, shared parts): the banner, the facts,
  who it is for, by the end, a session to try, the coach, what is inside, reviews and the offer.
  The web page has the price and Buy (`x.courses.buy`, the host's order); the app's has neither.
- **The session to try** is a session lesson marked a free preview that carries what it holds, an
  exercise and its sets to a line (`sample`), which everyone who may read the course reads.
- **Sold on its own, or only with a membership.** A course gained "On sale until", the end of its
  sale window (the sellable behaviour refuses an order after it). Off, the page says it is
  included with a membership and offers no Buy; a membership that includes online programs gives
  it as before (ADR 1280).
- **A review is its writer's record, published by a person** (`courses.review`, publishable with
  an author, ADR 0810): one a person and course, stars and a few words under their first name,
  written only by someone who holds the course and has done a third of it. Nobody on the staff
  side changes its words. It is read by everyone once a person at the business publishes it
  ("Show" on the Sales page) and not after they unpublish it ("Hide"), and only while the course
  shows reviews. The write-up recommended showing a review at once; the host does not let what a
  customer wrote reach the public without a person, and this keeps that rule rather than copying
  reviews somewhere the public reads. No review is ever made up: sample data and pictures have
  none.
- **A block says when it came from the library.** A block added from the library, or saved to
  it, carries a mark of how it was written then (`library` on the block; `writtenMark` leaves out
  its letter and a person's kilograms). The builder reads "Library" while it is the same and
  "Changed for Nina" once written over ("Changed" for a class, an online program and a group).
  The library itself keeps no mark.
- **The older sheet's Weeks view is not kept.** The agreed design has no such view: "The whole
  program", "One session across the weeks" and a phase's repeating weeks do its job, and "Fill
  later weeks" with them.

## Amendment, 2026-12-22: review of the build

- **A person is started once, and never lost.** The entry that waited is taken from the state
  it was read in (`waiting` to `starting`, with the gym's day), so of two runs that meet (a date
  kept, the automation that follows it, the Online screen opening) one starts the person. It ends
  only once they have the program. Someone who cannot be given it (unpublished since, the person
  removed) goes back to waiting and is named (`notStarted`). A run that stops part-way leaves the
  entry `starting`, which every list counts as waiting; from the next day it is taken again.
  Giving the same program, person, start and version again answers with the one already given,
  and of two made at the same moment the later one is cancelled before it has a session.
- **A member keeps only a date one of their programs waits for,** or changes one already kept
  for them. The names a coach picks a start rule's date from are "Competition" and the ones the
  programs' rules name, never the names on people's dates.
- **The program a program goes on to is given, not sold.** Whoever finishes is given it, whether
  or not a course also sells it: Programs does not read Courses (Courses requires Programs;
  since 2026-12-25 only its session lesson does). A gym
  that sells the second program on its own leaves "goes on to" empty.
- **A review's fields stay in the object's `customer.write`.** That list is what keeps staff from
  changing a member's words (ADR 0810); a member still writes them only through `reviewWrite`.
- **Known and left:** the Online screen reads each active person's next session to count the
  people in each week (one read a person, up to 2,000 people a program). Keeping the week on the
  assignment would make it one read a program.
