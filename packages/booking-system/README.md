# @composable-os/booking-system

The booking-system contract (stage 65, [ADR 0920](../../docs/adr/0920-the-booking-system-contract.md)):
the reads the host makes of the booking system a business's members book in, whatever system it
is. Read only: no write, no outbound action, nothing to approve. Not a gatekeeper: the host reads
the files a business exported and a member of staff loads (the file source, below). The fake
booking-system gatekeeper built on it was deleted in stage 73 (ADR 1310 decision 29); a system
read through its API would be a gatekeeper module of the connections process, ported from git
history when a product needs one.

| File | What |
| --- | --- |
| `src/types.d.ts` | `BookingSystemSession` and its inputs and answers, served to agents as the resource's types |
| `src/validate.ts` | The hand-written input checks (ADR 0114), the contract's limits, and the shape every answer is copied into (`CONTRACT_KEYS`) |
| `src/refusal.ts` | `refuse(code, …)` and `refusalCode(message)`: why a read was refused |
| `src/reads.ts` | `checkedReads`: each input checked, each answer shaped, before a read is recorded |
| `src/system.ts` | `BookingSystem`, what a source implements (the file source, the fake) |
| `src/file-source.ts` | `parseCsv`, `loadFiles`, `dryRunFiles` and `FileBookingSystem`: the contract over loaded files |
| `src/match.ts` | `matchPeople`: an outside person to one Person by address, never merged, as the host and the dry run decide |
| `src/fake.ts` | `FakeBookingSystem`: an invented site in one plain state, with the controls a test needs |
| `src/conformance.ts` | The suite every implementation passes |
| `src/direct.ts` | The session's rules over a system object: what the host reads the files through, and the suite runs against |

## The file source

A people file (one row per membership or pass) and, optionally, a class timetable, each a CSV with
its columns mapped by header:

```ts
const input = {
  site: { name: "Studio", timeZone: "Australia/Sydney" },
  people: {
    text: peopleCsv,
    mapping: {
      columns: { ref: "Client ID", email: "Email", givenName: "First", familyName: "Last",
        memberStatus: "Status", membershipType: "Plan", from: "Start", until: "End" },
      dateFormat: "DD/MM/YYYY",
    },
  },
  timetable: { text: timetableCsv, mapping: { columns: { title: "Class", startsAt: "Starts" } } },
};
const run = dryRunFiles(input, matchContext); // counts, refused rows, a sample, who would link
const session = directSession(new FileBookingSystem(loadFiles(input)));
```

Values are mapped onto the contract's words (common ones without a mapping; the file's own in
`mapping.values`). A row that cannot be used is left out and named; a file that cannot be read is
refused `invalid`. `describeSite().offers.source` is `file`: no calls, no hints, no change times.

## The fake booking system

In tests, run the suite in memory (`directSession(new FakeBookingSystem())`): reset a site (on a
clock of its own), change or add a record (which records a hint), revoke the key, make the next
call fail, spend the budget, move the clock, give two people one address, and read the fake's own
count of calls.
