---
title: "Bookings: decisions"
sidebar:
  label: "Decisions"
  order: 90
editUrl: false
---

The decisions this pack rests on, as recorded in the repository's ADRs.

| ADR | Decision |
| --- | --- |
| [ADR 0404](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0404-behaviours-are-the-vocabulary.md) | Behaviours are the vocabulary products are composed from |
| [ADR 0500](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0500-recurring-a-weekly-rule-in-local-time.md) | `recurring`: a weekly rule in local time, made ahead by the minute cron |
| [ADR 0501](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0501-a-record-s-states-claim-its-place.md) | Capacity claimants: a record's states hold, take and give back its place |
| [ADR 0502](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0502-declared-uniqueness.md) | Declared uniqueness, refused by a partial unique index |
| [ADR 0503](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0503-time-windows-and-staff-only-on-the-transition-engine.md) | Time windows, staff-only rules and requested moves on the transition engine |
| [ADR 0504](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0504-the-bookings-pack.md) | The Bookings pack (its spine) |
| [ADR 0505](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0505-window-numbers-through-two-relations-and-settings.md) | Window numbers through two relations and over the extension's settings |
| [ADR 0506](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0506-a-spender-paid-another-way.md) | A spender paid another way (`waived`) |
| [ADR 0507](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0507-what-the-bookings-review-needed-of-the-platform.md) | What the Bookings review needed of the platform |
| [ADR 0520](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0520-a-waitlist-on-a-claimant.md) | A waitlist on a capacity claimant: a freed place is held for it, the host promotes |
| [ADR 0550](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0550-timed-moves-and-a-cancel-that-races-a-booking.md) | Timed moves (`states.after`), and a cancel that races a booking |
| [ADR 0551](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0551-staff-bound-windows-and-a-move-only-by-its-new-record.md) | Windows on staff-only moves, and a move made only by its new record |
| [ADR 0552](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0552-a-tool-a-person-approves.md) | A tool a person approves (`personApproves` on a tool) |
| [ADR 0553](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0553-attendance-the-coach-role-moves-and-cancelling-a-class.md) | Bookings: attendance, the coach role, moving people and cancelling a class |
| [ADR 0560](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0560-a-paid-line-moves-a-record-that-exists.md) | A paid line moves a record that exists (`sellable.moves`), and drop-ins |
| [ADR 0570](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0570-date-relative-triggers-in-minutes.md) | Date-relative triggers in minutes |
| [ADR 0571](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0571-a-calendar-file-made-by-the-email-gatekeeper.md) | A calendar file made by the email gatekeeper |
| [ADR 0572](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0572-bookings-messages-the-dashboard-and-the-coachs-app-screen.md) | Bookings' messages, the dashboard and the coach's screen in the app |
| [ADR 0600](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0600-a-pack-role-and-its-grants-add-up.md) | A pack role and its grants add up; the front desk's permission |
| [ADR 0620](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0620-field-level-exceptions-in-recurring.md) | Field-level exceptions in `recurring` |
| [ADR 0621](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0621-the-staffed-behaviour-and-the-time-claim.md) | The `staffed` behaviour and the time claim |
| [ADR 0723](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0723-personal-links-used-once.md) | Personal links, used once |
| [ADR 0724](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0724-the-receipt-and-the-form-link-slot.md) | The receipt to a public address, and the form-link slot |
| [ADR 0760](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0760-claim-margins-and-a-required-account-on-staffed.md) | Claim margins and a required account on `staffed` |
| [ADR 0761](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0761-a-shift-that-names-a-client-kept-off-the-roster-and-the-feed.md) | A shift that names a client, kept off the roster and the feed |
| [ADR 0762](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0762-open-hours-and-free-times.md) | Open hours and free times |
| [ADR 0763](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0763-the-customers-check-on-a-free-time.md) | The customer's check on a free time, and staff warnings |
| [ADR 0764](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0764-appointments-in-the-bookings-pack.md) | Appointments in the Bookings pack, booked by staff |
| [ADR 0765](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0765-occupies-the-claim-on-a-thing.md) | `occupies`, the claim on a thing |
| [ADR 0980](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0980-general-and-domain-packs.md) | General and domain packs, and the class type in Bookings |
| [ADR 1350](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/1350-streams-group-classes.md) | Streams group classes |
| [ADR 2040](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2040-a-date-of-birth-and-who-is-a-child.md) | A date of birth, and who is a child |
| [ADR 2041](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2041-ages-checked-wherever-someone-books-or-buys.md) | Ages, checked wherever someone books or buys |
| [ADR 2060](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2060-one-place-that-says-whether-a-person-may-book.md) | One place that says whether a person may book |
| [ADR 2061](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2061-a-hold-cancels-only-what-was-shown.md) | A hold cancels only the bookings it showed |
| [ADR 2063](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2063-what-one-person-can-book.md) | What one person can book |
| [ADR 2120](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2120-lengths-uses-and-paying-at-the-business.md) | A service has several lengths, a longer one uses more, and one may be paid for on the day |
| [ADR 2121](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2121-a-customer-picks-the-time-and-moves-their-own.md) | A customer picks a free time, and moves their own booking until it would be late |
| [ADR 2122](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2122-what-pays-is-told-before-booking.md) | What pays, and what cancelling costs, are told before the press |
| [ADR 2123](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2123-one-to-ones-in-bookings.md) | One to ones are Bookings' appointments, set up on one screen |
| [ADR 2140](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2140-what-the-public-reads-can-follow-a-setting.md) | What the public reads can follow a setting |
| [ADR 2141](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2141-a-link-only-people-booked-are-given.md) | A link only people booked are given |
| [ADR 2142](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2142-a-booking-that-holds-no-place.md) | A booking that holds no place |
| [ADR 2143](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2143-a-cancelled-class-stays-on-the-timetable.md) | A cancelled class stays on the timetable |
| [ADR 2144](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2144-a-stand-in-is-shown-and-telling-people-is-a-setting.md) | A stand-in is shown, and telling people is a setting |
| [ADR 2145](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2145-the-timetable-is-filtered-by-the-host.md) | The timetable is filtered by the host |
| [ADR 2170](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2170-a-thing-says-what-it-needs-and-a-pack-says-what-can-be-needed.md) | A thing says what it needs, and a pack says what can be needed |
| [ADR 2171](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2171-needs-are-asked-where-ages-are.md) | Needs are asked where ages are, and nowhere else |
| [ADR 2172](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2172-ask-first-is-a-request-staff-answer.md) | Ask first is a request that staff answer |
| [ADR 2180](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2180-a-room-shared-by-the-place.md) | A room may be shared by the place, counted at every moment |
| [ADR 2181](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2181-a-customer-books-a-rooms-free-time.md) | A customer books a room's free time, inside the room's own limits |
| [ADR 2182](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2182-a-plan-counts-room-bookings-apart.md) | A plan includes chosen rooms, counted apart from its classes |
| [ADR 2183](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2183-rooms-members-book-in-bookings.md) | One room record serves classes, one to ones, members and hires |
| [ADR 2240](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2240-what-a-late-cancel-or-a-no-show-costs.md) | What a late cancel or a no-show costs is one rule |
| [ADR 2241](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2241-a-free-cancel-until-the-night-before.md) | A free cancel until the night before |
| [ADR 2242](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2242-settled-once-and-taken-back-whole.md) | A miss is settled once, and taken back whole |
| [ADR 2250](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2250-a-free-place-is-given-asked-about-or-anyones.md) | A free place is given, asked about, or open to the first yes |
| [ADR 2251](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2251-staff-offer-a-place-by-hand.md) | Staff offer a place by hand |
| [ADR 2252](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2252-who-is-next-and-how-many-may-wait.md) | Who is next, and how many may wait |
| [ADR 2253](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2253-a-place-that-comes-late-can-be-given-back-free.md) | A place that comes late can be given back for free |
| [ADR 2260](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2260-a-class-every-week-is-a-record-the-host-books-from.md) | A class every week is a record, and the host books from it as booking opens |
| [ADR 2262](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2262-a-customer-changes-a-booking-to-another-time.md) | A customer changes a booking to another time, for what they paid |
| [ADR 2270](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2270-an-adult-with-a-child.md) | An adult with a child, checked wherever someone books |
| [ADR 2271](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2271-the-adults-place-is-made-with-the-childs.md) | The adult's place is made with the child's |
| [ADR 2272](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2272-words-to-tick-and-people-who-watch.md) | The business's own words to tick, and people who only watch |
| [ADR 2280](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2280-a-value-of-its-own-at-a-location.md) | A value of its own at a location |
| [ADR 2285](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2285-classes-closures-and-reports-by-location.md) | Classes, closures and reports by location |
| [ADR 2286](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2286-a-locations-own-page.md) | A location's own page |
| [ADR 2310](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2310-the-app-sells-what-is-used-in-person.md) | The app sells what is used in person, by card, on the gym's own payment page |
| [ADR 2311](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2311-a-place-is-held-while-it-is-paid-for-in-the-app.md) | A place is held while it is paid for in the app, and only one payment is open at a time |
| [ADR 2312](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2312-a-card-somebody-already-has-with-the-business.md) | A card somebody already has with the business may be used with one press |
| [ADR 2390](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2390-a-business-says-what-to-bring-and-the-host-asks.md) | A business says what to bring, and the host asks |
| [ADR 2391](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2391-a-reminder-says-what-is-still-needed.md) | A reminder says what somebody still needs |
| [ADR 2392](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2392-numbers-in-the-businesss-own-words.md) | Numbers in the business's own words |
| [ADR 2421](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2421-how-many-uses-one-thing-takes.md) | How many uses one thing takes |
| [ADR 2422](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2422-a-make-up-stands-in-place-of-the-class.md) | A make-up stands in place of the class |
| [ADR 2423](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2423-a-refusal-names-what-would-pay.md) | A refusal names what would pay |
| [ADR 2424](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2424-a-holder-that-pays-close-to-the-time.md) | A holder that pays only close to the time |
| [ADR 2462](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2462-a-page-about-each-coach.md) | A page about each coach |

The specification is stage 31's, [31-bookings.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/31-bookings.md).
