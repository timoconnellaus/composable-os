# The gym product's designs

Designs for the gym product: the staff app in the product's own theme, and the member app and the
gym's website in the gym's brand. The first gym is Ghetto Movement. Its class names, membership
types and prices are real. Every person is made up.

Area 1, bookings, is drawn. Front desk and the door, memberships, and today's training are not.

## Files

| Who | File | What it holds |
| --- | --- | --- |
| Staff | `staff/_shell.figcraft` | The frame of the staff app, desktop and phone. Theme: Gym Light |
| Staff | `staff/timetable.figcraft` | The timetable and a class |
| Member | `member/_shell.figcraft` | The frame of the phone app (component `Gym member app`, property `tab`). Theme: Ghetto Movement Dark |
| Member | `member/book-class.figcraft` | Booking, cancelling and the waitlist on the phone |
| Member | `member/website.figcraft` | The timetable and booking on the gym's website. Theme: Ghetto Movement Light |

Each file's pictures are in the folder beside it, one for each frame.

## Screens

**Staff, `staff/timetable`**

| Screen | Picture |
| --- | --- |
| The week's timetable | [desktop](staff/timetable/timetable-the-week.png) |
| A day on a phone | [phone](staff/timetable/timetable-a-day-phone.png) |
| A class opened: who is booked, who is waiting, when check-in opens | [desktop](staff/timetable/a-class-opened.png), [phone](staff/timetable/a-class-opened-phone.png) |
| Cancel a place, more than 4 hours before | [desktop](staff/timetable/cancel-a-place-in-time.png) |
| Cancel a place, late | [desktop](staff/timetable/cancel-a-place-late.png) |
| A place came free and went to the first on the waitlist | [desktop](staff/timetable/a-place-came-free-with-undo.png) |
| Book someone into a full class | [desktop](staff/timetable/book-someone-into-a-full-class.png) |
| Cancel a class | [desktop](staff/timetable/cancel-a-class.png) |
| Move someone to another class | [desktop](staff/timetable/move-someone-to-another-class.png) |
| Check-in for a class | [phone](staff/timetable/check-in-for-a-class-phone.png) |
| Today for the front desk: every class still to run with when check-in opens, and the ones done | [desktop](staff/timetable/today-front-desk.png) |
| Today for the owner: the classes that are full or nearly empty this week, then today's | [desktop](staff/timetable/today-the-owner.png) |
| Today for a coach: their own classes today and tomorrow | [desktop](staff/timetable/today-a-coach.png) |
| A week with no classes | [desktop](staff/timetable/no-classes-this-week.png), [phone](staff/timetable/no-classes-this-week-phone.png) |

**Member's phone app, `member/book-class`**

| Screen | Picture |
| --- | --- |
| Classes, by day | [phone](member/book-class/classes.png) |
| A class opened, to book | [phone](member/book-class/a-class-opened.png) |
| Class booked, with undo | [390](member/book-class/class-booked-with-undo.png), [320 by 568](member/book-class/class-booked-with-undo-320-by-568.png), [430 by 932](member/book-class/class-booked-with-undo-430-by-932.png) |
| Bookings | [phone](member/book-class/bookings.png) |
| Cancel a booking, more than 4 hours before | [phone](member/book-class/cancel-a-booking-in-time.png) |
| Cancel a booking, late | [phone](member/book-class/cancel-a-booking-late.png) |
| A full class, join the waitlist | [phone](member/book-class/a-full-class-join-the-waitlist.png) |
| On the waitlist, leave it | [phone](member/book-class/on-the-waitlist-leave-it.png) |
| A class the membership does not cover | [phone](member/book-class/a-class-the-membership-does-not-cover.png) |
| A class cancelled by the gym | [phone](member/book-class/a-class-cancelled-by-the-gym.png) |
| A place came free from the waitlist | [phone](member/book-class/a-place-came-free.png) |
| Nothing booked | [phone](member/book-class/nothing-booked.png) |
| No signal | [phone](member/book-class/no-signal.png) |

**The gym's website, `member/website`**

| Screen | Picture |
| --- | --- |
| Timetable | [desktop](member/website/timetable.png), [phone](member/website/timetable-phone.png) |
| A class opened, to book | [desktop](member/website/a-class-opened.png) |
| Class booked, with undo | [desktop](member/website/class-booked-with-undo.png), [phone](member/website/class-booked-with-undo-phone.png) |
| My bookings | [desktop](member/website/my-bookings.png), [phone](member/website/my-bookings-phone.png) |
| Cancel a booking, more than 4 hours before | [desktop](member/website/cancel-a-booking-in-time.png) |
| Cancel a booking, late | [desktop](member/website/cancel-a-booking-late.png), [phone](member/website/cancel-a-booking-late-phone.png) |
| On the waitlist, leave it | [desktop](member/website/on-the-waitlist-leave-it.png) |
| A full class, join the waitlist | [desktop](member/website/a-full-class-join-the-waitlist.png) |

The top of the website is the library's `SiteHeader`, in the client's brand.

## Not drawn yet

- Staff: giving a class back after a late cancel, and the toast after a
  check-in. In "Move someone to another class" the class is drawn in a text field; it should be a
  picker (U27).
- The website: signing in, a class cancelled by the gym, and the other questions at phone width. The
  page behind a question is not dimmed.
- The tab bar of the member app has no picture of its own. Its 320 wide frame is in `member/_shell`.

## The themes

- **Staff: Gym Light and Gym Dark.** Deep navy (`#0b1437`) for the frame of the app and for words.
  Acid lime (`#c4f23a`) fills the main action and marks the open place. Words on lime are navy,
  13.8 to 1. Lime is never words on white (1.3 to 1); links and ticks take navy. Lavender
  (`#b8b5ff`) is the second colour: the dot beside a slice, and as a tint the chosen row and the
  count beside a heading.
- **Member: Ghetto Movement Light and Ghetto Movement Dark.** Black (`#0b0b0b`) and off-white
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
