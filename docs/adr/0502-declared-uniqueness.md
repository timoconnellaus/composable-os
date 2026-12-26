# ADR 0502: Declared uniqueness, refused by a partial unique index

Status: accepted, 2026-11-22 (stage 31, build step 2).

## Context
"One active booking per Person per class" must hold for a member double-tapping Book, for two
devices at once, for staff and for an import. The reconciler had no unique rule an extension
could declare (only a slug's own index, ADR 0442), and a read before the write cannot stop two
writes that both read "none yet".

## Decision
- **The declaration**: `unique: [{ fields, states? }]` on an object, up to four rules of one to
  four single-valued stored fields. With `states`, only live records in those states count; a
  record with any of the fields empty is not counted.
- **The database enforces it**: the reconciler builds a partial unique index per rule on the
  extension's own table, `WHERE deleted_at IS NULL AND <fields> IS NOT NULL AND <state> IN
  (...)`, named `<table>__<columns>__u<hash of the rule>` so a changed rule is a new index and the
  old one is dropped. A second record, or a move back into a counted state, fails its batch
  whoever writes it; `errors.ts` answers `conflict`, `rule: "unique"`.
- **A read before the write** gives the common case a clear message (`There is already a booking
  for this Person and Class`, with the existing record's id) and the approval queue's dry run its
  answer. It is not the guarantee: of 10 identical bookings at once, the index keeps one, and the
  nine failed batches claimed no place.

## Consequences
- Declaring a rule on an object whose records already break it fails the reconcile on the
  index; the records must be put right first.
- Uniqueness across two objects, or "no two bookings that overlap in time" (the spec's other
  guess), is not this: an overlap is a range, which 31b's time-range claim answers.

## Amended 2026-11-22 (review, before merge)
- Declaring a rule over live records that already break it is refused before the index is built
  (`unique_conflict`, naming the clashing records), instead of failing the install with the
  database's message.
- The refusal names `rule: "unique"` only for a declared rule: the field registry keeps the
  columns of each rule as D1 names them, and any other unique index (a slug's) keeps the general
  "A record with that value already exists".

## Amended 2026-12-10 (stage 67, ADR 1101): Postgres, not D1

Where this ADR says D1, read the client's Postgres schema, which the host reaches through
Hyperdrive; the decision stands.

## Amended 2026-12-24: a rule for the records that have nothing in one field

`whenEmpty` names one more field of the object, and the rule counts only records where it is
empty. An object may so hold two kinds of record, each unique in its own way: a card on a board is
one per person and pipeline, except a card kept for one record, which is one per that record
([ADR 1370](1370-pipelines-follow-ups-and-campaigns.md)). The index gains `AND <field> IS NULL`;
the check before the write and the check on install ask the same.

## Amended 2026-12-26 (stage 168): up to five fields

A rule may name five fields. A class every week is one per person, class type, weekday, time and
location ([ADR 2281](2281-where-a-plan-works.md)).
