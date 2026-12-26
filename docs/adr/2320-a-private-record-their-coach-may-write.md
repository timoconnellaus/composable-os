# ADR 2320: A private record the staff who look after someone may write

Status: accepted, 2026-12-26 (stage 172). Amends
[ADR 2030](2030-records-only-their-customer-and-their-coach-read.md) (decisions 4 and 5),
[ADR 2100](2100-members-files-are-their-own-store.md) (who opens a private file) and
[ADR 0889](0889-a-pack-role-limited-to-the-people-its-holder-looks-after.md) (what a limited role
reaches).

## Context

ADR 2030 keeps some records to their customer and whoever looks after them now, and lets only the
customer write one. A body scan is as private, and it is usually their coach who types it in. It may
carry a picture of the printout, which ADR 2100 opens to every staff account holding a permission:
the wrong people here. And the owner's rule is that nobody under 18 has one.

## Decision

1. **`customer.teamWrites`** beside `private: true` or `{ field, in }`: a person on the staff who looks
   after the customer now may also add, change and remove one. It is asked as the read is, at every
   write, so it ends with the coaching. The record stays one customer's and stays private in the same
   write. No other staff account, an admin included, and no assistant, MCP client or automation can.
   Never beside `"alone"`, which that person cannot read.
2. **`customer.adults`**: none is made for a child, whoever asks, by the host's one answer to who is
   a child (`isMinor`). A pack's tool asks `record.adultMayKeep` first, so a screen offers only what
   the host would take. It answers yes or no about the caller, or about somebody they look after, and never an
   age. What a person has already stays theirs to read and delete.
3. **Such a write never waits for approval.** Whoever approved it would read what only two people
   may. A coach's own tool (`humanOnly`) goes ahead under every approval policy, as any person's tool
   does. Where a deployment's floor would still hold it, it is refused and says why, as a
   `neverQueued` operation is, and nothing of it is kept.
4. **Nothing else hears of it.** The audit log has that the tool ran, with the inputs the tool lists
   in `redact` left out, and the change with no values. No event, search text, embedding, count or live
   topic is made.
5. **A private file on an object whose every record is private is opened by the record's readers**
   and nobody else, so its field names no `readers`. A parent does not open it, though they open other
   private files of their child's.
6. **A pack role limited to the people its holder looks after** may send and open such a file, for
   those people only (`PACK_ROLE_PRIVATE_FILES`). A role with no such limit, or no such object, reaches
   no file, as before.
7. **Removing the record removes its file in the same write**, not a day later: nobody can restore a
   private record.
8. **What a pack's own tool may ask while it runs for a pack role** is a list of its own
   (`PACK_ROLE_TOOL_READS`): its pack's settings (ADR 2031) and whether someone is an adult to keep a
   record for. The account itself is refused both, whatever the input, as for any other operation.

## Considered

- **A permission for reading scans.** A gym would give it to a head coach or the front desk, and the
  rule says nobody else, ever.
- **Letting the pack's tools hold the under 18 rule.** `record.create` reaches the object without
  them, for a coach. The host holds it for both.
- **Members type them in and coaches only read.** The coach runs the scanner.

## What it leaves

- Whether scans are turned on is the pack's setting, asked by the pack's tools. A coach who calls
  `record.create` on the object directly, for somebody they coach, is not stopped by the setting. It gives
  them nothing they could not read, and the privacy and under 18 rules still hold.

Proof: `packages/core/test/private-records-team.test.ts`, `apps/runner/test/programs-results.test.ts`
and the isolation suite.
