// The Ticketing pack's words (stage 183): each word key its screens for an event show, with its
// words. A value in braces is filled in from what t() is given; a term is in the product's own words
// (ADR 1400), so a gym reads "members" where the platform says "customers".
import { packWords } from "@composable-os/sdk/messages";

export const WORDS: Record<string, string> = {
  // What it costs, and when it can be booked
  "event.amount": "What you'd like to pay",
  "event.amountEach": "What you'd like to pay for each",
  "event.atLeast": "At least {price}.",
  "event.book": "Book {count}",
  "event.bookPrice": "Book {count} · {price}",
  "event.free": "Free",
  "event.freeForMembers": "Free for {term:customers}",
  "event.freeForSome": "Free on some plans",
  "event.gift": "Give something to {cause}",
  "event.giftHint": "It's on top, and shown on its own line.",
  "event.giftNotAmount": "Give an amount, like 10, or leave it empty.",
  "event.goodToKnow": "Good to know",
  "event.guestEmail": "Guest {n}'s email",
  "event.guestEmailExtra": "Add their email",
  "event.guestName": "Guest {n}'s name",
  "event.guestNote":
    "Each guest gets their own link to read and sign. With an email we send it. Without one, you send it.",
  "event.guests": "A guest",
  "event.least": "The least is {price}.",
  "event.me": "Me",
  "event.memberPrice": "{price} for {term:customers}",
  "event.memberPriceSome": "{price} on some plans",
  "event.message": "Message us",
  "event.moreThan": "For more than {count}, message us.",
  "event.moreThanGuests": "You can bring up to {count}. For more, message us.",
  "event.nameGuests": "Add each guest's name.",
  "event.nobody": "Choose who's coming.",
  "event.noGuests": "This one is for {term:customers} and their children.",
  "event.opens": "You can book from {when}.",
  "event.over": "Booking has closed.",
  "event.payWhat": "Pay what you like",
  "event.soldOut": "It's full.",
  "event.tellMe": "Tell me when there's a place",
  "event.tellMeOpen": "Tell me when I can book",
  "event.tellMeOff": "Don't tell me",
  "event.tellMeOn": "We'll tell you when you can have a place. We don't keep one for you.",
  "event.which": "Which ticket?",
  "event.who": "Who's coming?",

  // Once it is booked
  "event.going": "You're going",
  "event.inCalendar": "It's in your calendar.",
  "event.isGoing": "Going",
  "event.linkAgain": "Send it again",
  "event.linkEmailed": "We emailed them a link to sign",
  "event.linkSend": "Send their link",
  "event.linkSigned": "Signed",
  "event.linkText": "Here's your link for {name}. Please read and sign before you come: {url}",
  "event.linkToSend": "They still need their link to sign",
  "event.more": "Bring someone else",

  // Giving a place up
  "event.cantMakeIt": "Can't make it",
  "event.friend": "Your place can go to a friend. Message us.",
  "event.ifYouCant": "If you can't come",
  "event.keep": "Keep my place",
  "event.keepAll": "Keep our places",
  "event.pullOut": "Pull out",
  "event.pullOutTitle": "Who can't come?",
  "event.stepAfter": "After that",
  "event.stepCredit": "{term:business} credit",
  "event.stepCreditPart": "{part}% as {term:business} credit",
  "event.stepMoney": "Your money back",
  "event.stepMoneyPart": "{part}% of your money back",
  "event.stepNothing": "Nothing back",
  "event.stepUntil": "Until {when}",
  "event.youdGetCredit": "It's {before} before, so you'd get {price} of {term:business} credit.",
  "event.youdGetFree": "It was free, so there's nothing to give back.",
  "event.youdGetMoney": "It's {before} before, so you'd get {price} back.",
  "event.youdGetNothing": "It's {before} before, so you'd get nothing back.",
  "event.pulledOut": "You've pulled out.",
  "event.pulledOutCredit": "You've pulled out. {price} of {term:business} credit is yours now.",
  "event.pulledOutMoney": "You've pulled out. We'll send {price} back the way you paid.",
  "event.pullOutDeposit": "This isn't paid in full yet. Message us to pull out.",
  "event.pullOutStaff": "Message us to pull out.",
  "event.pullOutStarted": "It has started, so it's too late to pull out.",
  "event.pullOutProblem": "We couldn't do that just now. Try again.",
  "event.partly": "Some places were given up. Look at who's still coming.",

  // Shared
  "event.agreeAndBook": "Agree and book",
  "event.notLoaded": "We couldn't load this.",
  "event.notOn": "This event isn't on sale now.",
  "event.problem": "We couldn't book that. Try again.",
  "event.tryAgain": "Try again",
};

/**
 * The words for a key, with each {name} filled from the values given and each {term:...} in the
 * product's own words (ADR 1400).
 */
export const t = packWords(WORDS);
