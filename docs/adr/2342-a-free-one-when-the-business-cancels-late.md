# ADR 2342: A free one when the business cancels late

Status: accepted, 2026-12-27 (stage 174; [the spec](../stages/174-one-to-one-extras.md)).
Builds on ADR [0494](0494-which-holder-pays-and-what-happens-to-uses.md).

## Context

When the business cancels, the session comes back. Some also give one free when they cancel so late that
the client could no longer have cancelled for free themselves.

## Decision

1. **A free one is a record that holds one session** of that one to one, spent like a pass. It is a pack
   object with the `allowance` behaviour, so the host decides what pays as it always does (ADR 0494). When
   the cancelled one used two sessions, the free one covers two.
2. **It is given when the business cancels at a time that would have cost the client something**, where the
   one to one says so. It starts off. It is made before the cancel and taken off again if the cancel
   fails, so nobody is cancelled on without the one they were owed.
3. **It can't be bought, given to somebody else or turned into money.** A person on the staff may take back
   one that hasn't been used.

## Consequences

- No migration, and reports of money sold don't count it.
- A coach's own cancel counts as the business's.
