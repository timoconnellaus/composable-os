# Weekly classes, the coach, and the classes set-up

## Decided (weekly class form, 2026-12-16)

- The coach comes off the weekly class. Each class gets its coach by picking it on one class, a week view that fills all classes, or "Same as last week".
- Where no coach is set the staff timetable shows "No coach", and Today lists classes without a coach in the next 7 days. Members see nothing there.
- Classes already made keep their coach.
- "New class type" sits at the foot of the class type list; a name is enough.
- Every relation list on New forms can add a record in place (platform work).
- Area is a generic base record inside a Location. Equipment's location moves onto Area. Area keeps "Capacity" as a guide.
- "Places" becomes "Class capacity". Members read "4 spots left".
- Picking an area does not fill the class capacity.
- Classes say "spots left"; events say "tickets left".
- The timetable is changed in place: Add class on each day, a class's menu changes it (no Edit mode).
- "Bodyweight" is a class on screens ("Classes" in settings); "class type" only where both meet.
- A weekly class that moves takes its bookings with it, and the people booked are told.
- Bookings becomes a queue (late cancels, no-shows, waitlists); appointments go on the timetable's day, with Book an appointment there.
- A paid workshop is an event with tickets; the Add class sheet points there when a price is set.
- Coach gaps are filled on the timetable and on Team's roster, with the same pick (a class is a shift).
- Owner and admin may change the timetable.

Next: draw the timetable (1280 and 390), the Add class sheet and the class's page from the shared parts.

---

# Classes: set-up and the timetable, rethought

2026-12-16. A design proposal for the owner. Nothing is built or decided by it. It follows the
owner's complaint of today ("a map to the source tables and not an actual well thought through
product") and keeps today's decisions from the weekly class interview (the coach comes off the
weekly class; "No coach"; "Same as last week"; "New class type" at the foot of the list; Area;
"Class capacity").

## What I saw (local app, gym product, signed in as the admin)

1. **The timetable cannot add or change a class.** Its buttons are Previous week, Next week and,
   when empty, "Open Class settings". Class settings opens on thirteen booking-rule numbers.
   Nothing there makes a class.
2. **Weekly classes is the series table.** The heading reads "SERIES", the empty state "No series
   yet", the columns "Starts at (local time)" and "Length (minutes)", with Table and Board
   switches. It is the only place a weekly class is made, and it does not look like a timetable.
3. **The Classes list (`/x/bookings.class`) has one button, "Add a one-off class".** Under it:
   "Classes every week come from a weekly class." The screen's main action is the rare case, and
   its help text sends you to another screen for the common one.
4. **"Class list" means two things.** A tab beside Timetable ("No classes today.") is today's
   roll; "Classes" is the table of every dated class.
5. **A class type's programs have no screen.** ADR 1290 says a class type runs a queue of
   programs and each weekly class runs a session number. The operation exists
   (`programs.classQueue`); no screen uses it. The session number is a field on the series form.
6. **Setting up one class takes five places:** Class settings (class type), Class settings (room),
   Weekly classes (days, time, places), Programs (build, assign), back to Weekly classes (session
   number).
7. **U25 points the wrong way.** Its example lists "the timetable" as set-up that lives in
   Settings. The owner expects to edit the timetable on the timetable.

The cause is the same as in Programs this morning: `product.ts` can make a menu entry from
`{ list: "pack.object" }` at no cost, so each table got a screen and no job did.

## How the owner thinks of it

Five records, three things in the owner's head:

| The owner says | Records behind it |
| --- | --- |
| "Bodyweight" (a class we run) | class type, its weekly classes (series), its program queue |
| "Wednesday's 5:30" (one class) | class (occurrence), its coach, its bookings |
| "The timetable" | every weekly class laid out as a week, plus closures |

So there are two screens to design well, and no others:

- **The timetable**: the week. You see it, add to it and change it there.
- **The class type's page** ("Bodyweight"): what it is, when it runs, what program it follows, its
  booking rules.

Weekly classes (series) and Classes (occurrences) stop being screens. A series is a row on the
class type's page and a chip on the timetable.

## The timetable

Keeps the agreed frame (`timetable-the-week.html`: Week and Day tabs, bands, chips, "Book someone
in" as the main action). Added, for those who may change the timetable (owner and admin; a coach
sees none of it):

```
WEEK OF MONDAY 14 DECEMBER     [Previous week] [Next week] [...] [+ Book someone in]
Bookings | Coaches
Mon 14        Tue 15         Wed 16          Thu 17
6:00 am 8/14  6:00 am 10/14  CLOSED          6:00 am 7/14
Bodyweight    Mobility       Staff training  Bodyweight
5:30 pm Full  5:30 pm 3/14                   5:30 pm 9/14
Handstands 1  Lift & Build                   Handstands 2
[+ Add class] [+ Add class]                  [+ Add class]
```

- **Add class** at the foot of each day (desk), and in the `...` menu (phone). Opens one sheet.
- **A chip** opens the class as now (who is booked, Book someone in, Cancel class). Its `...` menu
  gains: Change this class, Change every week, End this weekly class.
- **Bookings | Coaches** switches each chip's second line between "8 of 14" and the coach's name
  or "No coach".
- **`...` menu**: Add class, Close the gym, Class settings.
- **Closed days** show as a block with the reason. Cancelled classes stay, marked "Cancelled".
- **Empty**: with no weekly class at all, "No classes yet" and Add class. With classes but none
  this week, "No classes this week" and nothing else.

On a phone the Day list is the timetable; a class opens its own page, and the same `...` menu sits
in its header.

### The Add class sheet

```
Add a class
Class type      [Bodyweight            v]     (New class type at the foot)
Repeats         (o) Every week  ( ) One-off
Days            [Mon] [Tue] [Wed] [Thu] [Fri] [Sat] [Sun]
Starts          5:30 pm      Length  60 min
Area            [The floor             v]     (New area at the foot)
Class capacity  14
From            Mon 21 Dec
Session         [1  Push and pull      v]     (only when its program has more than one a week)
                                               [Cancel] [Add class]
```

- The day pressed is ticked; time, length, area and capacity default to the class type's last
  weekly class.
- **One-off** swaps Days and From for one date. That is the whole of the one-off class: a choice
  in this sheet, not a button on a list.
- No coach here (decided). The new chips read "No coach".
- After saving: the chips appear and a toast says "Bodyweight added, Mon, Wed and Fri at 5:30 pm"
  with Undo.

## The class type's page

Opened by pressing the class's name on any class sheet, and from Class settings → Class types.

```
BODYWEIGHT                                              [...]
When it runs
  Mon, Wed, Fri   6:00 am   60 min   The floor   14     >
  Tue, Thu        5:30 pm   60 min   The floor   14     >
  [+ Add a time]
Program
  Bodyweight, term 1      week 3 of 8        Open
  Next: Bodyweight, term 2   from 1 Feb
  [+ Add a program]
Booking
  Booking opens 7 days before.  Drop-in price $25.  Staff book it only: off.
Pay
  Set-up 15 min.  Pack-down 10 min.
```

- **When it runs** lists its weekly classes. A row opens the same sheet the timetable uses. Add a
  time opens Add class with the class type filled in.
- **Program** is the queue from ADR 1290, drawn by Programs. Add a program picks a published class
  program and a start week. The builder's own Assign writes the same queue. Where a program has
  more than one session a week, each time's row shows which session it runs, and a time whose
  number the program lacks is marked there.
- **Booking** and **Pay** are the class type's own fields, as sentences (U36).

## Each job

| Job | Where | Steps |
| --- | --- | --- |
| Set up a new class | Timetable → Add class. Type a new class type's name in the picker; fill the sheet; Add class. | 1 sheet |
| Give it a program | Class sheet → the class's name → Program → Add a program. Or from the builder: Assign. | 2 presses and a pick |
| Add another time for a class | Timetable → Add class on that day | 1 sheet |
| Move a weekly class, change its area or capacity | Chip → `...` → Change every week. The sheet opens with a "From" date. | 1 sheet |
| End a weekly class | Chip → `...` → End this weekly class → last date | 1 dialog |
| Cancel one class | Chip → Cancel class (as agreed in `cancel-a-class.html`) | 1 dialog |
| Change one class (time, area, capacity, note for members) | Chip → `...` → Change this class | 1 sheet |
| A one-off workshop | Timetable → Add class → One-off | 1 sheet |
| A holiday | Timetable → `...` → Close the gym → reason, from, until | 1 dialog |
| Fill coach gaps | Timetable → Coaches. Press a chip, pick a coach. Or "Same as last week" for the whole week. Today lists classes with no coach in the next 7 days and links here. | 1 press each, or 1 for the week |
| See the week | Timetable | 0 |

### This class or every week

The `...` menu names both, so nobody is asked "this one or all?" after the fact.

- **Change this class** touches one date. The series leaves it alone from then on (the pack's
  `changed` flag already does this).
- **Change every week** changes the weekly class from a date, defaulting to next Monday.
- Both say what will happen before saving when people are booked (U11): "9 people are booked into
  3 classes that move. They are told the new time." The same for Close the gym and End this weekly
  class: the count of classes and bookings, then confirm.

## What changes where

**Product (`products/gym/product.ts`, and the product skill in the same PR)**

- Remove the `weeklyClasses` place. Add `bookings.series` to `leaves`.
- Timetable holds the timetable only. Book someone in is its button (as the frame draws it); the
  "Class list" tab goes, since a class opens from its chip.
- Class settings keeps class types (now opening the page above), areas, coaches, services and the
  booking rules. Closures are made on the timetable; the list stays in settings as their record.
- Set `words` so no screen reads "Series".

**Bookings pack (general; a yoga studio or a tutor gets the same)**

- The staff timetable block: Add class, the three `...` actions, the Coaches switch, closed days,
  the two empty states.
- Operations, each with its schema, permission and risk class: add a class (weekly or one-off, with
  a new class type or area made in the same call), change a weekly class from a date, end a weekly
  class, change one class, close dates. Each of the last four answers a dry run with the classes
  and bookings it touches.
- A page for the class type (a record page binding with a "When it runs" panel).
- The decided changes: coach off the series, Area, Class capacity.

**Programs pack**

- The Program panel on the class type's page (`classQueue` and `assign` already exist).
- The Session pick on the Add class sheet, shown only when Programs is installed (its field on the
  series already works this way).

**Platform**

- The `recurring` behaviour: "change from a date" and "end on a date" with a preview of the
  records and bookings affected. Rostering's Patterns (duty series beside the roster) is the same
  split and needs the same thing, so it belongs in the behaviour, not in Bookings. To check first:
  what the behaviour does today to classes already made when their series changes.
- A weekly class that runs a different session each day is three series today. Either the add
  operation makes one series per day when sessions differ, or the series holds a session per
  weekday. The second is a schema change; I would start with the first.
- One pack drawing a panel on another pack's record page (Programs on a class type). To check
  whether record panels already allow it.
- Rules, before any fix (the owner's order: cause, rule, fix, sweep):
  - Amend U25's example: the timetable is changed on the timetable by those allowed; booking rules
    stay in settings.
  - A check on `product.ts`: a `list:` in the menu is allowed only for an object whose role is
    set-up or library. The gym menu has 22 today. `pnpm lint` can count them.
- The Calendar with its roll pattern does not cover adding at a slot, this-or-every-week, or a
  closed day. The timetable stays a hand-written block until Rostering's roster needs the same,
  then the pattern takes them.

## The rest of the menu, worst first

Each is a table that links two things, shown as its own screen. The fix is the one the owner chose
for Programs: show it on both ends.

1. **Members → Memberships, Passes.** Two tables of what people hold. U28 already says a held
   thing lives on the person, with a queue for the ones in trouble. Become: columns and filters on
   the member list ("The Athlete", "Pass, 3 left"); the queue ("to sort") stays.
2. **Classes → Bookings.** The person-to-class table. Bookings already show on the class and on
   the member. What is left is a job the table does badly: late cancels, no-shows and waitlists to
   deal with. Become: that queue, or nothing.
3. **Classes → Appointments.** A scheduled thing shown as a table. Become: appointments on the
   timetable's day, with Book an appointment there.
4. **Team → Patterns.** Repeating shifts kept apart from the roster, exactly as Weekly classes was
   kept from the timetable. Become: changed on the roster. Team also has ten tabs: Qualifications
   belong on the person, Read status on the procedure, Check history on the checklist.
5. **Shop → Items, Stock.** Stock is the variants table (heading "Variants", button "New
   variant"). Become: an item with its sizes and stock on one page; one stock count screen.
6. **Events → Events, Tickets.** Become: who is coming on the event, tickets on the person.
7. **Online → Courses, Bundles, Students.** Students is "Enrolments". Become: students on the
   course, courses on the person.
8. **Website → Forms, Answers.** Answers is "Submissions". Become: answers on the form, new ones
   on Today.
9. **Classes → Equipment, Faults.** Become: faults on the item, and "to fix" as the queue.

Headings that show a table's name today: Series, Enrolments, Submissions, Variants.

## Open questions for the owner

1. **In place, or an Edit mode?** I recommend in place, as above: it is how calendars work and it
   is one screen. The other way is an "Edit timetable" button that swaps the dated week for the
   weekly pattern. It suits a new term's timetable drawn ahead of time. Do you redraw the
   timetable by term?
2. **"Class type" or "class"?** You say "Bodyweight is a class". The page above could be titled by
   its name and listed as "Classes" in settings, keeping "class type" only where the two meet.
3. **A weekly class moves and people are booked.** Move their bookings and tell them (my
   recommendation), or refuse until the first week nobody is booked?
4. **Bookings and Appointments in the menu.** Drop the Bookings table for a queue? Put
   appointments on the timetable?
5. **A paid workshop:** a one-off class (passes and memberships cover it) or an Event (tickets)?
   The sheet could say which when a price is set.
6. **Coaches also show on Team → Roster** (a class is a shift). Fill gaps in both places with the
   same pick, or only on the timetable?
7. **Who may change the timetable:** owner and admin only, or a head coach too?

## Next

Per the design flow: draw the timetable (1280 and 390), the Add class sheet and the class type's
page from the shared parts, agree them, then write the spec and any ADR. No docs change before
that.
