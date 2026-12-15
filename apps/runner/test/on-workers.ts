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
};
