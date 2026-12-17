# Designing from people's jobs: the process, and a review of the app

## What went wrong (2026-12-16)

Screens followed the tables. Setting up one class took five places, and the assignments table was
a screen ("Who has what").

The rules against this already existed: U1 (menus follow jobs, not tables), U12 (a screen shows a
person's work, not the data model) and U28 (a held thing lives on the person). The gym menu broke
them anyway. The design-screens skill starts from a screen, never asks whose job it is, and checks
built screens against pictures.

## The approach

1. **People and their jobs**, per product: who, what they come to do, how often, in their words.
   Drafted by the agent, corrected by the owner, kept in the product skill.
2. **The review** tries each job in the running app and records where it breaks down. Fixes are
   planned from what it finds.
3. **The design-screens skill changes:** start from the jobs; agree a click-through of a whole job,
   not single screens; finish with someone who did not build it doing the job in the real app.
4. **People at a real gym** try a few jobs, if that can be arranged.

## Decided

- For a new slice or a redesign, the owner agrees the things people name and their jobs before any
  screen is drawn. A change to one screen shows its jobs in the plan.
- Safeguards: the design step in the skill, and the menu lint check. The owner first chose new UI
  rules as well, on the agent's recommendation. The agent has since withdrawn that: the existing
  rules cover it, so U1, U12 and U28 get checks that are actually run instead.

- People: owner, manager or admin, front desk, coach, member. The owner accepted the drafted jobs
  for each unchanged (42 jobs), so they are still guesses until someone at a gym tries them.
- **First: whoever sets up programs and classes.**
- The review covers the gym staff app, then the member app.
- Meanwhile: build the parts under the screens (stage 99 and stage 93 step 22); walk the jobs
  through the mockups before building the screens.

- The owner will do the first real test: setting up programs and classes.

## First walk: set up a class with its times and program (mockups, 2026-12-16)

The job: Bodyweight on Mon, Wed and Fri at 6:00 am, with a program of three sessions a week.

1. **The sheet gives every ticked day the same session.** Mon, Wed and Fri all run session 1, so a
   member who comes to all three repeats it. The class page mockup shows exactly that. Getting
   1, 2, 3 means adding the class three times.
2. **The program is missing from Add a class.** A new class has no program, so Session cannot show,
   and nothing after saving leads to the program.
3. **The job is in pieces.** Timetable, the class's page, the builder, Assign, then each time again
   to set its session.
4. **Assign and the class page disagree.** The older Assign mockup matches sessions to days; the
   class page sets a number on each time. One of them has to go.
5. **The timetable does not show a class with no program,** so the person setting up cannot see
   what is unfinished.

Next: redraw this job as one click-through, for the owner to try before any screen is built.

## The jobs, as accepted

**The owner or manager's jobs**

- Daily: see what needs my attention today
- Daily: deal with a failed payment
- Weekly: see which classes have no coach and fill them
- Weekly: set the staff roster and approve time off
- Weekly: see how full classes are and who has stopped coming
- Monthly: check what we made and what staff are owed
- Each term: set up a new class with its times and program
- Each term: move or end a weekly class
- A few times a year: close for a holiday
- A few times a year: run a paid workshop or event
- Now and then: change prices or add a membership type
- Now and then: bring on a new coach

**The front desk's jobs**

- All day: check people in for a class
- All day: book someone in or cancel for them
- All day: answer a member's question about their membership or pass
- Daily: sell a membership or pass to someone new
- Daily: sell something from the shop
- Daily: do the opening and closing checklists
- Daily: reply to messages and enquiries
- Weekly: freeze or cancel a membership
- Weekly: send out online orders
- Weekly: report broken equipment

**A coach's jobs**

- Every class: see who is coming and anything I should know about them
- Every class: mark who turned up
- Every class: see today's session and run it
- Daily: see when I am working next
- Weekly: check how my own clients are going and adjust their programs
- Weekly: find a client with no program or one about to end
- Each term: write a program for a class
- Now and then: write a program for one person
- Now and then: swap a shift or ask for time off
- Now and then: move someone up a level

**A member's jobs**

- Weekly: book a class
- Weekly: cancel or swap a booking
- Weekly: get off a waitlist into a class
- Each session: see what I am doing today and log it
- Now and then: see my progress
- Now and then: buy or renew a membership or pass
- Now and then: freeze or cancel my membership
- Now and then: fix my payment card
- Now and then: message the gym or my coach
- Once: join for the first time

## The class, its times and its programming: the structure agreed (the owner, 2026-12-17)

Replaces ADR 1290's queue of programs on a class type. The ADRs (1290, 1330), stage 93 (decisions 41
to 43) and stage 99 are amended once the owner has tried the click-through, not before.

- **A class is one thing, like a recurring meeting:** its name, colour, icon and picture, its days and
  times, and its programming. There is no type above it and no program assigned to it. A membership
  covers classes.
- **Add class always makes a new class;** it never asks which. Pressing an empty time does the same with
  the day and time filled in. Pressing a class opens the same form, and a day is added there.
- **Days and times:** each row is a start and length on the weekdays ticked, so "Mon to Fri, 6:00 am" is
  one row and a day with its own time is another.
- **A day can have a name** ("Hips and Hammies"), which stays while the programming changes, so
  someone can book nine weeks ahead.
- **Programming is written on the class's own days:** weeks down, days across, in blocks that follow one
  another (8 weeks, then 12), or with no end date. A new block is empty, the last one again, or a
  copy of a program for people or online; only that copy matches days, once. A class with no
  programming is never marked; one whose blocks run out shows "No programming".
- **Programming follows its day:** Monday moved to Tuesday takes its name and programming along. Several
  times on a day share it. A day taken off says its programming goes too.
- **Programs for people and online stay apart** (Day 1, Day 2), on the same builder. Copies don't follow
  their original.
- **A change of time asks how far it goes:** only that date, that weekday from a date, or every day on
  that row from a date. One date can be put back or cancelled; a class can be ended from a date.
- **What belongs to one date** is at the top when a class is opened from the timetable: its coach, its
  bookings, and cancelling it.
- **The timetable is a calendar:** days across, hours down on a true scale. The header and day names stay
  put, the hours scroll, and "2 earlier" and "1 later" mark classes out of sight. Today goes back to
  today.
- **Views** change the layout, never the facts: Day, Week and List for staff (Day and List on a
  phone), Day and List for members. Each shows the class, its day's name, the block and week, the coach
  and the bookings, with what is missing in red. Staff also have Plan: every class's blocks by the week.
- **What members see** is beside the form: the timetable and the class, in the class's colour and icon.
- **Open:** whether members see the day's programming before the class.
- The class's own page (mockup `a-class-page`) goes; its booking rules are in Class settings.

## Four ideas for a simpler start (2026-12-17)

The owner found the one form complicated: it should feel like planning out the year or the next six
months. Four subagents each drew the same story from a different start, without seeing the click-through
(.kim/mockups/gym/class-ideas): the year above and the week below; a wall planner with zoom levels; weeks
that carry on until something else is written; weeks down and classes across, as teachers plan. All four
dropped the set-up form, set times by pressing the calendar or a short box, and kept the one question on a
move ("just this Monday, or every Monday from here"). Recommended: the first, with the third's way of
writing exercises. No idea drew cancelling a date, ending a class or moving a
class to another weekday.

### Chosen: the year above, the week below (the owner, 2026-12-17)

Built as the click-through "Set up a class", with idea 3's way of writing: what is written for a week holds for the weeks after it until it is written over.

- One page, no big form. The months ahead are on top, a row for each class; the calendar is below, on the week pressed above. A phone starts on the day, with Months as a view.
- What is pressed opens a small card where it was pressed: an empty time adds a class, an empty week plans what it trains, a class has its coach, bookings, training, move and cancel.
- A class is dragged to another time or day, then asked once: that date, or every week from it. A finger uses Move on its card.
- A bar's end is pulled to make the weeks longer or shorter.
- Training moves with its day. Moved onto a day the class already has, that day takes it only if it has none of its own.
- Every change but writing and picking a coach has Undo.

### Replaced the same day: streams, a plan view and a calendar view (the owner, 2026-12-17)

After trying the one above, the owner set out the structure again. This is the one the click-through has now.

- A **class** is what runs: "Hips and Hammies". It has its days and times, and its training in stretches of weeks. A day no longer has a name of its own.
- A **stream** groups classes: "Strength". It is optional. The colour, icon and picture are the stream's, and its classes take them; a class in no stream is plain grey.
- **Plan** and **Calendar** are two views to switch between. The plan has streams with their classes down the side and the weeks across. The calendar is a day, a week or a list.
- A stream, a class and one date of a class each open in a sheet. The class's sheet is where its days are set. What is changed shows behind the sheet at once and is kept however it is closed, with Undo. A new class or stream with no name is dropped.
- Removing a stream leaves its classes on, in no stream.
- Dragging a class on the calendar still asks once: that date, or every week from it.

### Days and times, and the panel beside the calendar (the owner, 2026-12-17)

- **One row per time**, with day buttons on each row, like a repeating calendar event. A class at 6 am and 6 pm is two rows, each with its own days. Built in the click-through and in the app's "New weekly class" form (`byHand.times`, ADR 1050 amended): each row saves as its own weekly class, all of them or none.
- **A panel beside the calendar**, which narrows to make room, in place of a sheet over it. On a phone it is still a sheet.
- **A small card next to the class** for quick changes: the coach and the bookings, and "Open class" for the panel.
- Both are built before he has seen them drawn; he tries them on 2026-12-18 and changes what he wants.
- **Kept as defaults, his to change:** members see the stream's name under the class; a class is in one stream at most.
- **On a laptop the week stays readable beside the panel (the owner, 2026-12-18).** The panel is narrower there (320 pixels, 384 for a form), the title is "Week of 14 Dec", and how full a class is goes under its time rather than being cut off. In the click-through a day with classes at the same time is a little wider than the others.

### A class is added inside its stream (the owner, 2026-12-18)

- Each stream has its own **Add class**, on the plan and in its panel. The stream is set, shown under the title, and not asked for again.
- The one Add class at the top is gone once there is a stream. It stays for a gym with none, where there is nothing to add a class inside.
- An empty time on the calendar belongs to no stream, so pressing it asks which one first; with a single stream it goes straight in.
- A class that is already on can still move to another stream from its own panel.
- Only the click-through has streams; the app has none yet.

### A class's program, built from parts (the owner, 2026-12-18)

Drawn as the click-through "Build a class's program" (`.kim/mockups/gym/class-programs`). Mock-ups only: nothing in the app has changed.

- A program is opened from its class and built full screen. Its sessions are the class's own days: a Monday, Wednesday and Friday class gets those three.
- **One Add** for everything (the owner, later the same day, in place of a side panel and then a box in the session). It sits before, between and after the blocks, and ⌘K opens it too. A search box near the top lists library blocks, exercises and whole sessions from other classes' programs together, told apart by a small icon; a session has its class's name. The program stays in view under it. On a phone the box is the full width of the top.
- The last row, under a line, is a plus and what was typed: an empty block in this program, never in the library. Nothing on screen explains it.
- **Added at once, with Undo** (the owner, after watching a version that showed it faded first). What is added goes straight in and has Undo in its own row. A session puts in all its blocks and one Undo takes them all out. Undo goes when the block is written in, or when the box is opened again; ⌘Z does the same from the keys. Editing what was added leaves the original alone.
- **Enter adds and closes the box. Shift+Enter adds and keeps it for one more**, which goes after the last. For a finger each result has the same two as icons: a plus, and the list with a plus that music and video apps use for adding to a queue or playlist. A tooltip names them, and holding one does on a phone. Esc or a press outside closes the box; scrolling the program does not.
- **Keys:** up and down move where the next one goes and ⌘K opens the box.
- **Save to library** is on every block and on the session, for what is already written (agreed as recorded, 2026-12-18). When the same exercises are in the library already, the coach sees which sets differ and picks Use that one, Update it or Save as new. Updating changes the library only, not programs already using it. Making a library block from nothing is for a library screen of its own, not drawn yet.
- A class has one program at a time. The next waits with its start date, and starting it early ends the current one early, which the form says. Easier and harder versions are levels on an exercise, not a second program.
- **The next program is added on the plan too** (the owner, the same day): where a class's last program ends it says **+ Next program**, in place of "Nothing planned". It opens the same search box: a program already written, or a new one with the name typed, 8 weeks until its bar is pulled. The start is the day after the last one ends and can be changed there. A written program's sessions go on the class's days in order, first to first. The button in the class's panel stays. More than one can wait.
- Chosen without asking: an exercise added on its own becomes a block of its own; the box finds sessions saved to the library too; a block that matches exactly is not offered Update it; two blocks in the library cannot share a name.

**Reusing it for personal training and online (later, after classes).** The builder is told only a name and a list of sessions (`Schedule` in `apps/screens/waiting/walks/program/model.ts`). Blocks, levels, the Add box and the library know nothing of classes. A class gives its days; a client would give their sessions and an online program its numbered ones. The page around the builder (the plan, the class's panel, the next program) belongs to classes.

**To settle before it is built:** ADR 1290 took weekdays out of class programs, so that a class doing the same session all week writes it once, and a class changing day does not strand a session. Following the class's days brings the first back: the same session on three days is three to edit. Sessions here hang on the class's day itself, so moving a day keeps its session.
