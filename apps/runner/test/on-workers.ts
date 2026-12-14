// The runner's test files still on the Workers pool (stage 68 step 11, criterion 14), each with
// the stage that moves it: they reach what Node does not have yet. vitest.node.config.ts runs every
// other file in Node; vitest.config.ts runs these. A file leaves this list when it moves.
export const ON_WORKERS: Record<string, string> = {
  "test/accounting-approval.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/accounting-fake.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/accounting-host-path.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/accounting-outbox-faults.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/accounting-outbox-rules.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/accounting-outbox-start.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/accounting-outbox.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/agreement-copy.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/agreements-enforcement.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/booking-system-fake.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/bookings-attendance.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/bookings-coach-desk.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/bookings-dashboard.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/bookings-drop-in.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/bookings-family.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/bookings-held.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/bookings-messages.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/bookings-waitlist.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/callbacks-one-address.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/checklists-oversees.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/checklists-standalone.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/consent-senders.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/cooling-off-bookings.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/courses.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/customer-mail.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/demo.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/draft-scope.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/finance-payouts-real-path.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/finance-payouts.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/forms-links.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/forms-page.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/integrations.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/jobs-acceptance.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/memberships-changes.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/memberships.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/notification-delivery.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/notification-preferences.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/offers.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/payments.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/rostering-checklists.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/rostering-screens.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/rostering-time-tools.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/rostering.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/routine-mail-reads.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/routine-mail.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/routine-messages.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/routine-texts.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/run-as.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/s58-5.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/s59-2.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/shop.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/sign-in-mail.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/subscriptions.test.ts":
    "stage 73: connections, the integration host and the fake providers",
  "test/ticketing.test.ts": "stage 73: connections, the integration host and the fake providers",
  "test/today.test.ts": "stage 73: connections, the integration host and the fake providers",
};
