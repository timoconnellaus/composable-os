// The Memberships pack's words: its screens as the Gym designs draw them.
// Each word key its screens show, with the words its design gives it (the layer named by the key in
// design/apps/<product>.figcraft). Words with values name each one {name}, and t() fills them from
// the values given. Written from the design by stage 96 step 13; stage 94 makes this the words file
// its checks read.
export const WORDS: Record<string, string> = {
  "gym.memberships.account": "Account",
  "gym.memberships.afterNotice": "After {weeks} weeks' notice",
  "gym.memberships.allPaid": "Every payment went through, and no one is leaving or paused",
  "gym.memberships.back": "Back",
  "gym.memberships.bookingsAfter": "Bookings after {day}",
  "gym.memberships.bookingsInThatTime": "Bookings in that time",
  "gym.memberships.canChangeMindUntil": "{name} can change their mind until",
  "gym.memberships.cancel": "Cancel",
  "gym.memberships.cancelMembership": "Cancel membership",
  "gym.memberships.card": "Card",
  "gym.memberships.change": "Change",
  "gym.memberships.changeMyCard": "Change my card",
  "gym.memberships.comesInUntil": "Comes in until",
  "gym.memberships.covers": "Covers",
  "gym.memberships.doNotPause": "Do not pause",
  "gym.memberships.endBookingsCancelled":
    "No more payments. {name}'s {count} bookings are cancelled.",
  "gym.memberships.endMembershipOf": "End {name}'s membership",
  "gym.memberships.endOn": "End on {day}",
  "gym.memberships.finished": "{membershipName} finished {day}.",
  "gym.memberships.firstPayment": "First payment, when they join",
  "gym.memberships.from": "From",
  "gym.memberships.group.leaving": "Leaving",
  "gym.memberships.group.paused": "Paused",
  "gym.memberships.group.paymentFailed": "Payment failed",
  "gym.memberships.group.waitingToJoin": "Waiting to join",
  "gym.memberships.keepMyMembership": "Keep my membership",
  "gym.memberships.lastDay": "Last day",
  "gym.memberships.memberSince": "Member since",
  "gym.memberships.membership": "Membership",
  "gym.memberships.membershipEnds":
    "Your membership ends {day}. {count} more payments of {amount}.",
  "gym.memberships.nextPayment": "Next payment",
  "gym.memberships.nextTry": "Next try",
  "gym.memberships.noMembership": "No membership",
  "gym.memberships.noSignalAsItWasAt":
    "No signal. As it was at {time}. Pausing and cancelling need signal.",
  "gym.memberships.notice": "{weeks} weeks' notice",
  "gym.memberships.noticeGiven": "Notice given",
  "gym.memberships.noticeStarts": "Notice starts",
  "gym.memberships.paidBeforeThis": "Paid before this",
  "gym.memberships.pause": "Pause",
  "gym.memberships.pauseFor": "Pause for {weeks} weeks",
  "gym.memberships.pauseMember": "Pause {name}",
  "gym.memberships.pauseTooLong": "{weeks} weeks is the longest. Back by {day}.",
  "gym.memberships.pausedFrom": "Paused from {from}. Back {back}.",
  "gym.memberships.payment": "Payment",
  "gym.memberships.paymentDidNotGoThrough":
    "{day}'s payment of {amount} did not go through. We try again {retryOn}. You can come in until {until}.",
  "gym.memberships.paymentDidNotGoThroughAmount":
    "{amount} did not go through. We try again {retryOn}. You can come in until {until}.",
  "gym.memberships.paymentFailed": "Monday's payment failed",
  "gym.memberships.payments": "Payments",
  "gym.memberships.paymentsUntilThen": "Payments until then",
  "gym.memberships.paymentsWhilePaused": "Payments while paused",
  "gym.memberships.perWeek": "{price} a week",
  "gym.memberships.queue.askedToConfirm": "Their bank asked them to confirm the payment.",
  "gym.memberships.queue.failed": "Payment failed.",
  "gym.memberships.queue.failedSince": "Payments have failed since {day}.",
  "gym.memberships.queue.lastDay": "Last day {day}.",
  "gym.memberships.queue.notLoaded": "We could not load the memberships.",
  "gym.memberships.queue.paused": "Paused.",
  "gym.memberships.queue.pausedBack": "Paused. Back {day}.",
  "gym.memberships.queue.price": "{price} a {interval}",
  "gym.memberships.queue.signedUpNotPaid": "Signed up {day}. Not paid yet.",
  "gym.memberships.queue.stoppedTrying": "Not paid. We have stopped trying the payment.",
  "gym.memberships.reason": "Reason",
  "gym.memberships.sendLinkTo": "Send the link to {email}",
  "gym.memberships.signSomeoneUp": "Sign someone up",
  "gym.memberships.textLinkToChangeCard": "Text {name} the link to change their card",
  "gym.memberships.thenEvery": "Then every {weekday}",
  "gym.memberships.title": "Memberships",
  "gym.memberships.youCanChangeMindUntil": "You can change your mind until",
  "gym.memberships.youCanChangeYourMindUntil": "You can change your mind until {day}.",
};

/** The words for a key, with each {name} filled from the values given (nothing for a value not given). */
export function t(
  key: string,
  values?: Record<string, string | number | null | undefined>,
): string {
  const words = WORDS[key] ?? key;
  if (!values) return words;
  return words.replace(/\{([A-Za-z_]\w*)\}/g, (said, name: string) =>
    name in values ? String(values[name] ?? "") : said,
  );
}
