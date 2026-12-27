# ADR 2360: A private record sent to a member of staff, who may answer it

Status: accepted, 2026-12-26 (stage 176). Builds on ADRs
[2030](2030-records-only-their-customer-and-their-coach-read.md),
[0831](0831-looks-after-a-person.md) and [2100](2100-members-files-are-their-own-store.md). Amends
ADR 2030's point 4 (only its customer writes a private record), ADR 2100 (who opens a private file) and
ADR [0889](0889-a-pack-role-limited-to-the-people-its-holder-looks-after.md) (what a coach's account may call).

## Context

A coach asks a client a few questions each week. The answers are for the two of them: how the client
slept, what hurts, sometimes a photo. ADR 2030 keeps such a record from everyone but its customer and
whoever looks after them now. Three things were missing:

- a new coach would read everything the client told the last one;
- the coach could not answer on the record, since only its customer writes a private record;
- a photo on it needed a permission to open, and a permission is held for the whole gym, not for one
  client.

## Decision

1. **`customer.carers.named`** lists `user` fields of a private object. A staff account reads a record
   only when one of those fields names it, and it looks after the customer now. Both, at every read. So a
   new coach reads what was sent to them, and the last coach reads nothing once the coaching ends.
   The customer can name the new coach on earlier records too, through the pack's tool.
2. **`customer.carers.write`** lists the fields such a person may change (`reply`). They make none and
   delete none, and change nothing else. The change is made by a person, never an assistant, an MCP
   client or an automation. A field listed there is never one the customer writes.
3. **Their change is as private as the customer's.** The audit log says that the record changed, with
   no value. It raises no event, no live update, no embedding and no field marks.
4. **A private file field on a record its object always keeps private names no `readers`.** Whoever
   reads the record opens the file, and nobody opens it by a permission. A pack role reaches it the way
   ADR 2320 opens (`PACK_ROLE_PRIVATE_FILES`): a file of somebody its holder looks after, and here only on
   a record sent to them.
5. **`customer.adults`: none is made for someone under 18**, whoever asks. Only the coach would read what a
   child said, and neither their parent nor the business could. The host refuses the write by its own answer
   to who is a child (`isMinor`: marked by staff, by date of birth, or somebody's dependant), so a photo sent
   with it is on no record and is deleted within a day. A pack's tool asks `record.adultMayKeep` first, about
   the caller or somebody they look after. An automation of a pack that ships with the platform may ask it about
   anyone, so that nobody under 18 is asked at all. The answer is yes or no, never an age. An unknown age is
   an adult's, as it is everywhere else.
6. `carers` goes only beside `private: true` or `{ field, in }`; never `"alone"`. A field named there that
   is not on the object lets nobody in.

## Beside `teamWrites`

ADR 2320 (body scans) adds `customer.teamWrites`, and shares `customer.adults` and `record.adultMayKeep` with
this one. They are for two different records:

- `teamWrites`: anyone who looks after the customer now makes, changes and removes the whole record. It is
  the customer's own, whoever types it in.
- `carers`: the record is a message. Only the person it was sent to reads it, and they change only the fields
  that hold their answer.

## Considered

- **Sharing a record with a list of people.** One more table to keep in step with who coaches whom,
  and a coach who leaves would stay on the list.
- **The reply as a record of its own.** It would be the coach's record about the customer, which
  every member of staff reads.
- **A permission for the photos.** A gym has one permission for all of its clients' photos.

## Consequences

- What was sent to a coach who has left is read by the customer alone until they show it to the next
  one. The business cannot open it.
- `carers` is open to any pack: a clinic's daily note to its practitioner is the same shape.
