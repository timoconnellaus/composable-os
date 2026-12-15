// The runner's test files still on the Workers pool (stage 68 step 11, criterion 14), each with
// the stage that moves it: they reach what Node does not have yet. vitest.node.config.ts runs every
// other file in Node; vitest.config.ts runs these. A file leaves this list when it moves. A stage 73
// file is here while it reaches a gatekeeper the connections process does not have yet.
export const ON_WORKERS: Record<string, string> = {
  "test/accounting-approval.test.ts":
    "stage 73 step 9: the accounting fake (its connection's books)",
  "test/accounting-fake.test.ts": "stage 73 step 9: the accounting fake gatekeeper",
  "test/accounting-host-path.test.ts": "stage 73 step 9: the accounting fake gatekeeper",
  "test/accounting-outbox-faults.test.ts": "stage 73 step 9: the accounting fake gatekeeper",
  "test/accounting-outbox-rules.test.ts":
    "stage 73 step 9: the accounting fake (its connection's books)",
  "test/accounting-outbox-start.test.ts":
    "stage 73 step 9: the accounting fake (its connection's books)",
  "test/accounting-outbox.test.ts": "stage 73 step 9: the accounting fake (its connection's books)",
  "test/agreements-enforcement.test.ts": "stage 73 step 4: the payments gatekeeper",
  "test/booking-system-fake.test.ts": "stage 73 step 9: the booking system fake gatekeeper",
  "test/bookings-drop-in.test.ts": "stage 73 step 4: the payments gatekeeper",
  "test/bookings-held.test.ts": "stage 73 step 6: the email-send gatekeeper",
  "test/bookings-messages.test.ts": "stage 73 step 6: the email-send gatekeeper",
  "test/bookings-waitlist.test.ts": "stage 73 step 4: the payments gatekeeper",
  "test/cooling-off-bookings.test.ts": "stage 73 step 4: the payments gatekeeper",
  "test/courses.test.ts": "stage 73 step 4: the payments gatekeeper",
  "test/demo.test.ts": "stage 73: its demo does not finish loading on Node yet (not looked into)",
  "test/finance-payouts-real-path.test.ts": "stage 73 step 4: the payments gatekeeper",
  "test/finance-payouts.test.ts": "stage 73 step 4: the payments gatekeeper",
  "test/forms-links.test.ts": "stage 73 step 6: the email-send gatekeeper",
  "test/memberships-changes.test.ts": "stage 73 step 4: the payments gatekeeper",
  "test/memberships.test.ts": "stage 73 step 4: the payments gatekeeper",
  "test/notification-delivery.test.ts":
    "stage 73 step 6: the email-send gatekeeper, and Slack (deleted at step 9)",
  "test/offers.test.ts": "stage 73 step 4: the payments gatekeeper",
  "test/payments.test.ts": "stage 73 step 4: the payments gatekeeper",
  "test/routine-mail-reads.test.ts": "stage 73 step 6: the email-send gatekeeper",
  "test/routine-mail.test.ts": "stage 73 step 6: the email-send gatekeeper",
  "test/routine-messages.test.ts": "stage 73 step 6: the email-send gatekeeper",
  "test/routine-texts.test.ts": "stage 73 step 5: the text gatekeeper",
  "test/shop.test.ts": "stage 73 step 4: the payments gatekeeper",
  "test/subscriptions.test.ts": "stage 73 step 4: the payments gatekeeper",
  "test/ticketing.test.ts": "stage 73 step 4: the payments gatekeeper",
};
