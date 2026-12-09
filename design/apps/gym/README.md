# The gym product's designs

Designs for the gym product: the staff app in the product's own theme, and the member app and the
gym's website in the gym's brand. The first gym is Ghetto Movement. Its class names, membership
types and prices are real. Every person is made up.

Area 1, bookings, is drawn. Front desk and the door, memberships, and today's training are not.

## Files

One file holds the product: `design/apps/gym.figcraft`. This is a trial of one file for each product
(`design/README.md`, How the design files are laid out).

| Page | What it holds |
| --- | --- |
| Cover | What the file is |
| Components | The staff shell (`Gym shell / desktop`, `Gym shell / phone`), the member shell (`Gym member app`), and the parts drawn more than once: `Week timetable`, `Class sheet`, `Classes list`, and the website's timetable and bookings lists at desktop and phone width. Section "Programs parts" holds the builder's 59 parts, each named for what it is: the map (`MapPane`, `ProgramMap`, `MapWeek`, `MapCell`, `MapKey`, `PhaseLabel`), the sheet (`SessionHead`, `SheetHead`, `ExerciseRow` with `kind`, `SheetCell`, `BlockHead`, `WarmUp`, `QuickAdd`), the bank (`BankPane`, `BankRow`, `BankTableRow`), the week and across-weeks views (`DayColumn`, `DayCard`, `DayLine`, `MatrixRow`, `MatrixCell`), the shorthand (`ShorthandEditor`, `CodeLine`, `ParsedRow`, `FixRow`) and the lists (`ProgramList`, `ProgramRow`). The view switch and the row menu are the library's `ToggleGroup` and `DropdownMenu` |
| Bookings | Three sections, in the order a booking flows: Staff (brand Gym, Light), Member's phone app (brand Ghetto Movement, Dark), Member's website (brand Ghetto Movement, Light). Each screen is a section inside its side |
| Programs | The program builder for staff: section Staff holds its 27 screens (the list, the builder at 1280, 1024, 390 and 320, the exercise bank, versions, assign, the AI draft, the shorthand and its import), section Options holds the three layouts the builder was chosen from (`OPTIONS.md`) |
| Front desk and the door, Memberships, Today's training | Empty: not drawn yet |

The pictures are in `bookings/`, one for each frame, named for the side: `staff-`, `app-`, `website-`.
The program builder's pictures are in `programs/`, named for the frame.

`design/apps/gym-programs.figcraft` is the file the builder was drawn in. Its pages are now in
`gym.figcraft`, and it is to be removed with the older files.

The five older files under `staff/` and `member/` hold the same screens and are to be removed once
the owner has looked at the new file.

## Screens

**Staff**

| Screen | Picture |
| --- | --- |
| The week's timetable | [desktop](bookings/staff-timetable-the-week.png) |
| A day on a phone | [phone](bookings/staff-timetable-a-day-phone.png) |
| A class opened: who is booked, who is waiting, when check-in opens | [desktop](bookings/staff-a-class-opened.png), [phone](bookings/staff-a-class-opened-phone.png) |
| Cancel a place, more than 4 hours before | [desktop](bookings/staff-cancel-a-place-in-time.png) |
| Cancel a place, late | [desktop](bookings/staff-cancel-a-place-late.png) |
| A place came free and went to the first on the waitlist | [desktop](bookings/staff-a-place-came-free-with-undo.png) |
| Book someone into a full class | [desktop](bookings/staff-book-someone-into-a-full-class.png) |
| Cancel a class | [desktop](bookings/staff-cancel-a-class.png) |
| Move someone to another class | [desktop](bookings/staff-move-someone-to-another-class.png) |
| Check-in for a class, a register to tick | [phone](bookings/staff-check-in-for-a-class-phone.png) |
| Today for the front desk: every class still to run with when check-in opens, and the ones done | [desktop](bookings/staff-today-front-desk.png) |
| Today for the owner: the classes that are full or nearly empty this week, then today's | [desktop](bookings/staff-today-the-owner.png) |
| Today for a coach: their own classes today and tomorrow | [desktop](bookings/staff-today-a-coach.png) |
| A week with no classes | [desktop](bookings/staff-no-classes-this-week.png), [phone](bookings/staff-no-classes-this-week-phone.png) |

**Member's phone app**

| Screen | Picture |
| --- | --- |
| Classes, by day | [phone](bookings/app-classes.png) |
| A class opened, to book | [phone](bookings/app-a-class-opened.png) |
| Class booked, with undo | [390](bookings/app-class-booked-with-undo.png), [320 by 568](bookings/app-class-booked-with-undo-320-by-568.png), [430 by 932](bookings/app-class-booked-with-undo-430-by-932.png) |
| Bookings | [phone](bookings/app-bookings.png) |
| Cancel a booking, more than 4 hours before | [phone](bookings/app-cancel-a-booking-in-time.png) |
| Cancel a booking, late | [phone](bookings/app-cancel-a-booking-late.png) |
| A full class, join the waitlist | [phone](bookings/app-a-full-class-join-the-waitlist.png) |
| On the waitlist, leave it | [phone](bookings/app-on-the-waitlist-leave-it.png) |
| A class the membership does not cover | [phone](bookings/app-a-class-the-membership-does-not-cover.png) |
| A class cancelled by the gym | [phone](bookings/app-a-class-cancelled-by-the-gym.png) |
| A place came free from the waitlist | [phone](bookings/app-a-place-came-free.png) |
| Nothing booked | [phone](bookings/app-nothing-booked.png) |
| No signal | [phone](bookings/app-no-signal.png) |

**The gym's website**

| Screen | Picture |
| --- | --- |
| Timetable | [desktop](bookings/website-timetable.png), [phone](bookings/website-timetable-phone.png) |
| A class opened, to book | [desktop](bookings/website-a-class-opened.png) |
| Class booked, with undo | [desktop](bookings/website-class-booked-with-undo.png), [phone](bookings/website-class-booked-with-undo-phone.png) |
| My bookings | [desktop](bookings/website-my-bookings.png), [phone](bookings/website-my-bookings-phone.png) |
| Cancel a booking, more than 4 hours before | [desktop](bookings/website-cancel-a-booking-in-time.png) |
| Cancel a booking, late | [desktop](bookings/website-cancel-a-booking-late.png), [phone](bookings/website-cancel-a-booking-late-phone.png) |
| On the waitlist, leave it | [desktop](bookings/website-on-the-waitlist-leave-it.png) |
| A class cancelled by the gym | [desktop](bookings/website-a-class-cancelled-by-the-gym.png) |
| A full class, join the waitlist | [desktop](bookings/website-a-full-class-join-the-waitlist.png) |

The top of the website is the library's `SiteHeader`, in the client's brand.

## Not drawn yet

- Staff: giving a class back after a late cancel, and the toast after a
  check-in.
- The website: signing in, and the other questions at phone width.
- The tab bar of the member app has no picture of its own. Its 320 wide frame is on the Components page.

## The themes

- **Staff: the Gym brand, light and dark.** Deep navy (`#0b1437`) for the frame of the app and for words.
  Acid lime (`#c4f23a`) fills the main action and marks the open place. Words on lime are navy,
  13.8 to 1. Lime is never words on white (1.3 to 1); links and ticks take navy. Lavender
  (`#b8b5ff`) is the second colour: the dot beside a slice, and as a tint the chosen row and the
  count beside a heading.
- **Member: the Ghetto Movement brand, light and dark.** Black (`#0b0b0b`) and off-white
  (`#f5f4f0`), with purple under the main action. The purple is `#7a3df5`, the gym's own darker
  purple, with white words at 5.5 to 1. The website's `#8c52ff` reaches 4.4 to 1 under white, short
  of 4.5. The phone app is drawn dark, as the gym's app is today.
- A second gym's brand is another pair of modes beside these. No member screen draws a colour by
  hand.

A theme also sets the face, weight and case of a title and the corner of a button (`heading-family`,
`heading-weight`, `heading-case`, `button-radius` on the web; `headingFamily`, `headingWeight`,
`headingCase`, `buttonRadius` on the phone). The staff theme has heavy capitals and pill buttons.
Ghetto Movement has condensed capitals and a corner of 4. Its headings are drawn in Impact until
Anton is installed (GUESSES.md, 13).

## The week in the pictures

It is Tuesday 8 December 2026, 2:10 pm. The week is Mon 7 to Sat 12 Dec: 34 classes, 9 done.

- **Places:** a class has 14, Handstands and Prehab 10, Longevity (60+) 12, SPT 4.
- **Coaches:** Tess Walker, Kai Mercer, and Rosa Delgado for Longevity. The owner at the desk is Mel
  Tanner, and the person at the front desk is Dana Whitlock.
- **The member with the phone** is Nina Kowalski, on The Athlete ($65 a week, classes without limit,
  no SPT, no Longevity).
- **Handstands, today 5:30 pm:** 8 of 10 booked, Nina among them. A cancel after 1:30 pm is late.
- **Lift & Build, today 6:30 pm:** 9 of 14 booked, 5 places left. Nina books it on the phone.
- **Bodyweight, Wed 9 Dec 5:30 pm:** 14 of 14 booked. Priya Raman is 1st on the waitlist and Nina
  2nd. When staff cancel Kirra Thompson's place, Priya gets it and Nina is 1st.
- **Bodyweight, Thu 10 Dec 6:00 am:** 10 of 14 booked. Nina booked it today at 2:06 pm.

## Words

Class, booking, place, waitlist, late cancel, no-show, check-in, membership. SPT is the gym's word
for a semi-private session. A place is "booked" or "cancelled"; a class is "full"; a person is
"1st on the waitlist".
