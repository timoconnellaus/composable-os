---
title: "Bookings: screens"
sidebar:
  label: "Screens"
  order: 4
editUrl: false
---

Screens a shipped pack declares are built into the admin and shown to whoever could call every tool in `opens`. A screen suggests the place of the menu it goes in by a key packs share, and a record screen names the tab of the record page it is a section of. Blocks are the pack's screens for client apps, copied with `cos add`.

## Staff screens

| Screen | Label | Block | Suggested place | Opens | On a record |
| --- | --- | --- | --- | --- | --- |
| `timetable` | Timetable | [bookings-staff-timetable](/reference/blocks/bookings-staff-timetable/) (`StaffTimetable`) | `bookings`, 5 | [day](/packs/bookings/tools/#day) |   |
| `desk` | Front desk | [bookings-desk](/reference/blocks/bookings-desk/) (`FrontDesk`) | `bookings`, 10 | [findPeople](/packs/bookings/tools/#findpeople), [bookFor](/packs/bookings/tools/#bookfor) |   |
| `classList` | Class list | [bookings-class-list](/reference/blocks/bookings-class-list/) (`TodayClassList`) | `bookings`, 20 | [roster](/packs/bookings/tools/#roster), [markAttended](/packs/bookings/tools/#markattended) | `bookings.class`, tab `bookings` |
| `toSort` | Missed and late | [bookings-misses](/reference/blocks/bookings-misses/) (`BookingsToSort`) | `bookings`, 22 | [missed](/packs/bookings/tools/#missed), [letOff](/packs/bookings/tools/#letoff) |   |
| `personMisses` | Missed and late | [bookings-misses](/reference/blocks/bookings-misses/) (`PersonMisses`) |   | [missed](/packs/bookings/tools/#missed), [letOff](/packs/bookings/tools/#letoff) | `person`, tab `bookings` |
| `classWeekly` | Every week | [bookings-weekly](/reference/blocks/bookings-weekly/) (`ClassWeekly`) |   | [repeatsFor](/packs/bookings/tools/#repeatsfor), [repeatSetFor](/packs/bookings/tools/#repeatsetfor), [repeatStopFor](/packs/bookings/tools/#repeatstopfor) | `bookings.class`, tab `bookings` |
| `personWeekly` | Every week | [bookings-weekly](/reference/blocks/bookings-weekly/) (`PersonWeekly`) |   | [repeatsFor](/packs/bookings/tools/#repeatsfor), [repeatStopFor](/packs/bookings/tools/#repeatstopfor) | `person`, tab `bookings` |
| `today` | Today's classes | [bookings-today](/reference/blocks/bookings-today/) (`TodayClasses`) |   | [day](/packs/bookings/tools/#day) |   |
| `asks` | Asked for a place | [bookings-today](/reference/blocks/bookings-today/) (`TodayAsks`) |   | [placeAsks](/packs/bookings/tools/#placeasks), [answerPlace](/packs/bookings/tools/#answerplace) |   |
| `small` | Too few booked | [bookings-today](/reference/blocks/bookings-today/) (`TodaySmallClasses`) |   | [smallClasses](/packs/bookings/tools/#smallclasses), [keepClass](/packs/bookings/tools/#keepclass), [cancelClass](/packs/bookings/tools/#cancelclass) |   |
| `stopped` | Stopped coming | [bookings-today](/reference/blocks/bookings-today/) (`TodayStoppedComing`) |   | [stoppedComing](/packs/bookings/tools/#stoppedcoming), [stoppedDone](/packs/bookings/tools/#stoppeddone) |   |
| `oneToOnes` | My one to ones | [bookings-coach-day](/reference/blocks/bookings-coach-day/) (`CoachDay`) | `bookings`, 25 | [coachOneToOnes](/packs/bookings/tools/#coachonetoones), [coachMark](/packs/bookings/tools/#coachmark), [coachWeeklyTimes](/packs/bookings/tools/#coachweeklytimes), [coachReviews](/packs/bookings/tools/#coachreviews) |   |
| `todayReviews` | Reviews due | [bookings-coach-day](/reference/blocks/bookings-coach-day/) (`TodayReviews`) |   | [coachReviews](/packs/bookings/tools/#coachreviews), [coachMark](/packs/bookings/tools/#coachmark) |   |
| `todayCover` | To cover | [bookings-cover](/reference/blocks/bookings-cover/) (`TodayCover`) |   | [coverNeeded](/packs/bookings/tools/#coverneeded), [coverSave](/packs/bookings/tools/#coversave) |   |
| `cover` | Cover a staff member | [bookings-cover](/reference/blocks/bookings-cover/) (`CoverACoach`) | `bookings`, 24 | [coverNeeded](/packs/bookings/tools/#coverneeded), [coverBookings](/packs/bookings/tools/#coverbookings), [coverSave](/packs/bookings/tools/#coversave) |   |
| `coachAsks` | Asked about a staff member | [bookings-coach-asks](/reference/blocks/bookings-coach-asks/) (`TodayCoachAsks`) |   | [coachAsks](/packs/bookings/tools/#coachasks), [answerCoachAsk](/packs/bookings/tools/#answercoachask) |   |
| `personCoach` | One to ones | [bookings-coach-asks](/reference/blocks/bookings-coach-asks/) (`PersonCoach`) |   | [personCoach](/packs/bookings/tools/#personcoach), [personCoachSave](/packs/bookings/tools/#personcoachsave), [weeklyTimesFor](/packs/bookings/tools/#weeklytimesfor), [weeklyTimeStop](/packs/bookings/tools/#weeklytimestop) | `person`, tab `bookings` |
| `myPage` | My page | [bookings-coach-words](/reference/blocks/bookings-coach-words/) (`MyCoachPage`) | `bookings`, 26 | [myCoachPage](/packs/bookings/tools/#mycoachpage), [myCoachPageSave](/packs/bookings/tools/#mycoachpagesave) |   |
| `coachWords` | Their page | [bookings-coach-words](/reference/blocks/bookings-coach-words/) (`CoachWords`) |   | [coachWords](/packs/bookings/tools/#coachwords), [coachWordsCheck](/packs/bookings/tools/#coachwordscheck) | `bookings.staffmember`, tab `overview` |
| `oneToOneSetup` | One to ones | [bookings-one-to-one-setup](/reference/blocks/bookings-one-to-one-setup/) (`OneToOneSetup`) | `bookings`, 60 | [oneToOneSetup](/packs/bookings/tools/#onetoonesetup), [oneToOneSave](/packs/bookings/tools/#onetoonesave) |   |
| `bringSetup` | House rules and gear | [bookings-bring-setup](/reference/blocks/bookings-bring-setup/) (`BringSetup`) | `bookings`, 65 | [bringSetup](/packs/bookings/tools/#bringsetup), [houseRulesSave](/packs/bookings/tools/#houserulessave), [bringSave](/packs/bookings/tools/#bringsave) |   |
| `settings` | Class settings | [bookings-settings](/reference/blocks/bookings-settings/) (`ClassSettings`) |   |  writes `bookings.classtype` |   |
| `classTypeRules` | Its own rules | [bookings-settings](/reference/blocks/bookings-settings/) (`ClassTypeRules`) |   |  writes `bookings.classtype` | `bookings.classtype`, tab `overview` |
| `roomDay` | Rooms | [bookings-room-day](/reference/blocks/bookings-room-day/) (`RoomDay`) | `bookings`, 15 | [roomDay](/packs/bookings/tools/#roomday), [roomFor](/packs/bookings/tools/#roomfor) |   |
| `personMakeUps` | Make-up classes | [bookings-make-ups](/reference/blocks/bookings-make-ups/) (`PersonMakeUps`) |   | [makeUpsFor](/packs/bookings/tools/#makeupsfor), [makeUpGive](/packs/bookings/tools/#makeupgive) | `person`, tab `bookings` |
| `roomSetup` | Room settings | [bookings-room-setup](/reference/blocks/bookings-room-setup/) (`RoomSetup`) | `bookings`, 65 | [roomSetup](/packs/bookings/tools/#roomsetup), [roomSave](/packs/bookings/tools/#roomsave) |   |

## Blocks

Each drawn with dummy data.

### bookings-bring-setup

Web. House rules and gear, set up by staff: the rules and where each shows, the things people need, and what each class, one to one and room asks for. [The block](/reference/blocks/bookings-bring-setup/).

<img class="cos-screen" src="/screens/bookings-bring-setup.png" alt="bookings-bring-setup, drawn with dummy data" width="1280" height="1352" loading="lazy" decoding="async" />

### bookings-check-in-code

Web. The member's check-in code on the gym's website, for a member at the door without the app: a QR code that changes every 30 seconds. [The block](/reference/blocks/bookings-check-in-code/).

<img class="cos-screen" src="/screens/bookings-check-in-code.png" alt="bookings-check-in-code, drawn with dummy data" width="720" height="507" loading="lazy" decoding="async" />

### bookings-class-list

Web. A class's list, for its coach and the desk (stage 31a step 7; stage 96 step 7): who is booked and who waits (and who was asked about a place, and what they said), drawn by the generated ClassListView. [The block](/reference/blocks/bookings-class-list/).

<img class="cos-screen" src="/screens/bookings-class-list.png" alt="bookings-class-list, drawn with dummy data" width="390" height="1302" loading="lazy" decoding="async" />

### bookings-coach-asks

Web. What people asked about their coach (stage 174, ADR 2344), answered Yes or No on Today by whoever manages the coaches. [The block](/reference/blocks/bookings-coach-asks/).

<img class="cos-screen" src="/screens/bookings-coach-asks.png" alt="bookings-coach-asks, drawn with dummy data" width="900" height="221" loading="lazy" decoding="async" />

### bookings-coach-day

Web. A coach's own one to ones today, on their phone. [The block](/reference/blocks/bookings-coach-day/).

<img class="cos-screen" src="/screens/bookings-coach-day.png" alt="bookings-coach-day, drawn with dummy data" width="720" height="687" loading="lazy" decoding="async" />

### bookings-coach-words

Web. A coach's own page, as they keep it (stage 186): what it says about them, and whether what they wrote shows yet. [The block](/reference/blocks/bookings-coach-words/).

<img class="cos-screen" src="/screens/bookings-coach-words.png" alt="bookings-coach-words, drawn with dummy data" width="720" height="378" loading="lazy" decoding="async" />

### bookings-coaches

Web. The coaches of a business on its website: everyone with a page, and each one's page. [The block](/reference/blocks/bookings-coaches/).

<img class="cos-screen" src="/screens/bookings-coaches.png" alt="bookings-coaches, drawn with dummy data" width="720" height="942" loading="lazy" decoding="async" />

### bookings-cover

Web. Covering a coach who is away (stage 174, ADR 2346): who is away with people booked, then each booking with a coach who is free then and gives it. [The block](/reference/blocks/bookings-cover/).

<img class="cos-screen" src="/screens/bookings-cover.png" alt="bookings-cover, drawn with dummy data" width="1000" height="560" loading="lazy" decoding="async" />

### bookings-desk

Web. The form that books someone into one class (stage 31a): a member on file, or someone new. [The block](/reference/blocks/bookings-desk/).

<img class="cos-screen" src="/screens/bookings-desk.png" alt="bookings-desk, drawn with dummy data" width="720" height="782" loading="lazy" decoding="async" />

### bookings-drop-in

Web. Paying for one class on a gym's site (stage 31a step 8, a drop-in): the week's classes for a visitor, each with "Pay for this class". [The block](/reference/blocks/bookings-drop-in/).

<img class="cos-screen" src="/screens/bookings-drop-in.png" alt="bookings-drop-in, drawn with dummy data" width="720" height="700" loading="lazy" decoding="async" />

### bookings-free-class

Web. A free first class on a business's site (stage 187, ADR 2470): somebody who has never been picks a class, says who they are, and is booked. [The block](/reference/blocks/bookings-free-class/).

<img class="cos-screen" src="/screens/bookings-free-class.png" alt="bookings-free-class, drawn with dummy data" width="720" height="694" loading="lazy" decoding="async" />

### bookings-house-rules

Web. The house rules on a gym's own site, for anyone to read (stage 179): the ones for everywhere, then each room's and each class's under its name. [The block](/reference/blocks/bookings-house-rules/).

<img class="cos-screen" src="/screens/bookings-house-rules.png" alt="bookings-house-rules, drawn with dummy data" width="640" height="330" loading="lazy" decoding="async" />

### bookings-make-ups

Web. A person's make-up classes, for the desk (stage 182), on their page beside what they have every week: each with its last day, what it can be used for and what it is in place of; add one, or take one off, with a reason. [The block](/reference/blocks/bookings-make-ups/).

<img class="cos-screen" src="/screens/bookings-make-ups.png" alt="bookings-make-ups, drawn with dummy data" width="720" height="316" loading="lazy" decoding="async" />

### bookings-misses

Web. Missed and late (stage 164; the mock-up .kim/mockups/gym/classes, `sort` and `sort-off`): the late cancels and no-shows of the last days with what each cost, and "Let off". [The block](/reference/blocks/bookings-misses/).

<img class="cos-screen" src="/screens/bookings-misses.png" alt="bookings-misses, drawn with dummy data" width="1100" height="487" loading="lazy" decoding="async" />

### bookings-native-calendar

Native. The Calendar tab of a gym's phone app (stage 142): the shared calendar (native-calendar), with class bookings opened on their own page. [The block](/reference/blocks/bookings-native-calendar/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-calendar.png" alt="bookings-native-calendar, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-check-in

Native. The member's code to check in at the door (stage 96 step 9), opened from Account in the gym's app: the code to scan, its digits to type instead, and the way to the check-in PIN. [The block](/reference/blocks/bookings-native-check-in/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-check-in.png" alt="bookings-native-check-in, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-class-list

Native. The coach's class list in the gym's app (stage 31a step 9, decision 10): today's classes, and for the one picked, who is booked, ticked, not come and waiting, with a button to tick each name, untick it, or mark them as not come. [The block](/reference/blocks/bookings-native-class-list/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-class-list.png" alt="bookings-native-class-list, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-coaches

Native. The coaches of a gym on its phone app: a row on Home that opens the list of them, and each one's page, which a class and a one to one open too. [The block](/reference/blocks/bookings-native-coaches/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-coaches.png" alt="bookings-native-coaches, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-make-ups

Native. "You have 2 make-ups. [The block](/reference/blocks/bookings-native-make-ups/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-make-ups.png" alt="bookings-native-make-ups, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-member-app

Native. A gym's phone app for its members: the five tabs a member gets on the shared app shell (native-app): Home, Book, Calendar, Training and Account (ADR 2010, the owner's drawings in .kim/mockups/gym/five-tabs/; its screens under the tabs follow .kim/mockups/gym/members-app-two-themes/the-members-app.html). [The block](/reference/blocks/bookings-native-member-app/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-member-app.png" alt="bookings-native-member-app, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-one-to-ones

Native. One to ones on a gym's phone app: what a member can book, under Book. [The block](/reference/blocks/bookings-native-one-to-ones/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-one-to-ones.png" alt="bookings-native-one-to-ones, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-parts

Native. Which adult is coming with a child (stage 167, ADR 2270; agreed mock-ups: .kim/mockups/gym/classes/, "who-ava", and .kim/mockups/gym/plans/member.html, "Who is staying with Ava?"), and the business's own words to tick, for the mobile app: the whole phone, when the host refused a booking for want of one. [The block](/reference/blocks/bookings-native-parts/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-parts.png" alt="bookings-native-parts, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-rooms

Native. The rooms a member can book on a gym's phone app: a sauna, a recovery room, a court. [The block](/reference/blocks/bookings-native-rooms/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-rooms.png" alt="bookings-native-rooms, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-timetable

Native. Saying yes or no to a place that came free (stage 165), from its page on the phone: the two buttons and what a press does. [The block](/reference/blocks/bookings-native-timetable/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-timetable.png" alt="bookings-native-timetable, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-one-to-one-parts

Web. What the pages of a one to one are built from, for a member on the website and for staff: a page with its way back, one choice of a few as tiles, one of a list as rows, and a day's start times. [The block](/reference/blocks/bookings-one-to-one-parts/).

<img class="cos-screen" src="/screens/bookings-one-to-one-parts.png" alt="bookings-one-to-one-parts, drawn with dummy data" width="480" height="1212" loading="lazy" decoding="async" />

### bookings-one-to-one-setup

Web. One to ones, set up by staff under Class settings: each one there is, and whether customers can book it. [The block](/reference/blocks/bookings-one-to-one-setup/).

<img class="cos-screen" src="/screens/bookings-one-to-one-setup.png" alt="bookings-one-to-one-setup, drawn with dummy data" width="1280" height="290" loading="lazy" decoding="async" />

### bookings-one-to-ones

Web. One to ones on a business's website, for a signed-in member: what can be booked, then their own coming up. [The block](/reference/blocks/bookings-one-to-ones/).

<img class="cos-screen" src="/screens/bookings-one-to-ones.png" alt="bookings-one-to-ones, drawn with dummy data" width="720" height="798" loading="lazy" decoding="async" />

### bookings-parts

Web. Which adult is coming with a child (stage 167, ADR 2270; agreed mock-up: .kim/mockups/gym/classes/, "who-ava"), and the business's own words to tick, on the website: shown when the host refused a booking for want of one. [The block](/reference/blocks/bookings-parts/).

<img class="cos-screen" src="/screens/bookings-parts.png" alt="bookings-parts, drawn with dummy data" width="1024" height="1758" loading="lazy" decoding="async" />

### bookings-room-day

Web. One day of the rooms at the desk: every room side by side on an hour scale, or one of them, with who has it, the classes in it and the times it is kept for something else. [The block](/reference/blocks/bookings-room-day/).

<img class="cos-screen" src="/screens/bookings-room-day.png" alt="bookings-room-day, drawn with dummy data" width="1280" height="808" loading="lazy" decoding="async" />

### bookings-room-setup

Web. Rooms, set up by staff under Class settings: each room there is, what it is for, when it is open and how much it is booked. [The block](/reference/blocks/bookings-room-setup/).

<img class="cos-screen" src="/screens/bookings-room-setup.png" alt="bookings-room-setup, drawn with dummy data" width="1180" height="446" loading="lazy" decoding="async" />

### bookings-rooms

Web. The rooms a member can book on a business's website, then their own bookings coming up. [The block](/reference/blocks/bookings-rooms/).

<img class="cos-screen" src="/screens/bookings-rooms.png" alt="bookings-rooms, drawn with dummy data" width="720" height="577" loading="lazy" decoding="async" />

### bookings-screen-classes

Web. Today's classes on a wall screen (stage 83 step 5; decision 17): from the booking system's timetable as last loaded from a file (`x.bookings.screenClasses`), not this pack's classes. [The block](/reference/blocks/bookings-screen-classes/).

<img class="cos-screen" src="/screens/bookings-screen-classes.png" alt="bookings-screen-classes, drawn with dummy data" width="1248" height="723" loading="lazy" decoding="async" />

### bookings-settings

Web. What cancelling late and not turning up cost, as sentences (stage 164, ADRs 2240 to 2242; the mock-up .kim/mockups/gym/classes, `set`, `set-fee` and `set-stop`). [The block](/reference/blocks/bookings-settings/).

<img class="cos-screen" src="/screens/bookings-settings.png" alt="bookings-settings, drawn with dummy data" width="1100" height="3411" loading="lazy" decoding="async" />

### bookings-staff-timetable

Web. The small card beside a class pressed on the desk's week (the owner, 2026-12-17): what is changed most, who coaches that date, without leaving the week. [The block](/reference/blocks/bookings-staff-timetable/).

<img class="cos-screen" src="/screens/bookings-staff-timetable.png" alt="bookings-staff-timetable, drawn with dummy data" width="1280" height="808" loading="lazy" decoding="async" />

### bookings-timetable

Web. The timetable for a gym's site (stage 31a; drawn by TimetableView, stage 96 step 8): the week's classes, and for a signed-in member a Book or Cancel button on each. [The block](/reference/blocks/bookings-timetable/).

<img class="cos-screen" src="/screens/bookings-timetable.png" alt="bookings-timetable, drawn with dummy data" width="1280" height="998" loading="lazy" decoding="async" />

### bookings-today

Web. Today's classes on the Today page, still to run and done, for the front desk or the owner. [The block](/reference/blocks/bookings-today/).

<img class="cos-screen" src="/screens/bookings-today.png" alt="bookings-today, drawn with dummy data" width="1024" height="819" loading="lazy" decoding="async" />

### bookings-weekly

Web. Who has a class every week, for the desk (stage 166): on a class's page, the people booked into it each week in the order the host books them, with a way to add someone; on a person's page, what they have every week. [The block](/reference/blocks/bookings-weekly/).

<img class="cos-screen" src="/screens/bookings-weekly.png" alt="bookings-weekly, drawn with dummy data" width="720" height="432" loading="lazy" decoding="async" />
