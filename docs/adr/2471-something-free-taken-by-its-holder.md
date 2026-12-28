# ADR 2471: Something free, taken by its holder, once in so many months

Status: accepted, 2026-12-27 ([stage 187](../stages/187-free-class-and-first-weeks.md)). Builds on
[ADR 0512](0512-one-per-person-and-tools-only-a-person-may-call.md) and
[ADR 2303](2303-once-each-is-by-person.md).

## Context

Gyms give a free visit, a free three, five or seven days, and a trial that somebody may have again a year
later. An order needs something to pay, so a pass with a price of 0 could only be given by staff. "Once
each" was once for good.

## Decision

1. **`order.takeFree`, for a pack's tool.** A signed-in customer takes something that costs nothing, for
   themselves or a child of theirs. There is no order. The host asks everything buying it would: age, who it is
   for, what it needs, what is signed. Then it gives what a paid line would have given.
2. **Only what is once each and costs 0 where they are.** Anything else free could be taken without end.
3. **Once in so many months** (`sellable.onceEvery`, a number field beside `onePerPerson`). When the months
   since they took the last one are over, the host releases its row inside the next buyer's batch, and the
   database's own limit is what refuses a second at the same moment. Empty stays once for good.
4. **A free one is marked** (a grant field with the source `free`). It doesn't count as having joined, and a
   signal can leave it out (`unless`): a card doesn't move to Joined because somebody took a free visit.
5. **It ends by itself.** Nothing is held to charge, so a free pass can never turn into a paid plan.

## Consequences

- A refusal says the day they can have it again.
- Staff may void a free one; one that was paid for is refunded instead.
- The database limit still refuses "once for good" for what somebody used, whatever was released.
