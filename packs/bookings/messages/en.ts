// The Bookings pack's words (stage 86 Part H): what its screens, blocks, mail and refusals say to a
// person. A screen reads them with `useMessages("bookings")`, a block through the pack's `client/`,
// the host's mail through the translator with the product's glossary. Glossary terms are written
// `{term:person}`, never spelled out (`scripts/check-glossary.mjs`).
//
// The staff screens of the coach's hour (stage 86 step 2): the timetable (`timetable.*`), a day's
// list (`list.*`), a class as a row or a block (`class.*`), its roll (`roll.*`) and booking
// someone in (`book.*`, with what they hold beside their name: `holds.*`).
import { defineMessages } from "@composable-os/sdk";

export default defineMessages({
  "pack.label": "Bookings",

  // --- Shared by the staff screens ---------------------------------------------------------------
  "common.loading": "Loading…",
  "common.retry": "Try again",
  "common.close": "Close",
  "common.back": "Back",
  "common.undo": "Undo",
  "common.failed": "That did not work. Try again.",

  // --- A class, as a row or a block --------------------------------------------------------------
  "class.untitled": "{Term:class}",
  // Booked against places: "12 / 16". With no limit, how many are booked.
  "class.count": "{booked} / {places}",
  "class.countOpen": "{booked} booked",
  "class.countLabel": "{booked} of {places} booked",
  "class.countOpenLabel": "{booked} booked",
  "class.full": "Full",
  "class.waiting": "{count} waiting",
  "class.cancelled": "Cancelled",
  "class.yours": "Yours",
  // A block's name for a screen reader: "HIIT, 5:30 pm, Sam, Studio 1, 12 of 16 booked".
  "class.label": "{title}, {time}",

  // --- The timetable: a week of classes ----------------------------------------------------------
  "timetable.label": "Timetable",
  "timetable.today": "Today",
  "timetable.prev": "Previous week",
  "timetable.next": "Next week",
  "timetable.emptyDay": "Nothing on this day.",
  "timetable.empty.title": "Nothing on this week",
  "timetable.empty.help":
    "Weekly {term:classes} are set up in settings. A one-off is added from the timetable there too.",
  "timetable.error": "The timetable could not be loaded.",

  // --- Today's classes -----------------------------------------------------------------------------
  "list.label": "Today's {term:classes}",
  "list.summary":
    "{count, plural, =0 {Nothing on today} one {# {term:class} today} other {# {term:classes} today}}",
  "list.left": "{count, plural, =0 {all done} one {# still to come} other {# still to come}}",
  "list.now": "Now",
  "list.next": "Next",
  "list.earlier": "Earlier",
  "list.more": "{count, plural, one {# more today} other {# more today}}",
  "list.less": "Show fewer",
  "list.empty.title": "Nothing on today",
  "list.empty.help": "{Term:classes} on the timetable for today show here, the one on now first.",
  "list.error": "Today's {term:classes} could not be loaded.",
  "list.upNext": "Up next",
  // A shift that is not a class, on the top of Today: "Until 5:00 pm · Reception".
  "list.until": "Until {time}",
  "list.onNow": "On now",

  // --- The roll: who is coming, checked in in place ------------------------------------------------
  "roll.label": "Roll",
  "roll.here": "{here} of {booked} here",
  "roll.nobody": "Nobody booked yet",
  "roll.coming": "Coming",
  "roll.waitlist": "Waitlist",
  "roll.place": "Place {position}",
  "roll.checkIn": "Check in {name}",
  "roll.checkedIn": "{name} is here. Press to undo.",
  "roll.allHere": "Everyone's here",
  "roll.allHere.done": "Everyone on the roll is checked in",
  "roll.allHere.pending": "Checking everyone in in {seconds}s",
  "roll.allHere.undone": "Nobody was checked in",
  "roll.noShow": "Didn't come",
  "roll.noShow.mark": "Mark {name} as not come",
  "roll.more": "More for {name}",
  "roll.healthNote": "Health note",
  "roll.noName": "No name",
  "roll.bookIn": "Book someone in",
  "roll.empty.title": "Nobody is booked yet",
  "roll.empty.help": "Book someone in and they show here, ready to check in.",
  "roll.error": "The roll could not be loaded.",
  "roll.refused.notStarted": "The roll opens at {time}.",
  "roll.refused.notStartedNoShow": "Someone can be marked as not come once it has started.",
  "roll.refused.notToday":
    "Only today's roll can be marked here. Another day's is the front desk's.",
  "roll.refused.changed": "That booking changed meanwhile. The roll is up to date now.",
  "roll.already": "Already marked by {name}.",

  // --- Book someone in -----------------------------------------------------------------------------
  "book.label": "Book someone in",
  "book.who": "Who are you booking in?",
  "book.who.placeholder": "Type a name",
  "book.matches": "On file",
  "book.searching": "Looking…",
  "book.none": "Nobody on file matches “{query}”.",
  "book.new": "Someone new",
  "book.new.help": "Not on file yet",
  "book.new.given": "First name",
  "book.new.family": "Last name",
  "book.new.use": "Choose a {term:class}",
  "book.change": "Change",
  "book.pick": "Tap a {term:class} to book {name} in",
  "book.into": "Book {name} in",
  "book.noClasses.title": "Nothing left to book today",
  "book.noClasses.help": "Choose another day to book them into a {term:class} later in the week.",
  "book.day": "Day",
  "book.paid": "Paid at the desk",
  "book.paid.help": "It spends nothing they hold.",
  "book.done": "{name} is booked into {class}",
  "book.waiting": "{class} is full. {name} is on the waitlist.",
  "book.undone": "{name} is not booked into {class}",
  "book.undoFailed": "That could not be undone here. Cancel it from the roll or at the front desk.",
  "book.undo.reason": "Booked by mistake and undone straight away",
  "book.refused.noUse":
    "Nothing {name} holds covers {class}. Switch on “Paid at the desk” if they paid.",
  "book.refused.already": "{name} already has a place in {class}.",
  "book.refused.notRunning": "{class} was cancelled or is over.",
  "book.full": "{class} is full.",
  "book.joinWaitlist": "Add to the waitlist",
  "book.dup.title": "Already on file?",
  "book.dup.help":
    "Someone with that name is on file. Book them, or carry on if this is someone else.",
  "book.dup.use": "Book {name}",
  "book.dup.new": "Someone else: book anyway",

  // --- What someone holds, beside their name -------------------------------------------------------
  "holds.none": "Nothing to book with",
  "holds.unlimited": "Unlimited",
  "holds.week": "{left} of {uses} left this week",
  "holds.month": "{left} of {uses} left this month",
  "holds.total": "{left} of {uses} left",
  "holds.left": "{left} left",
  "holds.more": "{count} more",
});
