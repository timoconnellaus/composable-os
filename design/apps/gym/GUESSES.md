# Guesses in the gym designs

## Owner to confirm

1. Memberships are billed weekly: $45, $65, $85 and $99 a week. The platform bills monthly today.
2. The gym sets a notice period to cancel a membership (4 weeks), shown to the member before they confirm.
3. The product has three roles (owner, front desk, coach), each with its own first screen. This gym gives the desk work to its coaches.
4. Designed now though not built: staff booking, moving or cancelling a member's place and cancelling a class; a member leaving a waitlist; check-in at the door; a member pausing their membership; today's training linked to the booked class. Not now: payments at the desk, booking personal training or the recovery room.
5. What the brief lacks (timetable, class sizes, booking window, waitlist and no-show rules) is guessed, and each guess is listed below for the gym.
6. The staff app has slices across the top (Today, Classes, Members, Team) with Classes holding Home, Timetable, Bookings, Appointments, Weekly classes and Class settings. Slices are specified and not built.
7. The member app's tabs are Classes, Bookings, Training and Account.
8. The member app's purple is `#7a3df5`, not the website's `#8c52ff`, so white words on it pass 4.5 to 1.

### Proposed rules, from flaws found in these pictures

None of these is in `docs/ui-rules.md` yet. Each names the flaw, its cause, and the rule proposed.

9. **An icon is checked against its label whenever the label changes.** The staff menu's Timetable carried a wrench. Cause: the gym shell was copied from the trade shell and the labels were changed but the icons were not. U21 covers the same action looking the same; nothing covers an icon that no longer matches its word. Proposed check: a copied shell is drawn once with every menu item listed as icon and label, and each pair is read.
10. **A button reads as a button in every theme.** The member app's second button was a dark grey fill on near-black and read as disabled. Cause: the quiet button had only a surface fill, and in the gym's dark brand the surface is one step from the background. U23 (usable by everyone) covers contrast of words, not of a control against the page. Proposed rule: a button's edge or fill is at least 3 to 1 against what it sits on, in every mode, and a new theme is drawn with each button variant before a screen uses it. A cancelling action uses the destructive button (U11).
11. **A client's app carries the client's face, not only its colour.** The member app and website looked like no gym in particular. Cause: the theme held colours only; the face, weight and case of headings and the corner of buttons were fixed in the components. U43 covers a site; nothing says the same for a client's app. Proposed rule: a brand is colours, heading face, heading case and corner, all theme values, and the client's name is on every screen of its app.
12. **A grid's rows mean one thing.** In the staff week, Tuesday's 3:30 pm class sat beside Monday's 4:30 pm class. Cause: each day was a stack of its own classes, so a row was only a position. No rule covers it. Proposed rule: in a grid of days, a row is one time; where a day has nothing at that time the cell is empty.
13. The headings in the member app and website are drawn in Impact, standing in for the gym's Anton. Anton is not installed on this Mac and FigCraft's font download is turned off, which only the owner turns on. The face is one theme variable (`headingFamily`, `heading-family`): set it to Anton once the font is installed and re-render.

14. The staff top bar had no room for a name of 13 letters ("Dana Whitlock" was cut at the edge). Cause: the bar was drawn only with the owner's short name; U48 covers rows, and the same holds for a bar. In the gym shell the search field is narrower and its keyboard hint is hidden. On a phone the bar cut the business's name ("Ghetto Mov…"). Drawn: the phone bar has no Build button, so the name fits. Is that right, or should the name give way to a mark?

## For the gym to confirm

**The timetable**

1. The week drawn is a guess around what is written down: Longevity at 10:30 am on weekdays, 3:30 pm Tuesday and Friday and 10 am Saturday, and Wednesday's 4:30, 5:30 and 6:30 pm classes. What is the real week?
2. Is there a 6:00 am and a 9:30 am class each weekday, and two on Saturday before Longevity?
3. Does a class hold 14, Handstands and Prehab 10, Longevity 12 and SPT 4?
4. Do all classes run on the one floor, one at a time?
5. Are SPT sessions on the timetable with places, as drawn, or booked like appointments?

**Booking**

6. Can a member book 7 days ahead, up to the start of the class?
7. Is a cancel late from 4 hours before the start, for every class?
8. Does a late cancel cost anything beyond the class counting, and does a member without a limit lose nothing?
9. Is there a no-show rule beyond the class counting?
10. Is there a waitlist today? Should the first person waiting get a freed place without asking, up to 2 hours before the start, and be told by email?
11. Should a member see how many are ahead of them ("2nd on the waitlist")?
12. Does The Athlete cover classes but not SPT or Longevity, and The Mover 2 classes a week?
13. Is a member told by email only, or by text too?

**Staff**

14. When staff cancel a member's place, is the member always told?
15. Who may cancel a class: any coach, or only an owner? Is the reason sent to members word for word?
16. Does check-in open an hour before the class?
17. Do staff need to see each person's membership beside their name on the class list?

## Front desk and the door: what the platform does not do yet

1. **Checking a member in at the door.** No tablet screen, no "At the door" list, no check-in from
   staff (`doorNow`, `checkInHere`, `doorLog` are specified, not built). Every door screen needs them.
2. **Open gym has no attendance record.** The list shows "Open gym" arrivals.
3. **Booking and checking in as one step** ("Book into Handstands and check in"). Two operations today.
4. **A device audience for the tablet.** No pack declares one.
5. **The member's code with no signal.** `me.code` is asked of the host each time, so the screen says
   the code needs signal. A code made on the phone would work without.
6. **The code on the website.** My account has no check-in section.
7. **Scanning a member's code from a staff phone or a desk scanner** (issue #236).
8. **A PIN turned off after 10 wrong tries** tells the member only when they open the PIN screen.

To confirm with the gym: does check-in open an hour before a class; may a member with nothing
booked come in for open gym on The Athlete; who sees the reason someone was sent to the desk.

## Memberships: what the platform does not do yet

1. **Weekly billing.** A plan is billed monthly only.
2. **A notice period.** A cancel takes effect at the period's end; the screens show 4 weeks.
3. **A member pausing their own membership.** Staff only today.
4. **Staff signing someone up from a screen.** The operation exists; no screen.
5. **"Waiting to join"**: a link sent and not yet paid, as a list.
6. **Texting the link to change a card.** The provider's page exists; sending it is not an operation.
7. **A pause that cancels the bookings inside it and says how many.**
8. **Add-ons on a membership** (SPT, recovery suite, open gym) are not drawn: a plan has none.

To confirm with the gym: how long a pause may be (drawn as 1 to 8 weeks); whether notice counts
from the day it is given; whether a member may undo a cancel until the last day; how long someone
with a failed payment may keep coming (drawn as 30 days).

## Training: what the platform does not do yet

1. **A session linked to a booked class.** Sessions know nothing of bookings or the timetable.
2. **A coach opening any client.** Only clients an active assignment names them coach of (stage 83
   decisions 8 and 12 widen it; not built).
3. **Coach screens on a phone.** The platform's app has none; drawn in the staff screens.
4. **Sets kept on the phone with no signal and sent later.**
5. **A get-ready count before a timed set, with sound and buzz** (the gym's own app has it).
6. **"Your heaviest 5", "your longest"** on the finished session: progress has bests; the session
   screen does not say when one is new.
7. **Past class sessions in history.** Not kept today.
8. **Why a session was skipped** ("Sore wrist"): no note on a skip.
9. Not drawn: the wall TV and its remote, chat with a coach, changing one session's plan.

## Programs: what the platform does not do yet

The Programs pack today has programs, an exercise bank, assignment and logged sets. The designs
draw these on top; each is platform work or a pack change, not built.

1. **Phases.** A program's weeks grouped and named (Base, Build, Peak, Test), with aims for each.
2. **An item's kind.** Today an item is an exercise with sets. Drawn: an exercise for each level,
   a progression (a named ladder of steps, with the steps planned for each week), and an
   assessment (what it records, how many tries, who records it).
3. **Assessment results.** A result for each member and assessment, logged by the member in the
   app, entered or corrected by a coach, with who did which.
4. **A member's step on a progression,** moved by the member or a coach, and kept over time.
5. **To check.** A draft that knows what is unfinished (an item with no sets, a name not in the
   exercise bank) and what each would look like to a member if published.
6. **The assistant writing a program.** An operation that makes a whole draft program, and keeps
   the assistant's own words for anything it could not place.
7. **Load as a percentage of a max, tempo and a target RPE** on a set, and a max for each member
   and lift.
8. **Publishing changes to a running program** from a named week, leaving logged sets as they are.
9. **Training type and body area on an exercise,** which every chart here counts by.
10. **The intended balance:** a level (none, light, some, main) for each training type and body
    area, for the gym and for a class type.
11. **Goals.** A member's goal, measured by a progression step, an assessment or a lift, set with a
    coach or by the member.
12. **Coverage, member profiles and the coaches' view** are reports over the above. None exists.
13. **Charts in the product.** The chart parts are designed in the library and not built.
14. **Radar, heat and line charts** (`RadarChart`, `HeatCell`, a line over `BarChart`): designed,
    not built.
15. **Reports the pictures add:** classes and programs that fit a member's goals, a member's step
    changes over time, members' goals against classes a week, results by program, who to develop
    or hire, and the assistant checking a draft against the balance and the class's goals.
16. **Progress photos** (stage 93 step 3a, specified, not built): private photo storage with no
    public address, visibility photo by photo (the member, and the coaches a photo is shared
    with), deletion for good with no Trash, a "photo" kind of assessment result that writes no
    result row, a member's upload, and a coach's camera that sends at once and keeps nothing.
17. **A phone size for the web controls** (`size=touch`, 44 high; `icon-touch` for an icon button):
    in the library, not in the built parts.

Guessed for the pictures: the nine training types and five body areas, the gym's intended shares,
and every number in the charts.

## The brand

- **Ghetto Movement has no picture in the design.** `brand-image` is `none` for it, so its Hero is
  the brand colour. The gym's own photos show real people and were not copied into this repository;
  the owner or the gym chooses one. The default brand's picture is a generated blur, a stand-in.
- A brand value for a picture is new to the platform's theme: today a brand is colours, a face and a
  logo.
- Corners: Ghetto Movement is drawn nearly square (2 to 6). To confirm with the gym.

## Invented for the pictures

Every person's name, the coaches, the counts on each class and the dates people booked are made up.
None is a guess about the product.
