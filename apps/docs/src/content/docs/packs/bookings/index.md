---
title: "Bookings"
description: "A gym's or studio's timetable and the bookings members make on it, with places, waitlists, spending a membership's uses, attendance and drop-ins; one to ones and rooms, which members or staff book."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

A gym's or studio's timetable and the bookings members make on it, with places, waitlists, spending a membership's uses, attendance and drop-ins; one to ones and rooms, which members or staff book.


## What it is for

Bookings runs a gym's or studio's classes from the host. Staff set a weekly timetable once and the
host makes each week's classes from it, with their coach, room and places. Members see the
timetable on the business's site and in its app, book a class with their membership or pass,
cancel it, and join a waitlist when it is full. Parents book their children. A visitor pays for a
single class on the web. Coaches see the day's classes and tick who came. The business's rules
(how far ahead a class may be booked, when booking closes, when a cancel is late, which class
types only staff book) hold for everyone: members, staff, the assistant and any API call.

It also runs one-to-one sessions (appointments): the business's kinds of session (a 60-minute
personal training session, a first assessment, a massage), booked by staff for a client or by the
member themselves on the phone app or the website, with one of its coaches, paid from a pass or
membership that covers sessions or at the desk. A coach is never booked into a session over a class, a duty
or another session, and a private room is never taken twice.

And it lets members book a room for themselves (a sauna, a recovery room, a studio, a court), whole or
by the place, for so long and so many people, inside the room's hours and its own limits. Their
membership's plan includes it, or they pay its price: at the business, or by card in the phone app.

It requires no other pack: its class types are its own. It spends the uses that
[Memberships](/packs/memberships/) holds, when that pack is installed. The Programs pack, a gym's
training, requires Bookings and assigns its class programs to Bookings' class types.

## Concepts

- **Stream** (`bookings.stream`): a group of classes with a name, a colour and an icon (Mobility,
  Strength). A class type is in one stream or none, and anyone who reads the timetable reads a
  class's stream with it, unless its class type is booked by staff only: the public and members
  do not read that class type, but for a member booked into it.
- **Label** (`bookings.label`): the business's own word on a class (Beginner, Silent, Women only),
  on a class type or on one date of it. Members filter the timetable by labels. None ship with the
  pack, and a label stops nobody booking.
- **Class type** (`bookings.classtype`): a kind of class (Strength, Yoga, Kids), with its name,
  order and colour, and its own rules when they differ from the organisation's: how many days
  ahead it opens, when booking closes, when a cancel is late, when the waitlist stops, when the
  reminder goes, whether only staff book it, a drop-in price, the set-up and pack-down
  minutes counted in its coach's pay, the ages it is for (6 to 12, 16 and over; nobody is
  left out until some are set), and the levels or skills people need first. It may also want an adult
  with somebody under an age, hold a line of the business's own words to tick before booking, and
  say whether people can come to watch. It may also be booked free by somebody on their first visit.
- **Free first class**: one class a person books on the website before they have ever been, with no payment
  and no account (`bookings-free-class`). The business switches it on, picks the class types, says how many
  places of one class go free and may keep it for locals. The host decides who has had theirs: the same
  email, mobile, or name with date of birth is the same person. One cancelled in time gives it back.
- **Series** (`bookings.series`): a class type on chosen weekdays at a local time, with its coach,
  room and places. The host makes its classes ahead of time. "New weekly class" asks the days and
  times as rows, one per time with its own days, and makes a series for each row: a class at 6 am
  and 6 pm is two. A member reads a weekly class's identity alone, and the weekly class of a class
  they booked: never its coach, places, times or room. Programs' session number on it is theirs to
  read too, so their class's session is answered from it.
- **Class** (`bookings.class`): one dated class, made by a series or by hand. It has places, a
  coach and a room. Its times, zone, class type, coach's shift and room are the scheduled
  archetype's, as an appointment's and a job's visit are. One class can have its own labels, a note
  members read, a place it moves to in wet weather, and whoever usually takes it, so a stand-in
  shows as "Sam for Mia".
- **An online class**: a class type, or one class, is here, here or online, or online only, with a
  link. A booking to join online takes no place in the room. Its person is given the link from some
  minutes before the start until the class ends (`joinLink`), and nobody else is given it at all.
- **Booking** (`bookings.booking`): one Person's place in one class. Its state says where it is:
  booked, waiting, held while paying, cancelled, cancelled late, attended, no-show, moved and the
  rest.
- **Weekly booking** (`bookings.repeat`): one Person's class at one weekday and local time every week,
  with an optional first and last day, the weeks they skip, and whether to join the waitlist. The
  host books each week from it. It is active, asking (its class moved to another time) or ended.
- **Make-up class** (`bookings.makeup`): one class to use in place of one its person said in time they
  could not come to. Theirs alone, for the class types it names, until its last day.
- **Term** (`bookings.term`): a first and a last day, for make-ups that can be used until a term ends.
- **Ask for a place** (`bookings.ask`): one person asking for a place in one class of a class type
  nobody books themselves ("Ask first"). It holds no place and spends nothing. Staff say yes or no.
- **Closure** (`bookings.closure`): dates on which a series makes no classes, at the locations it
  names or, naming none, at every one.
- **Location**: with more than one, each room, class, weekly class and appointment is at one, and a
  class's room is at the same one. The class rules, the ages, the drop-in price and the price of a
  service may differ at a location, and a service may not be offered at one. A business with one
  location never sees any of it.
- **Room** and **coach** (`bookings.room`, `bookings.staffmember`): where a class is and who coaches it.
  A coach is a staff account with a coach profile.
- **The coach role** (`bookings.staffmember`): a staff role that sees the whole timetable and every
  class's list, books someone in (someone on file or a walk-in), finds anyone by name with what they
  hold and their bookings, and ticks names on today's classes only; no cancelling, moving or money.
  Programs and Rostering give parts of the same role (the same key, `staffmember`): with them installed,
  a coach also sees the clients they coach and their own shifts, and an admin gives one Coach.
- **A coach's page**: what members and visitors read about one coach: photo, a few words, what they
  teach, the certificates they chose to show, their next classes and booking a one to one. The coach
  writes the words; the business sets the photo and the name, and can have the words checked first.
- **Gear** (`bookings.gear`): a thing people need for a class, a one to one or a room, such as grip
  socks: a must-have or nice to have, which they can borrow, free or at a price. With the Shop pack
  they can buy one, and with Memberships it can be free with some plans.
- **Good to know** (`goodToKnow`): short lines on a class type, a one to one or a room, some with a
  time ("Arrive 10 minutes early").
- **House rule** (`bookings.houserule`): one line people keep to, everywhere, in one room or on one
  class type. Anyone may read them.
- **Service** (`bookings.service`): a kind of one-to-one session: its length, a buffer before and
  after, the rooms it may use in order, the step its start times keep, and its own booking rules
  when they differ from the business's. Who gives it is a qualification (Rostering's), not a list
  on the service. Members book it only once a person has opened it to them (`bookable`); until then it
  is the desk's. It may allow paying at the business (`payThere`) and be held by video.
- **Length** (`bookings.servicelength`): another length a service may be booked for, with its price and
  how many sessions of a pass it uses. The service's own length is the first.
- **Extra** (`bookings.serviceextra`): what one coach costs on top of the price. Only what is paid in
  money: a pass pays for the session whoever gives it.
- **Appointment** (`bookings.appointment`): one booked session: a client, a coach, a service, a
  start and an end, and the room it takes. Its state is booked, cancelled, cancelled late, moved,
  attended, no-show, excused (a late cancel or no-show given back) or cancelled by the business.
  It takes the scheduled archetype with its own states, each one of the archetype's three: held
  while paying, not paid yet and booked are scheduled, attended and no-show done, the rest
  cancelled.
  Staff book one from its list with "Book an appointment", which calls `bookAppointment`: the
  coach and room must be free, and it spends a session of what the client holds unless they paid
  at the desk.

- **What a room says of being booked**: off until a person opens it to members (`bookable`). Whole or by
  the place, the most people, its photo and words, when it is open, minutes between starts and kept free
  after, how far ahead, the most one person has in a day and a week, two in a row or not, until when a
  booking is free to change, its ages, what somebody needs first, an adult with a child, and words to
  tick.
- **Room length** and **room price** (`bookings.roomlength`, `bookings.roomprice`): the minutes a room is
  booked for, with a price for members, for everyone else and for each extra person; and another price for
  starts on some days between two times. Where two cover a start, the lower is charged.
- **Room booking** (`bookings.roombooking`): a room one person has for a time: who for, how many, what paid
  and what is owed. Booked, held while paying (with the time it is held until), cancelled, moved, or
  cancelled by the business.
- **Blocked time** (`bookings.roomblock`): a time staff keep a room for something else.

## How the pieces fit

Every rule is the host's, declared on the pack's objects as behaviours; the pack's tools compose
the host's operations and add no rules of their own.

- A series declares [`recurring`](/reference/behaviours/#recurring): the host makes its classes in
  local time across clock changes, never on a closure's dates, and never over what staff changed
  by hand on one class.
- A class declares [`capacity`](/reference/behaviours/#capacity) and a booking declares
  [`claims`](/reference/behaviours/#claims): a booking holds a place by its state, and the
  database refuses a booking past the places, for every writer. A full class has a waitlist, whose
  places are given, offered to the next person or open to the first yes, as the business or the class
  type chooses. A class also keeps places back: those past what its coaches can take, and those only
  staff give out until a set time.
- Before a class the host makes two moves by itself where the business asked for them, at the time
  people were told and never later: a place nobody checked in to is given away, and a class with too
  few people is cancelled.
- A booking declares [`unique`](/reference/behaviours/#unique) (one live booking per Person per
  class) and [`allowance`](/reference/behaviours/#allowance): entering `booked` spends a use of the
  Person's membership or pass, and an in-time cancel gives it back.
- A weekly booking declares [`repeats`](/reference/behaviours/#repeats): the host makes each week's
  booking a little before booking opens for that person, in the order the weekly bookings were set,
  by the same rules as their own press. A week it cannot book is written on the record with the
  reason, and tried again the next week. When nothing they hold covers it they are emailed once,
  not every week.
- The booking windows and staff-only class types are time windows on the booking's
  [`states`](/reference/behaviours/#states), read from the class type or, when it is empty, the
  business's setting.
- A booking declares [`agreements`](/reference/behaviours/#agreements): when the business has
  attached a document (a waiver, a health form) to the booking point, nobody books without having
  agreed to it. See [Agreements](/capabilities/agreements/).
- Class types and services declare [`ages`](/reference/behaviours/#ages), and a booking and an
  appointment are checked against them ([`agesOf`](/reference/behaviours/#agesof)): the age counts
  on the class's own day, whoever books, onto the waitlist and off it too. Someone with no date of
  birth is asked for it once. A person on the staff may let one person past ("Book anyway"), which
  the booking keeps with the reason; the assistant cannot.
- Under an age the business, the class type or the room sets, an adult comes too (stage 167). The booking
  keeps who (`adult`, or `adultName` for somebody not on file), and the host counts how many children
  each adult brings. Where the adult needs a place, the host makes it in the same batch as the child's
  (`withChild`) and gives it back with the last child's. That adult is asked what a booking of their own
  would be, their gear included (`adultGear`), and a late cancel of the two is one, with one fee.
- Class types, services and rooms declare [`needs`](/reference/behaviours/#needs): a level or higher, or a
  skill, that people have first. The host asks it right after the ages, for everyone who books and off
  the waitlist too. The refusal says what is needed and has a button to where people get it. The
  class's page says it before anyone presses Book. A booking made stays when a skill runs out, and the
  class's list shows staff who is without it.
- A class type that is asked for first is booked by staff. A member's ask is refused for what would refuse
  a booking: on hold, their age, what the class needs, booking closed. Yes books them through `bookFor`, so
  nothing the desk is asked about is skipped.
- A booking and an appointment declare
  [`personRules`](/reference/behaviours/#personrules): the host refuses someone who is on hold, or
  whom staff limited to other class types or hours, with one sentence wherever they are booked. The
  front desk, a move and the waitlist show staff the same sentence in orange, and "Book anyway" books
  them with a reason kept on the booking. Class lists say "On hold" beside a name, never why. A
  waiter on hold when a place comes free is passed over and stays on the list.
- A booking declares [`cancelRule`](/reference/behaviours/#cancelrule): until when a cancel is free, and
  what a late cancel and a no-show cost. The host works out the cost, shows it before the person confirms,
  and settles it once. See [Late cancels and no-shows](/capabilities/late-cancels/).
- A class declares [`staffed`](/reference/behaviours/#staffed) (its coach's shift, shared with
  [Rostering](/packs/rostering/)) and [`occupies`](/reference/behaviours/#occupies) (a room that
  takes one class at a time is never double booked).
- A booking declares [`gives`](/reference/behaviours/#gives): the online link, answered by the host
  to the person booked and between two times.
- Class types, services and rooms declare [`bring`](/reference/behaviours/#bring), gear declares
  [`gear`](/reference/behaviours/#gear), and a booking and an appointment declare
  [`bringOf`](/reference/behaviours/#bringof). The host asks how somebody has each thing, works out
  the price from the gear, the shop and their plan, writes both on the booking, and refuses a
  member's booking while a must-have is not said. "I have some" is always enough. Staff are not
  refused: the class list says who is still to ask. A class joined online needs nothing.
- A setting with `says` can be stated in the business's own words: `{free cancel time}` in a house
  rule, a good to know line or a paper people sign is that setting's number, or the class type's own.
- Which classes the public reads is on the class: scheduled and cancelled ones, but not to visitors
  when its class type is left off the website or the business keeps its timetable for members. The
  host holds it for every read, not only the timetable's.
- Drop-ins use [`sellable`](/reference/behaviours/#sellable): the booking is held while its order
  is unpaid and booked when the payment is verified. An appointment and a room booking do the same when
  they are paid for in the phone app, for the business's own minutes (`payHoldMinutes`, 10 to start). All
  three are used in person, except a class booked to join online and an appointment by video.
- An appointment declares [`staffed`](/reference/behaviours/#staffed) too, with the service's
  buffer in its coach's time and a coach with a staff account required; the roster and the
  calendar feed show it as its service, never the client. It
  [`occupies`](/reference/behaviours/#occupies) its room (with the buffer), which the host chooses
  when staff name none: the first of the service's rooms free then. It spends a use of a pass or
  membership that pays for sessions and covers its service ([`allowance`](/reference/behaviours/#allowance)),
  unless booked paid at the desk. A cancel from "late from" (24 hours before unless the service
  says otherwise) is late and keeps the session, with no fee, as a no-show does; only a person
  excuses either, giving it back. 30 minutes after it ends the host marks one nobody marked as
  attended. Its client, and a child's parent or guardian, read what, when, where, with whom and how it
  stands, never the staff's note; the service's title is among it, so name a service in words its client
  may see.
- A booking and an appointment are entries in the customer's own calendar and in the private link their
  phone's calendar app can follow (`calendarEntry`).
- Messages are automations that email members through the `email-send` gatekeeper on what the
  host did, as [routine mail](/packs/bookings/messages/) an admin can turn off. A member's reply
  goes to the reply address an admin sets on Settings → Your business → Messages, if one is set.
- **Feedback after a class** is routine mail too (`feedback`, a follow-up a member can stop with
  one tap): a few hours after a member is ticked as come (`feedbackMinutes`, 3 hours by default),
  when a Forms form answered by personal link is chosen (`feedbackForm`, its address), the host
  emails a personal link to it, made for the booking's Person about that booking, good for a week. The host sends it at most
  once a month to a member, never to a child's own address (their parents or guardians get it),
  and never to someone who stopped follow-ups; the same link is the member's Needs your attention
  item, and the answer is tied to the booking. It needs the Forms pack, the business's site and
  Bookings' routine email turned on: an email with a personal link is never sent for approval.

**What a business's rules read** (stage 82, ADR 1020). Booking a class and attending one are
journey signals (`booked`, `attended`): the host keeps the last time each person had each, in the
write's batch. Attending is counted as well: each tick adds one to the person's visits for the
class's day (whenever the coach ticks it, or an import records it), and a tick taken back (or a class the gym cancels after it was ticked) takes one
off. From these the pack offers its measures: days since last visit (since they started, for
someone who never came), visits in the last days or weeks a rule says, their usual visits a week,
days since last booking, and whether they hold a place in a class in the next days.

**In the admin's menu** the pack names no section of its own (ADR 1000). Its lists (classes, series,
bookings, appointments) and its screens (Front desk, Class list) suggest the place `bookings`, and
its settings and set-up lists (class types, rooms, coaches, closures, services) are about the same
place. Where they sit is the client's preset's (the gym's Classes), each place a few tabs over the routes that exist; with no preset, the menu has one place per suggested key. Its settings and set-up lists are edited in Settings → Your business, under the same place.

**On a record page** the pack adds sections to tabs packs share (ADR 1000, U26): a person's
bookings and appointments are sections of their `bookings` tab (beside Ticketing's tickets), and a
class's Class list screen leads that class's `bookings` tab, above its list of bookings. A series'
classes and a service's appointments are tabs of their own (`classes`, `appointments`).

**On Today** the pack's Today's classes screen (`bookings-today`, stage 96) leads the page for
whoever may read the day: today's classes still to run and done, each with its coach and how many
are booked, from the day view. It is placed in no menu: the screen says it leads Today
(`onToday`, ADR 1410) and the host puts it there.

## Main flows

1. **Set the timetable.** Staff make a series for each regular class; the host makes its classes
   ahead, at least as far as the longest booking window any class type sets.
2. **Find a class.** A member picks a day, or filters by class, coach, part of the day or label
   (`timetable`). The filter is of every class in the two weeks. A cancelled class stays on the list,
   crossed out, with what the business wrote for members and the next one of its kind.
3. **Book.** A member books from the timetable (`book`) within the class type's window. The host
   holds a place and spends a use; a member with nothing to spend is refused. Staff book a member
   or a walk-in (`bookFor`), optionally paid at the desk, which spends no use.
4. **Wait for a place.** In a full class, a member joins the waitlist, spending nothing. When a
   place is given back before the cut-off, the host moves the first waiter in and spends their use,
   or passes them over when nothing they hold can pay. The business may choose to have the next
   person asked instead, with a time to say yes and quiet hours, or everyone told and the first yes
   booked (`answerFreePlace`). A member who does not want to wait can ask to be told when a place opens
   (`tellMeIfPlaceOpens`). Staff put someone first (`moveUpWaitlist`) or offer them a place
   (`offerPlace`).
5. **Cancel.** A member's cancel (`cancel`) is resolved by the host's clock to cancelled (use given
   back) or cancelled late; asked without `confirm`, it says first what a late one costs: the class, a fee
   on the next payment, or one of the year's free ones. Where the business lets nobody cancel after that,
   it is refused. The email with what it came to follows the class.
   Where the business gives make-ups for the class type, saying so in time gives one in place of the class
   going back or staying used, unless the class would last longer than the make-up; the preview says that beside
   any fee, for everyone the cancel is for, and why there is none (too late, or as many as one person may have).
6. **Book it every week.** On a booked class a member turns on every week (`repeatSet`), or books the
   next dates at once (`bookDates`, up to ten). They read theirs (`repeats`), skip a week or put it back
   (`repeatSkip`), and stop it, keeping or cancelling what is booked (`repeatStop`). When the class
   moves to another time they are asked first (`repeatFollow`). Staff read who has a class every week
   (`repeatsFor`), set one (`repeatSetFor`) and stop one (`repeatStopFor`).
7. **Change to another time.** While a cancel is still free, a member sees the other times of the same
   class with a place (`changeOptions`) and changes in one step (`change`). A full class changes nothing.
   What paid for the old booking pays for the new.
8. **Book for a child.** A parent with a family link books their child (`me.family`, `book`). A
   class for some ages goes by the child's age, not the parent's. Where the child needs an adult with them,
   `book` says who can come and is sent again with one; `withAdult` asks beforehand, and `setAdult`
   changes who comes. Cancelling an adult's own place asks about the child's first.
9. **Drop in.** A visitor, or a member with nothing to spend, pays for one class on the web
   (`buy`); a paid drop-in cancelled in time, or by the business, owes the money back, which a
   person approves.
10. **Take attendance.** From when check-in opens (an hour before the class to begin with), a coach
   ticks who came (`day`, `roster`, `markAttended`, `markAll`), adds a walk-in (`bookFor` with
   `walkIn`), sorts people into groups (`setGroup`) and lets somebody back in whose place was given
   away (`letBackIn`). A tick made with no signal is sent later with its own time. After the class, the host makes the bookings still booked no-shows,
   only when someone was ticked. Late cancels and no-shows are listed (`missed`) for the desk, which can
   let someone off with a reason (`letOff`): the fee, the class and the count go back.
11. **Move or cancel.** Staff move a booking to another class (`move`) in one batch, or cancel a
   class (`cancelClass`, a person's act or a person's approval of an assistant's request), which
   cancels its bookings and gives their uses back. They write what members read about it apart from
   the reason kept for staff.
12. **Book a session for a client.** Staff book an appointment (`bookAppointment`) with a coach,
   or with whichever qualified coach is free then; the host refuses a clash and says what it was
   made with (the coach away, not qualified, outside their open hours, the client busy). Staff
   move it (`moveAppointment`, the session moving with it), cancel it (`cancelAppointment`, in time
   or late by the clock), mark it attended or a no-show (`markAppointment`), excuse a late cancel
   or no-show (`excuseAppointment`, a person only), give it to another coach
   (`reassignAppointment`), or cancel it for the business (`cancelAppointmentByUs`, a person's
   act); the coaches' day (`staffMemberDay`) lists each coach's classes, appointments and duties.
13. **Book your own.** A member sees what is open to them (`oneToOnes`), the free times over the next
   days (`oneToOneTimes`), and what would pay and until when a cancel is free (`oneToOneCheck`), then
   books (`bookOneToOne`), for themselves or a linked child. Two people pressing for one time: one
   gets it, the other is told and shown what is left. They read theirs and their children's
   (`myOneToOnes`), move one while it is free (`moveOneToOne`), and cancel it (`cancelOneToOne`), told
   first whether it uses the session.
14. **A coach's day.** A coach sees their own one to ones for the day (`coachOneToOnes`,
   `coachOneToOne`), marks one done or a no-show (`coachMark`) and books the same client's next
   (`coachTimes`, `coachBookNext`). Another coach's is answered as not there.
   They keep a client the same time every week (`coachHoldWeekly`, `coachStopWeekly`) and see who is
   due a review (`coachReviews`).
15. **Cover a coach.** A manager sees who is away with people booked (`coverNeeded`, `coverBookings`),
   each booking with who is free then and gives it, and hands them over (`coverSave`). Each client is
   told once and may cancel for free.
16. **Set one up.** The One to ones screen reads and saves it whole (`oneToOneSetup`, `oneToOneSave`,
   a person only), and says why nobody can book it yet: nobody gives it, or they have no hours set.
17. **Say what to bring.** Staff write the house rules and the gear, and what each class type, one to
   one and room needs, on one screen (`bringSetup`, `houseRulesSave`, `gearSave`, `bringSave`). A
   page asks the host what somebody needs (`whatToBring`) and sends their answers with the booking;
   they change them until it starts (`changeGear`). What they borrow or buy is paid with a drop-in,
   or at the desk (`gearPaid`). A class booked every week asks once and keeps the
   answer: something bought is bought with the first week, something borrowed is owed each week. The class list says "3 to borrow, 1 to buy", and the reminder says
   what this person still needs and what is good to know.
18. **Book a room.** A member sees the rooms open to them (`rooms`), the free times with the price of each
   (`roomTimes`), what pays and until when it can be changed (`roomCheck`), then books (`bookRoom`), for
   themselves or a linked child. They read theirs (`myRooms`), move one (`moveRoom`) or cancel it
   (`cancelRoom`) while it is free to change; after that neither, and they are told they can still come.
19. **The rooms at the desk.** Staff see a day of the rooms (`roomDay`), pick a time for someone
   (`roomSlots`) and book it (`roomFor`), told first what it passes; move, cancel or mark one paid
   (`roomMoveFor`, `roomCancelFor`, `roomPaid`). Blocking a time (`roomBlock`, `roomUnblock`) shows who is in
   the way, and cancels them only when asked again.
20. **Pay by card in the phone app.** `book`, `bookOneToOne` and `bookRoom` take `payNow`: the place is
   held and the answer has the order to pay (stage 171). The app opens the payment page or charges the
   card the member already has there, and the booking is booked once the payment is verified. Going back
   gives the place up; one not paid for in time goes back by itself. The desk does not mark, move or cancel
   a room while it is being paid for, and cancelling one paid by card leaves its refund for a person to
   approve. The website does not offer this for a
   room or a one to one yet.
21. **Set a room up.** Rooms in the settings reads and saves a room whole (`roomSetup`, `roomSave`, a person
   only). With Memberships installed, the plans that include it are set there too.
22. **Use a make-up.** A member sees how many they and their children have and the last day (`makeUps`), and
   the classes that take one (`makeUpClasses`), and books with it (`book` with `holderId`). When several
   things they hold can pay, they see which will and may pick another (`payWith`). Staff add one or take one
   off, with a reason (`makeUpGive`, `makeUpTakeOff`, `makeUpsFor`).
23. **Read about a coach.** Anybody opens the list of coaches (`coaches`) or one coach's page
   (`coachPage`), from a class, a one to one or the site, while `coachPages` is on. A coach reads and
   changes their own words (`myCoachPage`, `myCoachPageSave`), which show straight away, or wait when
   `coachWords` is "checked": somebody else on the staff then reads them (`coachWords`) and shows or drops
   them (`coachWordsCheck`).
24. **Tell people.** The host emails confirmations, waitlist news, changes, cancellations, a
   reminder before the class with an add-to-calendar file, and drop-in refunds; staff are told of
   a class whose list was not taken. An unused make-up is told of 3 days before its last day, and the day after.
25. **Ask for feedback.** Choose a Forms form in the settings; members ticked as come are asked
   by email (`feedbackAfterClass`) and in the app, and answer once by their personal link.

## What is built

Stage 31a's steps 3 to 9, as the code has them:

- the pack's objects, the timetable read and booking and cancelling within the windows;
- spending and giving back a membership's or pass's uses, and the waitlist with promotion;
- the family link (booking for a child);
- attendance, the coach role, no-shows, moving a booking and cancelling a class;
- drop-ins paid on the web, and their refunds through approval;
- the messages, the reminder with its calendar file, the dashboard, and the web and native
  blocks; the front desk and class list as staff screens in the admin, and today's classes on Today;
- the class as its coach's shift (stage 45) and the room it occupies (stage 49);
- a section of the member's My account (stage 48): the timetable with their bookings and a linked
  child's, shown once they or the child have a booking, where a parent books and cancels for the
  child; the blocks read who they act for from the host's `me.family` (the `family` tool stays
  for the API);
- appointments booked by staff (stage 49's step 5): services, appointments and their states,
  paying from a pass or at the desk, late cancels and no-shows with no fee, excusing, moving,
  reassigning and the coaches' day, under `bookings:desk` or the grantable
  `bookings:appointments`;
- one to ones members book themselves (stage 152): more than one length, longer ones using more
  sessions, paying at the business where it is allowed, the phone, website and My account screens, a
  coach's own day, the set-up screen, and the confirmation, change and reminder emails, each with a
  calendar file and also a text where the business turns texts on;
- a free first class for visitors (stage 187): the website page, its settings, the confirmation, and the
  email a day after they come, with the plans; and an assessment that is marked as done when somebody comes to the
  one to one that gives it;
- extras for one to ones (stage 174): what a cancel costs in up to three steps, a session for two, the same
  time every week, a stand-in for a coach who is away, a free session when the business cancels late,
  "Your coach" and asking for a different one, a review every few weeks, a video link from 15 minutes
  before, and a coach whose clients pay them directly;
- a page about each coach (stage 186), in the app and on the website, with My page for the coach and
  "Their page" on the coach's record; the certificates on it are Rostering's, by name only;
- a class every week and changing to another time (stage 166): on the phone's class page, calendar and
  booking page, in the website's My bookings, in Class settings, and under "Every week" on a class and a
  person for the desk (`bookings-weekly`), with the Weekly bookings emails;
- an adult with a child (stage 167): who is coming, asked on the phone, the website and at the desk; who
  came with whom on the class lists and in the member's calendar; the rule on a class type and a room;
  and the business's own words to tick;
- make-up classes (stage 182): the rules in Class settings and on a class type, the member's own on the phone's
  Home and the website's My bookings, a person's on their page for staff, and the messages before one ends;
- rooms members book (stage 158): whole or by the place, prices by length and time of day, plans that
  include one, the phone, website and My account screens, the desk's day of rooms with blocked times, the
  set-up screen, and the booked and cancelled emails;
- the member's Calendar tab (stage 142): everything booked for them and their children, by any pack, with
  a class booking's own page to change or cancel it (`bookings-native-calendar`);
- feedback after a class by a personal link to a Forms form (stage 29's step 5);
- the member's check-in code and PIN in the gym's app (stage 96 step 9, the `bookings-native-check-in`
  block): the code from the host's `me.code`, asked for again as it changes, with the next class
  today, and the 4-digit PIN for the tablet at the door, set with `me.pin.set`; the same code on
  the gym's website (the `bookings-check-in-code` block), its QR drawn by the site;
- the member's phone app with its five tabs (stage 141, the `bookings-native-member-app` block):
  Home (the next booking, then the news), Book (the timetable), Calendar (the member's bookings),
  Training and Account. The app fills Training, the news and whatever other packs add, by slots;
- today's classes on a wall screen (stage 83's step 5): the `bookings.classes` view, read from
  the booking system's timetable as last loaded from its file, with each class's times, name and
  coach's first name.
- streams (stage 102): the staff timetable's Classes view lists each stream with its classes and
  their weekly times (`streams`); `classAdd` adds a class in a stream with a weekly class for each
  of its times, and `classTimes` changes a class's times from a date. Whoever sets classes up has
  the week on an hour scale: a class is dragged to another day or time or made longer
  (`classMove`, this week or every week), the gym is closed for a day or more and opened again
  (`closeGym`, `openGym`), and each asks first with the classes and bookings it moves or cancels.
  A member's bookings and the timetable say the stream a class is in.
- more than one location (stage 168): the timetable, today's classes and the dashboard for one
  location or all; in the member's app, Book names the location and lets them pick another, a
  location's page has its hours and how to get there, and Account has "Your location"; a class in
  another time zone says which zone its time is in;
- a timetable members can read (stage 154): days to pick from, the filter, labels, online classes,
  cancelled classes kept with a reason, stand-ins, notes, one-off classes, and settings for places
  left, who the timetable is for, when the link opens and telling people about a change of coach;
- late cancels and no-shows (stage 164): free until so long before or a time the night before, fees, free
  ones a year, a stop on booking ahead after too many, and letting someone off, on the phone, the website,
  a class's list, a person's page and Missed and late (`bookings-misses`). Fees and stops start off;
- the day of a class (stage 173): when check-in opens and closes, giving away the place of somebody who
  has not checked in, a class with too few people (cancelled by itself or asked about on Today), places
  for each coach with a second coach on a class or every week, places kept for staff, classes nobody
  books, walk-ins, groups for one class, who has stopped coming, and a class list that works with no
  signal once opened. Most start off in a business already running;
- house rules, gear and good to know (stage 179): the question on a class's and a one to one's page
  in the app and on the website, on a booking, at the desk and on the class list; House rules in the
  app's Account and as a website block (`bookings-house-rules`); the set-up screen
  (`bookings-bring-setup`); and numbers in the business's words that follow its settings;
- what a class or a one to one needs first, asking for a place (`askPlace`, `takeBackAsk`; staff:
  `placeAsks`, `answerPlace`, on Today), and a refusal for plans that names the ones that cover the class
  (stage 157);
- live staff screens (stage 74): a booking's class and an appointment's coach are live fields,
  and the day view, a class's lists and the coaches' day are live reads, so the Front desk and a
  class's list show a booking made anywhere else within a couple of seconds, with no reload.

Not in the code: `cos bookings import` (31a's step 10), and outside practitioners, paying by card
for a session or a room and standing appointments ([stage 49](/planned/)'s later steps).


## Reference

Generated from the code:

- [Data model](/packs/bookings/data-model/)
- [Operations and tools](/packs/bookings/tools/)
- [Permissions and roles](/packs/bookings/permissions/)
- [Screens](/packs/bookings/screens/)
- [Messages](/packs/bookings/messages/)
- [Settings](/packs/bookings/settings/)
- [Decisions](/packs/bookings/decisions/)

The specification is stage 31's, [31-bookings.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/31-bookings.md).

This page is [bookings/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/bookings/docs/overview.md), written by hand beside the code.
