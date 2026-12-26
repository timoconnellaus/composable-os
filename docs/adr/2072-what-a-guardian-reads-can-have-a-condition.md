# ADR 2072: What a guardian reads of a child's can have a condition

Status: accepted, 2026-12-25 (stage 147). Amends [ADR 0540](0540-the-family-link.md).

## Context

An object that opens to guardians (`customer.guardians`) opens every record of a live dependant.
"Parents see it" is a choice for each set of levels, so some of a child's records are the
parent's to read and some are not. A pack's tool cannot decide it: a parent's client reads
`my.list` itself.

## Decision

1. **`customer.guardians.when`** is one condition or up to three, in the shape `signedIn.when` has
   (ADRs 0447 and 0689): a select field of the record, a tick box of the record, or a select field
   of the record it points to. A dependant's record is the guardian's to read only while it holds.
2. **The seam applies it** wherever it opens a dependant's records for reading: lists, one record,
   what My account shows, and what a record of theirs points to (`customerVia`).
3. **Routine email asks it too.** An email about a child's record goes to their guardians only
   while they may read that record.
4. **It never applies to a person's own records,** and never to a guardian's writes: an object may
   not declare both `write: true` and `when`. The check refuses it, because a guardian could then
   make a record they cannot read back.

## Consequences

- Left out, everything is as it was.
- The condition is read when the record is, so turning it off takes effect at once.
