---
title: "Bookings: settings"
sidebar:
  label: "Settings"
  order: 6
editUrl: false
---

Settings are typed, edited in Settings → Extensions. They are about the place `bookings` of the menu. A setting that is a person's to change waits for a person when anyone else changes it.

| Setting | Type | Label | Default | Limits | Description |
| --- | --- | --- | --- | --- | --- |
| `opensDays` | `number` | Booking opens (days before) | `7` | min 0; max 56; a person's to change | Customers may book a class this many days before it. At most 56, the timetable's horizon; a class type may open further ahead. |
| `opensMinute` | `number` | Booking opens at (minutes after midnight) |   | min 0; max 1439; a person's to change | The time of day booking opens, by the class's own clock (480 is 8:00 am). Empty: the time the class starts. |
| `payPerClassOpensDays` | `number` | Paying per class: booking opens (days before) |   | min 0; max 56; a person's to change | For customers with no membership or pass. Empty: the same as everyone. A plan or a pass type has its own days, on itself. |
| `closesMinutes` | `number` | Booking closes (minutes before) | `0` | min 0; max 10080; a person's to change | Customers may book until this many minutes before a class (0: until it starts). |
| `payPerClassClosesMinutes` | `number` | Paying per class: booking closes (minutes before) |   | min 0; max 10080; a person's to change | For customers with no membership or pass. Empty: the same as everyone. |
| `mostAtOnce` | `number` | Most classes booked at once |   | min 1; max 100; a person's to change | A customer may hold this many classes not over yet, waitlists included. Empty: no limit. |
| `mostInDay` | `number` | Most classes in a day |   | min 1; max 20; a person's to change | A customer may book this many classes on one day, waitlists included. Empty: no limit. |
| `inRowMinutes` | `number` | Two classes in a row: minutes between |   | min 1; max 720; a person's to change | A customer may not book a class starting within this many minutes of another ending. Empty: two in a row are allowed. |
| `overlapAllowed` | `boolean` | Two classes at the same time | `true` | a person's to change | Whether a customer may book two classes at the same time. |
| `repeatAllowed` | `select` | Customers can repeat a class | `"everyone"` | one of everyone, plans, nobody; a person's to change | Whether a customer can have the same class booked for them every week. For chosen plans: tick Repeat a class on the plan or pass type. Staff can always set one. Turning it off stops new ones; those already set go on until they are stopped. |
| `changeAllowed` | `boolean` | Customers can change to another time | `true` | a person's to change | Whether a customer can move a booking to another time of the same class, for free until a cancel would be late. |
| `repeatPlaces` | `number` | Places kept for repeats |   | min 1; max 1000; a person's to change | The most places in a class that weekly bookings can take before booking opens. Empty: all. |
| `lateMinutes` | `number` | Late cancel from (minutes before) | `60` | min 0; max 10080; a person's to change | A cancel this close to the start is late: it keeps the class it used. |
| `makeUps` | `select` | Make-up classes | `"off"` | one of off, all, chosen; a person's to change | Whether a customer who says in time that they can't come gets a make-up class, in place of the class going back on their membership or pass. |
| `makeUpMinutes` | `number` | Make-ups: said this long before (minutes) | `240` | min 0; max 10080; a person's to change | How long before a class someone must say they can't come (240: 4 hours). |
| `makeUpMost` | `number` | Make-ups: the most | `2` | min 1; max 50; a person's to change | The most one person may have, at once or in a month or a term. Empty: no limit. |
| `makeUpOver` | `select` | Make-ups: the most is | `"at_once"` | one of at_once, month, term; a person's to change | At once: those not used yet. A month, a term: those given in it, used or not. |
| `makeUpUseBy` | `select` | Make-ups: use by | `"next_month"` | one of next_month, term, days, never; a person's to change | The last day to use one. A term's end needs your terms' dates. |
| `makeUpDays` | `number` | Make-ups: days to use one | `30` | min 1; max 730; a person's to change | With a number of days later: how many, from the day of the missed class. |
| `makeUpWithinHours` | `number` | Make-ups: classes open to them (hours before) |   | min 1; max 1344; a person's to change | A class can be booked with a make-up only this many hours before it, when there's room. Empty: as soon as booking opens. |
| `freeClass` | `select` | Free first class | `"off"` | one of off, chosen, all; a person's to change | Whether someone who has never been can book one class free on the website, with no card. |
| `freeClassMost` | `number` | Free first class: places in each class | `2` | min 1; max 100; a person's to change | The most places in one class that go free. Empty: as many as are left. |
| `freeClassWho` | `select` | Free first class: who it is for | `"new"` | one of new, locals; a person's to change | Always people who have never been. People nearby give their postcode. |
| `freeClassPostcodes` | `text` | Free first class: postcodes |   | a person's to change | The postcodes that count as nearby, with commas between them. |
| `nightBeforeMinute` | `number` | Night before: classes starting before (minutes after midnight) |   | min 0; max 1439; a person's to change | Classes starting before this time are free to cancel until a time the night before, in place of so long before. Empty: every class has the time before. |
| `nightCutoffMinute` | `number` | Night before: free until (minutes after midnight) |   | min 0; max 1439; a person's to change | The time the night before (1,260 is 9:00 pm), by the class's own clock. |
| `afterFree` | `select` | Cancelling after that | `"uses"` | one of uses, no; a person's to change | Whether customers may still cancel late, which uses the class, or can't cancel any more. Staff always can. |
| `payPerClassAfterFree` | `select` | Paying per class: cancelling after that |   | one of uses, no; a person's to change | For a class paid for on its own. Empty: the same as everyone. |
| `payPerClassCredit` | `number` | Paying per class: comes back as credit (percent) |   | min 0; max 100; a person's to change | How much of the price of a class paid for on its own comes back as credit after a late cancel. Empty: none. |
| `lateFee` | `number` | Late cancel fee |   | min 0; max 1000; a person's to change | What a late cancel costs on top of the class, on the next payment, in the organisation's currency. Empty: no fee. The law limits this fee: check with a lawyer first. |
| `noShowFee` | `number` | No-show fee |   | min 0; max 1000; a person's to change | What not turning up costs on top of the class, on the next payment, in the organisation's currency. Empty: no fee. The law limits this fee: check with a lawyer first. |
| `feesFor` | `select` | Fees are for | `"everyone"` | one of everyone, memberships; a person's to change | Whether someone who booked with a pass pays a fee too, or only loses the class. |
| `freeMisses` | `number` | Free ones a year |   | min 0; max 50; a person's to change | How many late cancels and no-shows a year cost nothing, the class given back too. Empty: one once there is a fee, else none. |
| `freeMissesEach` | `boolean` | Free ones: late cancels and no-shows apart | `false` | a person's to change | Whether late cancels and no-shows each have that many, or share them. |
| `freeYearStarts` | `select` | Free ones: the year starts | `"jan"` | one of jan, jul, joined; a person's to change |   |
| `missedMost` | `number` | Too many: how many |   | min 1; max 50; a person's to change | This many late cancels and no-shows stops a customer booking ahead for a while. Empty: never. |
| `missedDays` | `number` | Too many: in how many days | `30` | min 1; max 365; a person's to change |   |
| `missedHoldDays` | `number` | Too many: days without booking ahead | `7` | min 1; max 365; a person's to change |   |
| `missedCancels` | `boolean` | Too many: cancel what they have booked | `false` | a person's to change | Whether what they have booked in those days is cancelled too. |
| `missedSameDay` | `boolean` | Too many: a free place on the day | `true` | a person's to change | Whether they may still book a class that starts the same day. |
| `exemptGivesBack` | `boolean` | Give the class back when it doesn't count | `true` | a person's to change | Whether the class comes back when a late cancel isn't their doing: someone else took the place, it came from the waitlist after cancelling closed (with no time of its own to cancel for free), or the class was changed. |
| `promotionMinutes` | `number` | Waitlist stops (minutes before) | `120` | min 0; max 10080; a person's to change | Nobody is moved in from the waitlist after this: a place freed later goes to whoever books first. |
| `waitlistWay` | `select` | When a place comes free, it | `"next"` | one of next, ask, all; a person's to change | Before the waitlist stops. The next person is booked in without being asked; or is asked, and the place is kept for them while they decide; or everyone waiting is told, and the first to say yes has it. |
| `answerMinutes` | `number` | Time to say yes (minutes) | `60` | min 5; max 2880; a person's to change | How long someone asked about a place has to say yes, before the next person is asked. It is never longer than the waitlist itself runs. |
| `askQuietFrom` | `number` | Nobody is asked from (minutes after midnight) | `1260` | min 0; max 1439; a person's to change | From this time of day nobody is asked about a place: it is kept until the quiet hours end, and the time to say yes starts when they are asked. 1,260 is 9:00 pm. The same as the end: people are asked at any hour. |
| `askQuietUntil` | `number` | Nobody is asked until (minutes after midnight) | `420` | min 0; max 1439; a person's to change | When people are asked about places again. 420 is 7:00 am. |
| `waitlistMost` | `number` | Most on the waitlist |   | min 1; max 200; a person's to change | Once this many are waiting for a class, customers cannot join its waitlist. Staff still can add someone. Empty: no limit. |
| `dropFreeMinutes` | `number` | Moved in late: cancel for free for (minutes) |   | min 1; max 1440; a person's to change | Someone who gets a place from the waitlist when cancelling for free is over, or nearly, may still cancel for free for this long, until the class starts. Empty: they have the same time as everyone. |
| `checkInOpensMinutes` | `number` | Check-in opens (minutes before) | `60` | min 0; max 1440; a person's to change | How long before the start people can check in, and a list can be ticked. |
| `checkInClosesMinutes` | `number` | Check-in closes (minutes after the start) |   | min 0; max 1440; a person's to change | How long after the start people can still check themselves in. After it they are sent to the desk. Staff can always tick somebody. Empty: it stays open until the class ends. |
| `giveAwayMinutes` | `number` | Give the place away (minutes before) |   | min 0; max 120; a person's to change | The place of somebody who has not checked in by this long before the start goes to the waitlist by its own rule, and to anyone at the desk. The reminder says so. Never before check-in has been open for 5 minutes. Empty: never. |
| `giveAwayCounts` | `boolean` | Place given away: counts as a no-show | `false` | a person's to change | Whether somebody whose place was given away has used the class and pays a no-show's fee. Otherwise the class goes back on their plan. |
| `smallClassFewer` | `number` | Too few people: fewer than |   | min 0; max 100; a person's to change | A class with fewer people booked than this is called off, or staff are asked. Empty: never. |
| `smallClassMinutes` | `number` | Too few people: looked at (minutes before) | `120` | min 0; max 10080; a person's to change | How long before the start that is looked at. People are told then, never later. |
| `smallClassThen` | `select` | Too few people: then | `"ask"` | one of ask, cancel; a person's to change | Whether the host cancels it by itself, or asks staff on Today. |
| `coachPlaces` | `number` | Places for each staff member |   | min 0; max 500; a person's to change | The most people for each staff member on a class. Another staff member on it adds as many. A class takes no more than its own places, and nobody books one that no staff member gives yet. Empty: only the class's own places count. |
| `staffPlaces` | `number` | Places kept for staff |   | min 0; max 500; a person's to change | Places only staff can book, until they are let go. Empty: none. |
| `staffPlacesMinutes` | `number` | Places kept for staff: let go (minutes before) | `120` | min 0; max 10080; a person's to change | How long before the start places kept for staff are open to everyone. |
| `walkIns` | `boolean` | Walk-ins | `true` | a person's to change | Whether somebody not booked can be added to a class from its list. |
| `stoppedDays` | `number` | Tell staff when someone stops coming (days) |   | min 1; max 365; a person's to change | Somebody with a plan who has not been in for this many days is on Today, once each time they stop. Empty: nobody is told. |
| `dropInPrice` | `number` | Drop-in price |   | min 0; max 100000; a person's to change | What one class costs someone paying for it on the website, in the organisation's currency, unless its class type sets its own. Empty: no drop-ins. |
| `payHoldMinutes` | `number` | Kept while they pay in the app (minutes) | `10` | min 5; max 60; a person's to change | How long a place, a room or a one to one is kept for someone paying for it by card in the app. Not paid by then, it is open to everyone again. |
| `dropInHoldPercent` | `number` | Places held for unpaid drop-ins (percent) | `50` | min 0; max 100; a person's to change | At most this share of a class's places (at least one) may be held at once for visitors who have not paid yet. More are told to try again shortly. |
| `reminderMinutes` | `number` | Reminder (minutes before) | `180` | min 0; max 2880; a person's to change | When customers booked into a class are emailed a reminder, unless its class type sets its own: at most two days (2,880 minutes) before. |
| `remindWhatToBring` | `boolean` | Remind people what to bring | `true` | a person's to change | Reminder emails list the gear someone still needs and what is good to know. Never what they said they have. |
| `placesLeft` | `select` | Places left | `"exact"` | one of exact, low, availability; a person's to change | What customers are told of the places left in a class: how many, how many only when 3 or fewer are left, or only whether it is full. |
| `whosGoing` | `boolean` | Who's going on a class | `true` | a person's to change | A class shows the picture, first name and initial of customers who chose to be on class lists, to people who can book it. Nobody is on one until they turn it on, and a child never is. |
| `timetableFor` | `select` | The timetable is for | `"everyone"` | one of everyone, members; a person's to change | Everyone: visitors to the website read it. Otherwise only signed-in customers do. |
| `onlineOpensMinutes` | `number` | Online link opens (minutes before) | `15` | min 0; max 1440; a person's to change | Whoever is booked is given a class's online link this many minutes before it starts. |
| `tellCoachChange` | `boolean` | Tell people booked when the staff member changes | `false` | a person's to change | When somebody else takes a class, whoever is booked into it is told. The timetable shows it either way. |
| `coachPages` | `select` | Staff member pages | `"on"` | one of on, off; a person's to change | Each staff member has a page customers open: their photo and words, the certificates they chose to show, what they teach and a one to one with them. |
| `coachWords` | `select` | What a staff member writes about themselves | `"straight"` | one of straight, checked; a person's to change | Shown on their page straight away, or once somebody at the business has checked it. |
| `appointmentOpensDays` | `number` | Appointments: booking opens (days before) | `28` | min 0; max 365; a person's to change | Clients may book a one-to-one session this many days ahead. |
| `appointmentClosesMinutes` | `number` | Appointments: booking closes (minutes before) | `720` | min 0; max 10080; a person's to change | Clients may book a session until this many minutes before it (720: 12 hours). |
| `appointmentLateMinutes` | `number` | Appointments: late cancel from (minutes before) | `1440` | min 0; max 10080; a person's to change | A cancel this close to a session's start is late: the session is used, with no fee (1,440: 24 hours). Staff can give it back. |
| `appointmentReminderMinutes` | `number` | Appointments: reminder (minutes before) | `1440` | min 0; max 2880; a person's to change | When someone booked for a one to one is sent a reminder (1,440: 24 hours). At most two days before. |
| `bookingsUrl` | `text` | Where customers see their bookings |   | a person's to change | The page on your site where a signed-in customer sees their bookings (https), linked from every booking email, when it is on your site (Settings → Messages). Empty: the emails say to sign in. |
| `feedbackForm` | `text` | Feedback form (its address) |   | a person's to change | The address of a Forms form answered by personal link (open, published, Who may answer: By personal link) that customers are asked to answer after a class they came to, with a link that works once and for a week; at most once a month each, a child's to their parent or guardian. Empty: nobody is asked. |
| `feedbackMinutes` | `number` | Feedback asked (minutes after the tick) | `180` | min 0; max 2880; a person's to change | How long after a customer is ticked as come the feedback email goes. |
