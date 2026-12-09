# What was considered for each main screen

The owner asked for the recommended option to be drawn without picking each one. Each screen below
says what was considered and why the drawn one was chosen. One choice changes what the product
does and is raised at the end.

## Staff

### The timetable (`staff/timetable.figcraft`)

| Option | What it is |
| --- | --- |
| A (drawn) | The week as six days across, morning above afternoon and evening, one chip for each class with its time, how full it is and its name |
| B | One day at a time as a list, with the class open beside it |
| C | A calendar with hours down the side and classes as blocks |

**Drawn: A.** Staff ask "which classes this week are full or empty": A answers it in one look, and
the day list (B) is what the phone shows. C spends most of the screen on hours with no class.

**Rows are times.** In the afternoon and evening the classes start at 3:30, 4:30, 5:30 and 6:30 pm on every day, so each row is one start time and a day with no class at that time has a gap. A 5:30 pm class is beside every other day's 5:30 pm class. Saturday morning is the exception: its classes start at 8:00, 9:00 and 10:00 am, not 6:00, 9:30 and 10:30 am. Giving each of those six times a row would leave most of the morning blank, so Saturday's three sit in order in the last column and each chip says its time.

### A class (`staff/timetable.figcraft`)

| Option | What it is |
| --- | --- |
| A (drawn) | The class opens beside the timetable: who is booked, then who is waiting, each with their membership |
| B | The class as its own page with tabs for booked, waiting and checked in |

**Drawn: A.** The week stays in view, so moving between classes is one press. A class of 14 fits
one list; tabs would hide the waitlist behind a press.

### Cancelling a place and a class

A question that states the cost before the press: in time or late, what the member loses, who is
told, who gets the place. No option was drawn: the rule is that the cost is said first.

### Today for a role with nothing to list

A coach's Today had an empty navy sidebar: the Today slice has no menu of its own and a coach does not see the business's pages. Considered: list what the coach uses there (their classes, the timetable), or no sidebar. **Drawn: no sidebar**, and the page takes the width. The slices across the top already reach the timetable, so a list would repeat them (U2). The gym shell has the variant `sidebar=none`.

### The top bar on a phone

The bar cut the business's name to "Ghetto Mov…". Considered: the name gives way to a mark, or a button goes. **Drawn: Build goes from the phone bar.** Setting the product up is desk work (U25), and the gym has no mark yet to stand for its name. The owner confirms in GUESSES.md, item 14.

### Check-in on a phone

First drawn as two groups with a full-width "Check in" button under each person. **Drawn now: one list in name order with a tick box at the end of each row.** The row shows the person and their membership, which is all a check-in does, so it acts in place (U30 as amended). The tick is the one mark for "checked in" (U49); the time sits beside the membership. Not chosen: a button per row, which made five buttons in a column and split the class into two lists.

## Member's phone app

### Classes (`member/book-class.figcraft`)

| Option | What it is |
| --- | --- |
| A (drawn) | One list by day, today first; each class says booked, places left, full, or not in the membership |
| B | A strip of days across the top and one day's classes below |
| C | Only the classes the membership covers |

**Drawn: A.** Most bookings are for today or tomorrow, and both are on the first screen. C hides
classes a member could upgrade for, and hides why a class they heard about is missing.

### Booking

A class opens to four facts and one button; booking is one press with undo. No confirm step: the
undo is the way back (U18).

## A choice that changes what the product does

**What a late cancel costs.** The gym's terms say a cancel inside 4 hours gets no refund. The
platform keeps the class counted for a member with a weekly limit and charges no fee. The screens
say that: a member on 2 classes a week loses one; a member without a limit loses nothing. If the
gym wants a fee or a block after repeats, the cancel screens and the platform both change.
