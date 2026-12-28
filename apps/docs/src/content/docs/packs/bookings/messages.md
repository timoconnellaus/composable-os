---
title: "Bookings: messages"
sidebar:
  label: "Messages"
  order: 5
editUrl: false
---

Routine mail is email about this pack's records that the host sends without a person's approval; an admin can turn each kind off.

## Routine message kinds

| Kind | Label | About | When and to whom | Values it fills |
| --- | --- | --- | --- | --- |
| `oneToOneConfirmation` | One to one confirmations | `appointment` | When a one to one is booked or moved, by the customer, a parent or staff. To the customer and their parents or guardians, with an add-to-calendar file. | `session`, `when`, `coach`, `room`, `video`, `link`, `day`, `time`, `short`, `oldWhen`, `twoLeft` |
| `oneToOneChange` | One to one changes | `appointment` | When staff change who gives a one to one, or its room. To the customer and their parents or guardians, with an updated add-to-calendar file. | `session`, `when`, `coach`, `room`, `video`, `link`, `day`, `time`, `short`, `away` |
| `oneToOneCancellation` | One to one cancellations | `appointment` | When the business cancels a one to one. To the customer and their parents or guardians, saying what they get back, with a file that takes it off their calendar. | `session`, `when`, `coach`, `room`, `video`, `link`, `day`, `time`, `short`, `money`, `free` |
| `oneToOneWeekly` | One to ones every week | `weeklytime` | When a staff member keeps somebody the same time every week, and when it is stopped. To the customer and their parents or guardians. | `session`, `short`, `coach`, `weekday`, `first`, `link` |
| `oneToOneMissed` | One to one weeks not booked | `weeklymiss` | When one week of a time kept every week could not be booked, and why. To the customer and their parents or guardians, once for each week. | `session`, `short`, `coach`, `when`, `link` |
| `oneToOneReminder` | One to one reminders | `appointment` | Before each one to one (24 hours by default). To the customer and their parents or guardians. | `session`, `when`, `coach`, `room`, `video`, `link`, `day`, `time`, `short`, `gear`, `know` |
| `roomConfirmation` | Room booking confirmations | `roombooking` | When a room is booked or moved, by the customer, a parent or staff. To the customer and their parents or guardians, with an add-to-calendar file. | `room`, `when`, `day`, `time`, `link`, `short`, `oldWhen` |
| `roomCancellation` | Room booking cancellations | `roombooking` | When the business cancels a room someone booked. To the customer and their parents or guardians, saying what they get back, with a file that takes it off their calendar. | `room`, `when`, `day`, `time`, `link`, `short`, `money` |
| `confirmation` | Booking confirmations | `booking` | When a booking becomes booked: made by the customer, a parent or staff, a drop-in paid for, moved in from the waitlist, or moved to another class. To the customer and their parents or guardians, with an add-to-calendar file. | `class`, `when`, `room`, `link`, `day`, `time`, `short`, `gear`, `know`, `oldClass`, `oldWhen`, `freeUntil` |
| `placeAsk` | Asked about a place | `booking` | When a place comes free and the next person on the waitlist is asked if they want it, or staff offer it to somebody by hand. To them and their parents or guardians, with until when they can say yes. | `class`, `when`, `room`, `link`, `day`, `time`, `short`, `by`, `byTime` |
| `placeAlert` | Place alerts | `placebell` | When a place opens to anyone in a full class that somebody asked to be told about, without joining its waitlist. To them and their parents or guardians. | `class`, `when`, `room`, `link`, `day`, `time`, `short` |
| `waitingList` | Waitlist news | `booking` | When a place is free to whoever takes it first; when somebody's turn came but they could not be booked, and why; and when somebody asked about a place did not answer in time. To each person waiting and their parents or guardians. | `class`, `when`, `room`, `link`, `day`, `time`, `short`, `by`, `why` |
| `weekly` | Weekly bookings | `repeat` | When a class someone has every week could not be booked for them (with the reason) or put them on the waiting list, when it was moved for one week, when its time has changed for good and they are asked whether to follow it, and when a pack is down to its last two classes. To the customer and their parents or guardians. | `class`, `when`, `day`, `time`, `short`, `weekday`, `why`, `link` |
| `change` | Class changes | `booking` | When staff change a scheduled class's time, day, end or room (a staff member swap is its own kind, below). To everyone booked or waiting and their parents or guardians, with an updated add-to-calendar file for those booked. | `class`, `when`, `room`, `link`, `day`, `time`, `short`, `before`, `ends`, `stays`, `moved`, `notMoved`, `endChanged`, `roomChanged`, `keep` |
| `coachChange` | Staff member changes | `booking` | When somebody else takes a scheduled class, and the business chose to tell people booked (Classes settings). To everyone booked and their parents or guardians. | `class`, `when`, `room`, `link`, `day`, `time`, `short`, `taker` |
| `placeAnswer` | Answers to asking for a place | `ask` | When staff say no to a customer who asked for a place in a class that is asked for first. To the customer and their parents or guardians. A yes is told by Booking confirmations. | `class`, `when`, `room`, `link`, `day`, `time`, `short` |
| `cancellation` | Class cancellations | `booking` | When the business cancels a class (staff, a closure, or a series ended). To everyone whose booking it cancelled and their parents or guardians: the reason, that nothing was used or that a paid drop-in's money goes back once approved, with a file that takes it off their calendar. | `class`, `when`, `room`, `link`, `day`, `time`, `short`, `reason`, `next`, `money` |
| `missed` | Late cancels and no-shows | `booking` | What a late cancel or a no-show cost, once the class has started: a fee, a free one, or, where too many stop people booking ahead, the class it used. To the customer and their parents or guardians. Nothing is sent when the business has set none of these. | `class`, `when`, `fee`, `late`, `noShow`, `free`, `freeOnly`, `used`, `makeUp`, `link` |
| `reminder` | Class reminders | `booking` | Before each scheduled class (3 hours by default: the class type's reminder, else the organisation's). To everyone booked and their parents or guardians, and a visitor who paid for a place staff have not yet confirmed. | `class`, `when`, `room`, `link`, `day`, `time`, `short`, `gear`, `know`, `by`, `early` |
| `placeGiven` | Places given away | `booking` | When somebody has not checked in by the time the business gives places away: their place has gone, and whether it counts as a no-show. To the customer and their parents or guardians. | `class`, `when`, `room`, `link`, `day`, `time`, `short`, `counts` |
| `dropIn` | Drop-in payments and refunds | `order` | When a visitor pays for a class that staff still have to confirm, and when a paid drop-in's refund has been made. About the order: to the address that paid it, never anyone else. | `what`, `link` |
| `feedback` | Feedback after a class | `booking` | A few hours after a customer is ticked as come (3 by default), when a feedback form is chosen in the settings: a short email asking how the class was, with a link to the form that works once and for a week. At most once a month to a customer; a child's goes to their parent or guardian. Customers can stop these emails with one tap. | `class`, `day`, `form` |
| `makeUpEnding` | Make-up classes running out | `makeup` | Three days before the last day of a make-up class nobody has used, with a link to book; and the morning after that day, to say it has ended. | `day`, `link` |

## Journey signals

| Signal | Label | Object | State |
| --- | --- | --- | --- |
| `booked` | Class booked | `booking` |   |
| `attended` | Class attended | `booking` |   |
| `appointmentBooked` | Appointment booked | `appointment` |   |
