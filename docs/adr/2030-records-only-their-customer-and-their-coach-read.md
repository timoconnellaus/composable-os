# ADR 2030: Records only their customer and the staff who look after them read

Status: accepted, 2026-12-25 (stage 143). Builds on ADRs
[0402](0402-staff-and-customers.md), [0412](0412-customer-scope-and-principals-as-built.md),
[0414](0414-pack-tools-run-as-the-customer.md), [0831](0831-looks-after-a-person.md) and
[0889](0889-a-pack-role-limited-to-the-people-its-holder-looks-after.md). Amends ADR 0414 (a tool's read-only
fields).

## Context

Until now every member of staff read every record. That is right for what a business keeps about
its customers: a booking, a program a coach wrote, the sets logged on it. Stage 143 lets a member
record a workout of their own, with no program and no coach. The owner's rule for those is narrower:
the member reads it, and the coach they are with now, and nobody else at the gym.

Asking each reader to leave such records out would not hold. Dashboards, `query.sql`, search, the
timeline, the audit log, exports, embeddings, automations, digests and each pack's own counts all read
records, and the next one written would forget.

## Decision

1. **An object declares it:** `customer.private`. `true` is every record of the object; `{ field, in }`
   those whose fixed select holds one of the values; `"alone"` is every record, and not even for the
   staff who look after the customer. The field is settled when a record is made and never changes, so a
   record never goes from one side to the other.
2. **A private record is not in the object's `rec_x_*` view.** Everything that reads the view leaves
   it out without knowing the rule. It is in a second view, `own_x_*`, which `query.sql` refuses and only
   the visibility seam reads (`packages/core/src/visibility/private.ts`).
3. **Who reads it.** Its customer. And a staff account that looks after that customer now, by the
   `team` of a live record of the same pack (ADR 0831): asked at every read, so it ends with the
   coaching. An admin has no other way in. Only a person reads them, as with the notes kept from the
   whole staff (ADR 0832): an assistant or an MCP client working for that coach reads none, through
   `record.list` or a tool. A pack's tool that a person on the staff calls reads the pack's own private
   records as that person does, so a coach's client screen works; another pack's tool, an automation
   and the host's own jobs read none.
4. **Only its customer writes it,** through their pack's tools. A coach reads and does not change it.
   Staff cannot make one, cannot turn a record into one, and cannot point a record at one.
   Since nobody else writes it, a tool's `customerFields` may set a read-only field on a private
   record after it is made, all but the field that says it is private.
5. **Nothing about it is kept elsewhere.** Its changes are in the audit log for the host alone, with
   no values, and no staff reads them. It has no search text, no embedding, no event, no live topic and
   no field marks. Its customer's delete puts it in the Trash, where no staff account sees or restores
   it, and it is purged with the rest. `customer.delete: "private"` lets them remove those records and
   no others of the object: a member's own workout, never a session of their coach's program. A tool's
   refusal says none of the record's words, since the audit row keeps the refusal.
6. **Erasing a person deletes their private records** rather than taking their name off them.
   **Merging two** moves the duplicate's to the survivor. Where a uniqueness rule allows one (a weekly
   goal each), the survivor's stays and the duplicate's goes in the Trash: staff can see neither, so
   nobody could settle it first.
7. **An object that keeps records private takes no behaviour whose host code reads it for everyone**
   (public, publishable, stock, claims, checklists and the rest: `packages/sdk/src/private-records.ts`),
   nor a guardian's reach. Only shipped packs and an organisation's own declare it.

## What stays visible

- The audit log says that a customer called a tool and when, as it does for every call. A tool that
  takes a private record's words lists them in `redact`.
- A record nobody owns, on an object that keeps some private, is as visible as before: the gym's
  exercises stay everyone's when a member may have their own.

## What it costs

- A read of such an object by staff joins two views. By anyone who looks after nobody the second
  finds nothing.
- Automations cannot start on a private record. A later stage that needs one asks for it by name.

## Amended 2026-12-26 (stage 172, [ADR 2320](2320-a-private-record-their-coach-may-write.md))

- **Decision 4.** An object may let the staff who look after the customer now write its private records
  too (`teamWrites`), and may refuse any for a child (`adults`). Without them, only the customer
  writes one, as here.
- **Decision 5.** A file on a private record is deleted with the record, not a day later.

## Amended 2026-12-26: a record sent to somebody, who may answer it (stage 176)

[ADR 2360](2360-a-private-record-sent-to-someone-who-may-answer.md) adds `customer.carers`. `named` narrows
who looks after the customer to the account the record names. `write` lets that person change the fields it
lists, which point 4 kept for the customer alone. Their change is audited and announced as little as the
customer's.

## Amended 2026-12-27 (stage 184, [ADR 2440](2440-counting-what-people-did.md))

A workout somebody keeps to themselves counts towards a challenge they join. The host counts it without
showing it: people on the board learn a number, staff the number and the day of the last one.
