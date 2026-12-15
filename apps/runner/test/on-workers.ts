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
  "test/booking-system-fake.test.ts": "stage 73 step 9: the booking system fake gatekeeper",
  "test/bookings-held.test.ts": "stage 73 step 6: the email-send gatekeeper",
  "test/bookings-messages.test.ts": "stage 73 step 6: the email-send gatekeeper",
  "test/demo.test.ts": "stage 73: its demo does not finish loading on Node yet (not looked into)",
  "test/forms-links.test.ts": "stage 73 step 6: the email-send gatekeeper",
  "test/notification-delivery.test.ts":
    "stage 73 step 6: the email-send gatekeeper, and Slack (deleted at step 9)",
  "test/routine-mail-reads.test.ts": "stage 73 step 6: the email-send gatekeeper",
  "test/routine-mail.test.ts": "stage 73 step 6: the email-send gatekeeper",
  "test/routine-messages.test.ts": "stage 73 step 6: the email-send gatekeeper",
  "test/routine-texts.test.ts": "stage 73 step 5: the text gatekeeper",
};
