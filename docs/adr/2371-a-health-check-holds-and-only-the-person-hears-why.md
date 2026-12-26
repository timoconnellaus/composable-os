# ADR 2371: A health check is a reason a person may not book, and only they hear why

Status: accepted, 2026-12-25 (stage 177). Builds on
[ADR 2060](2060-one-place-that-says-whether-a-person-may-book.md) and
[ADR 2291](2291-may-they-come-in-now.md).

## Decision

1. **`peopleMay` works it out as it is asked**, beside money owed. It covers bookings and the door; one
   that names things covers bookings of those and nothing else.
2. **The clock decides.** Days off are over on their minute. An OK with a date holds again from it.
3. **The reason is private.** The person, whoever answers for them and staff with `agreements:health`
   read "We need a letter from your doctor." Everybody else reads "Bookings are on hold": other staff,
   the check-in tablet, a pack's tool, an AI and the audit log's row of the refusal.
   A customer hears another person's reason only while their family link is live.
4. **"Book anyway" does not pass it**, at the desk or at the door. The way past is to read the form.
5. **An email says "We've read your form"** and nothing of what was said. A child's goes to their
   parents. A notice to staff names nobody.
6. **Coaches read one line** staff wrote for them, beside "Health note". The person reads the same line.
7. **Staff start the same check** for somebody hurt there, with `people:hold`; their note about what
   happened is read only by the health team.

## Consequences

- Bookings already made stay. A business that wants them gone puts the person on hold.
- A pack never learns that a hold is about health, so it cannot pass it on.
