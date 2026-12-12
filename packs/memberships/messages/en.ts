// The Memberships pack's words: its screens as the Gym designs draw them.
// Each word key its screens show, with the words its design gives it (the layer named by the key in
// design/apps/<product>.figcraft). Words with values name each one {name}, and t() fills them from
// the values given. Written from the design by stage 96 step 13; stage 94 makes this the words file
// its checks read.
export const WORDS: Record<string, string> = {
  "gym.memberships.account": "Account",
  "gym.memberships.allPaid": "Every payment went through, and no one is leaving or paused",
  "gym.memberships.back": "Back",
  "gym.memberships.bookingsAfter": "Bookings after {day}",
  "gym.memberships.bookingsInThatTime": "Bookings in that time",
  "gym.memberships.cancel": "Cancel",
  "gym.memberships.cancelMembership": "Cancel membership",
  "gym.memberships.card": "Card",
  "gym.memberships.change": "Change",
  "gym.memberships.comesInUntil": "Comes in until",
  "gym.memberships.covers": "Covers",
  "gym.memberships.endMembershipOf": "End {name}'s membership",
  "gym.memberships.finished": "{membershipName} finished {day}.",
  "gym.memberships.from": "From",
  "gym.memberships.group.leaving": "Leaving",
  "gym.memberships.group.paused": "Paused",
  "gym.memberships.group.paymentFailed": "Payment failed",
  "gym.memberships.group.waitingToJoin": "Waiting to join",
  "gym.memberships.lastDay": "Last day",
  "gym.memberships.memberSince": "Member since",
  "gym.memberships.membership": "Membership",
  "gym.memberships.nextPayment": "Next payment",
  "gym.memberships.nextTry": "Next try",
  "gym.memberships.noMembership": "No membership",
  "gym.memberships.noSignalAsItWasAt":
    "No signal. As it was at {time}. Pausing and cancelling need signal.",
  "gym.memberships.notice": "{weeks} weeks' notice",
  "gym.memberships.noticeStarts": "Notice starts",
  "gym.memberships.paidBeforeThis": "Paid before this",
  "gym.memberships.pause": "Pause",
  "gym.memberships.pauseFor": "Pause for {weeks} weeks",
  "gym.memberships.pauseMember": "Pause {name}",
  "gym.memberships.pauseTooLong": "{weeks} weeks is the longest. Back by {day}.",
  "gym.memberships.payment": "Payment",
  "gym.memberships.payments": "Payments",
  "gym.memberships.paymentsUntilThen": "Payments until then",
  "gym.memberships.paymentsWhilePaused": "Payments while paused",
  "gym.memberships.perWeek": "{price} a week",
  "gym.memberships.reason": "Reason",
  "gym.memberships.signSomeoneUp": "Sign someone up",
  "gym.memberships.textLinkToChangeCard": "Text {name} the link to change their card",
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
