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

## Programs and the timetable: the structure agreed (the owner, 2026-12-16)

Replaces "a program belongs to the class" (ADR 1290's queue, stage 93 decisions 41 to 43) once the
owner has tried the click-through; the ADRs and stage 99 are amended then, not before.

- **Three things, none owning another.** A time on the timetable (class, day, start, length, area,
  capacity, coach); a program (weeks and sessions, with no days); and a run: this program on these
  times from this date. A program is reused later on other days without being changed.
- **A class ("Strength") is a name its times share,** with a colour, an icon and a picture. It has no
  page of its own to set up first. Memberships and passes still name it.
- **From either end:** Add class on a day of the timetable, or Schedule a program onto the times
  ticked (or a new one).
- **One setup is one program on its days** ("front levers on Mon, Wed, Fri"); pull-ups is another
  setup. No form puts different programs on different days (the owner, 2026-12-16).
- **A session goes to a day,** so every class that day does the same one; it can be changed.
- **A time goes on when its program ends,** and then shows "No program". A time that never had one,
  in a class whose other times have none, is never marked.
- **The staff timetable has no Bookings | Coaches | Programs views** (the owner, 2026-12-16): days
  across and the hours down on a true scale, like a calendar, so a class is as tall as it is long,
  overlapping classes sit side by side and the gaps show; every class shows its program, class, coach and bookings at once,
  with No program and No coach in red. Empty time adds a class at that day and half hour.
- **Three ways to view it, like Google Calendar** (the owner, 2026-12-16): Day, Week and List for
  staff (Day and List on a phone), Day and List for members. A view changes the layout, never the
  facts: each shows the program, coach and bookings.
- **What members see** is beside the form while it is set up: the timetable and the class. Members
  get a timetable, not a list (the owner, 2026-12-16): the week's days along the top and the day
  chosen on the same hour scale, a block per class in its colour with its icon, titled by its program ("Front levers") with the class
  ("Strength") under it. This replaces the member app's Classes list and the website's.
- One program on a time for now; the run is its own record, so a second can come later.
- **To check:** whether the builder takes a program written week to week, with no end date.
- The class's own page (mockup `a-class-page`) goes: its times are on the timetable, its name and
  look in the menu of any of its times, its booking rules in Class settings.
