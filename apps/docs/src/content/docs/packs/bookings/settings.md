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
| `promotionMinutes` | `number` | Waitlist stops (minutes before) | `120` | min 0; max 10080; a person's to change | Nobody is moved in from the waitlist after this: a place freed later goes to whoever books first. |
| `dropInPrice` | `number` | Drop-in price |   | min 0; max 100000; a person's to change | What one class costs someone paying for it on the website, in the organisation's currency, unless its class type sets its own. Empty: no drop-ins. |
| `dropInHoldPercent` | `number` | Places held for unpaid drop-ins (percent) | `50` | min 0; max 100; a person's to change | At most this share of a class's places (at least one) may be held at once for visitors who have not paid yet. More are told to try again shortly. |
| `reminderMinutes` | `number` | Reminder (minutes before) | `180` | min 0; max 2880; a person's to change | When customers booked into a class are emailed a reminder, unless its class type sets its own: at most two days (2,880 minutes) before. |
| `placesLeft` | `select` | Places left | `"exact"` | one of exact, low, availability; a person's to change | What customers are told of the places left in a class: how many, how many only when 3 or fewer are left, or only whether it is full. |
| `timetableFor` | `select` | The timetable is for | `"everyone"` | one of everyone, members; a person's to change | Everyone: visitors to the website read it. Otherwise only signed-in customers do. |
| `onlineOpensMinutes` | `number` | Online link opens (minutes before) | `15` | min 0; max 1440; a person's to change | Whoever is booked is given a class's online link this many minutes before it starts. |
| `tellCoachChange` | `boolean` | Tell people booked when the staff member changes | `false` | a person's to change | When somebody else takes a class, whoever is booked into it is told. The timetable shows it either way. |
| `appointmentOpensDays` | `number` | Appointments: booking opens (days before) | `28` | min 0; max 365; a person's to change | Clients may book a one-to-one session this many days ahead. |
| `appointmentClosesMinutes` | `number` | Appointments: booking closes (minutes before) | `720` | min 0; max 10080; a person's to change | Clients may book a session until this many minutes before it (720: 12 hours). |
| `appointmentLateMinutes` | `number` | Appointments: late cancel from (minutes before) | `1440` | min 0; max 10080; a person's to change | A cancel this close to a session's start is late: the session is used, with no fee (1,440: 24 hours). Staff can give it back. |
| `appointmentReminderMinutes` | `number` | Appointments: reminder (minutes before) | `1440` | min 0; max 2880; a person's to change | When someone booked for a one to one is sent a reminder (1,440: 24 hours). At most two days before. |
| `bookingsUrl` | `text` | Where customers see their bookings |   | a person's to change | The page on your site where a signed-in customer sees their bookings (https), linked from every booking email, when it is on your site (Settings → Messages). Empty: the emails say to sign in. |
| `feedbackForm` | `text` | Feedback form (its address) |   | a person's to change | The address of a Forms form answered by personal link (open, published, Who may answer: By personal link) that customers are asked to answer after a class they came to, with a link that works once and for a week; at most once a month each, a child's to their parent or guardian. Empty: nobody is asked. |
| `feedbackMinutes` | `number` | Feedback asked (minutes after the tick) | `180` | min 0; max 2880; a person's to change | How long after a customer is ticked as come the feedback email goes. |
