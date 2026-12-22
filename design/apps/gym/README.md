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
| Components | The staff shell (`Gym shell / desktop`, `Gym shell / phone`), the member shell (`Gym member app`), and the parts drawn more than once: `Week timetable`, `Class sheet`, `Classes list`, and the website's timetable and bookings lists at desktop and phone width. Section "Programs parts" holds the few parts only the gym uses for programs: `ProgramLine` and `ProgramLine / phone` (a row of the program list, the bank and the member list), `SessionTitle`, `ProgramPage`, `WeekBox`, `PageBand` and the page bodies. Everything else in the builder is a library part (`design/README.md`, Parts for a document a person builds) |
| Bookings | Three sections, in the order a booking flows: Staff (brand Gym, Light), Member's phone app (brand Ghetto Movement, Dark), Member's website (brand Ghetto Movement, Light). Each screen is a section inside its side |
| Programs | One section, set out in rows: the two layouts the builder was chosen from, the program list, the sheet (the session for a class, one person and online, adding in place, the library panel, a new program), the builder's menus and copy panels and each kind of item, To check, Weeks, Picture, publishing and history, the states, dark, Coverage, Member profiles, Coaches, the exercise bank, then the coach on a phone and the member in the app. A second section, Progress photos, holds the member's and the coach's photo screens. A third, Class builder, holds the class program builder (stage 93 step 21), its parts in the Components page's section Class builder parts. What each is for is in `OPTIONS.md`, Programs |
| Front desk and the door, Memberships, Today's training | Empty: not drawn yet |

The pictures are in `bookings/`, one for each frame, named for the side: `staff-`, `app-`, `website-`.
The program builder's pictures are in `programs/`, named for the frame; progress photos are `programs/progress-photos-*.png`; the class builder's are `programs/class-builder-*.png`.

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

## Front desk and the door

Page "Front desk and the door". The pictures are in `door/`, named for the side: `staff-`, `app-`,
`tablet-`, `website-`, `dark-`. The moment is 5:21 pm on Tue 8 Dec: check-in is open for the 5:30 pm
Handstands. Taking a payment is not drawn.

| Side | Screen | Picture |
| --- | --- | --- |
| Member's phone app | Bookings, check-in open | [picture](door/app-bookings-check-in-open.png) |
| Member's phone app | My code | [picture](door/app-my-code.png) |
| Member's phone app | Checked in | [picture](door/app-checked-in.png) |
| Member's phone app | My code, no signal | [picture](door/app-my-code-no-signal.png) |
| Member's phone app | Account | [picture](door/app-account.png) |
| Member's phone app | Check-in PIN | [picture](door/app-check-in-pin.png) |
| Member's phone app | Check-in PIN, turned off | [picture](door/app-check-in-pin-turned-off.png) |
| Member's phone app | My code · 320 by 568 | [picture](door/app-my-code-320-by-568.png) |
| Member's phone app | My code · 430 by 932 | [picture](door/app-my-code-430-by-932.png) |
| Dark | At the door · dark | [picture](door/dark-at-the-door-dark.png) |
| Dark | At the door · phone · dark | [picture](door/dark-at-the-door-phone-dark.png) |
| Staff | At the door | [picture](door/staff-at-the-door.png) |
| Staff | Someone to see, opened | [picture](door/staff-someone-to-see-opened.png) |
| Staff | Nobody in yet | [picture](door/staff-nobody-in-yet.png) |
| Staff | At the door · phone | [picture](door/staff-at-the-door-phone.png) |
| Staff | Check someone in | [picture](door/staff-check-someone-in.png) |
| Staff | Scan a code | [picture](door/staff-scan-a-code.png) |
| Staff | Scan a code · phone | [picture](door/staff-scan-a-code-phone.png) |
| Staff | Scan, in · phone | [picture](door/staff-scan-in-phone.png) |
| Staff | Scan, not in · phone | [picture](door/staff-scan-not-in-phone.png) |
| Staff | Scan, code not found · phone | [picture](door/staff-scan-code-not-found-phone.png) |
| Staff | Scan, camera off · phone | [picture](door/staff-scan-camera-off-phone.png) |
| Staff | Scan, no signal · phone | [picture](door/staff-scan-no-signal-phone.png) |
| The tablet at the door | Tablet, ready | [picture](door/tablet-ready.png) |
| The tablet at the door | Tablet, in | [picture](door/tablet-in.png) |
| The tablet at the door | Tablet, see the desk | [picture](door/tablet-see-the-desk.png) |
| The tablet at the door | Tablet, name | [picture](door/tablet-name.png) |
| The tablet at the door | Tablet, PIN | [picture](door/tablet-pin.png) |
| The tablet at the door | Tablet, PIN not found | [picture](door/tablet-pin-not-found.png) |
| The tablet at the door | Tablet, name and PIN off | [picture](door/tablet-name-and-pin-off.png) |
| The tablet at the door | Tablet, not working | [picture](door/tablet-not-working.png) |
| Member's website | My code | [picture](door/website-my-code.png) |
| Member's website | My code · phone | [picture](door/website-my-code-phone.png) |

New parts, on the Components page: `CheckInCode`, `PinDots`, `Kiosk` (the tablet's frame, with a
slot) in "Member app parts"; `ScanView` in "Staff parts"; `Website page` (desktop and phone, with a
slot) in "Website parts", which every new website screen uses. The staff menu gains **Door** under
Classes, with the tabs "At the door" and "Scan a code".

## Memberships

Page "Memberships". The pictures are in `memberships/`. Staff reach it from Members, tab
"Memberships"; the member from Account. Every membership is billed weekly, on a Monday.

| Side | Screen | Picture |
| --- | --- | --- |
| Dark | Memberships · dark | [picture](memberships/dark-memberships-dark.png) |
| Dark | Memberships · phone · dark | [picture](memberships/dark-memberships-phone-dark.png) |
| Staff | Memberships | [picture](memberships/staff-memberships.png) |
| Staff | A failed payment, opened | [picture](memberships/staff-a-failed-payment-opened.png) |
| Staff | Sign someone up | [picture](memberships/staff-sign-someone-up.png) |
| Staff | Pause a membership | [picture](memberships/staff-pause-a-membership.png) |
| Staff | Pause, too long | [picture](memberships/staff-pause-too-long.png) |
| Staff | End a membership | [picture](memberships/staff-end-a-membership.png) |
| Staff | Nothing needs you | [picture](memberships/staff-nothing-needs-you.png) |
| Staff | Memberships · phone | [picture](memberships/staff-memberships-phone.png) |
| Staff | A failed payment · phone | [picture](memberships/staff-a-failed-payment-phone.png) |
| Staff | End a membership · phone | [picture](memberships/staff-end-a-membership-phone.png) |
| Member's phone app | My membership | [picture](memberships/app-my-membership.png) |
| Member's phone app | A payment failed | [picture](memberships/app-a-payment-failed.png) |
| Member's phone app | Pause | [picture](memberships/app-pause.png) |
| Member's phone app | Paused | [picture](memberships/app-paused.png) |
| Member's phone app | Cancel membership | [picture](memberships/app-cancel-membership.png) |
| Member's phone app | Leaving | [picture](memberships/app-leaving.png) |
| Member's phone app | No membership | [picture](memberships/app-no-membership.png) |
| Member's phone app | My membership, no signal | [picture](memberships/app-my-membership-no-signal.png) |
| Member's phone app | My membership · 320 by 568 | [picture](memberships/app-my-membership-320-by-568.png) |
| Member's phone app | Cancel membership · 430 by 932 | [picture](memberships/app-cancel-membership-430-by-932.png) |
| Member's website | My membership | [picture](memberships/website-my-membership.png) |
| Member's website | Cancel membership | [picture](memberships/website-cancel-membership.png) |
| Member's website | My membership · phone | [picture](memberships/website-my-membership-phone.png) |
| Member's website | Cancel membership · phone | [picture](memberships/website-cancel-membership-phone.png) |
| Member's website | A payment failed · phone | [picture](memberships/website-a-payment-failed-phone.png) |

## Today's training

Page "Today's training". The pictures are in `training/`. The member trains from the tab Training
in the app; a coach reaches a client's sessions from the person (Members, People) on a phone or a
desk. A booked class and the day's own session are in one list, in time order.

| Side | Screen | Picture |
| --- | --- | --- |
| Member's phone app | Training | [picture](training/app-training.png) |
| Member's phone app | A session | [picture](training/app-a-session.png) |
| Member's phone app | Logging sets | [picture](training/app-logging-sets.png) |
| Member's phone app | Rest timer | [picture](training/app-rest-timer.png) |
| Member's phone app | Change a set | [picture](training/app-change-a-set.png) |
| Member's phone app | A timed set | [picture](training/app-a-timed-set.png) |
| Member's phone app | A timed set, get ready | [picture](training/app-a-timed-set-get-ready.png) |
| Member's phone app | A timed set, running | [picture](training/app-a-timed-set-running.png) |
| Member's phone app | Finishing with sets not done | [picture](training/app-finishing-with-sets-not-done.png) |
| Member's phone app | Session done | [picture](training/app-session-done.png) |
| Member's phone app | A class's session | [picture](training/app-a-class-s-session.png) |
| Member's phone app | History | [picture](training/app-history.png) |
| Member's phone app | A past session | [picture](training/app-a-past-session.png) |
| Member's phone app | Correct a set | [picture](training/app-correct-a-set.png) |
| Member's phone app | Progress | [picture](training/app-progress.png) |
| Member's phone app | One exercise | [picture](training/app-one-exercise.png) |
| Member's phone app | No training yet | [picture](training/app-no-training-yet.png) |
| Member's phone app | Logging, no signal | [picture](training/app-logging-no-signal.png) |
| Member's phone app | A set did not save | [picture](training/app-a-set-did-not-save.png) |
| Member's phone app | Logging sets · 320 by 568 | [picture](training/app-logging-sets-320-by-568.png) |
| Member's phone app | Rest timer · 430 by 932 | [picture](training/app-rest-timer-430-by-932.png) |
| Dark | A client's session · dark | [picture](training/dark-a-client-s-session-dark.png) |
| Dark | A client's session · phone · dark | [picture](training/dark-a-client-s-session-phone-dark.png) |
| Coach | A client's training | [picture](training/coach-a-client-s-training.png) |
| Coach | A client's session | [picture](training/coach-a-client-s-session.png) |
| Coach | Log a set for a client | [picture](training/coach-log-a-set-for-a-client.png) |
| Coach | A client with no program | [picture](training/coach-a-client-with-no-program.png) |
| Coach | A client's training · phone | [picture](training/coach-a-client-s-training-phone.png) |
| Coach | A client's session · phone | [picture](training/coach-a-client-s-session-phone.png) |
| Coach | Log a set for a client · phone | [picture](training/coach-log-a-set-for-a-client-phone.png) |

New part: `TrendLine` (Member app parts), the line on one exercise's progress.

## The brand in the member's app

[two-brands.png](two-brands.png): the four top screens in Ghetto Movement's brand, and the same
frames with Brand set to the default for a made-up gym, Harbour Strength. Nothing differs between
the rows but the Brand mode and the gym's name. Section "Two brands, one set of screens" on the
Bookings page.

- The band under the status bar carries the gym's name on the brand's main colour.
- `Hero` (Member app parts) is the first thing on Classes, Bookings, Training and Account: the next
  class, today's session, the member. `image=none` is the brand colour; `image=picture` is the
  brand's picture. Each instance's `image` is bound to Brand's `brand-image`.
- Section heads take the heading face; corners follow `brand-radius`.
