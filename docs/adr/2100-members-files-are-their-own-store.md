# ADR 2100: Members' files are their own store, with two uses that never mix

Status: accepted, 2026-12-25 (stage 150). Builds on [ADR 0834](0834-record-files.md) (record files),
[ADR 0410](0410-the-seams-first-door-as-built.md) (the visibility seam),
[ADR 0540](0540-the-family-link.md) (who acts for a child) and
[ADR 0320](0320-erase-reaches-every-store.md) (erase).

## Context

Only staff could upload anything. A member now adds a picture to a post, a chat or a review, a
letter to their own record, and a picture of themselves. Record files were written for staff: their
readers are staff, their uploader is a staff account, and "no customer uploads a record file" is one
of the promises ADR 0834 makes.

## Decision

1. **A table of its own**, `core_member_file` (migration 2300), its objects under `photos/` in the
   same bucket. Record files keep their promise unchanged. The two share the parts that hold no rule
   about people: the reading of types from bytes, the storage cap, the deletion queue.
2. **Three uses, given when it is sent and never changed.**
   - *Shared*: whoever may read the record it is on, now, through the seam.
   - *Private*: the person it belongs to and their live guardian, and staff who may read the record
     and hold the permission its field names. Every opening is audited, by id.
   - *Profile*: the person, their live guardian, and staff who may read the person. Nobody else,
     until a person can say what others see of them (piece 16 of the gym app plan).
3. **A pack says where one goes.** A field of type `file` declares `members: "shared"` or
   `"private"`. A shared one must be on an object customers read. A private one must be on an object
   that declares a customer, name a `restricted` permission as its `readers`, and be in no other
   reader's list. Neither may be in `public.read`. The contract refuses anything else, so a pack
   cannot make a private file public by mistake.
4. **A file is attached in the record's own batch**, by whoever sent it, within a day, and only to a
   field of its use; a private one only to a record of the person it belongs to. A guard row fails
   the batch when the file was taken or deleted meanwhile.
5. **The limits are held in the write**: 30 a day and 500 MB for each account, both sizes counted,
   and the business's total under the cap ADR 0834 made, which now counts both stores. The check
   before the bytes saves a person their data; the guard rows decide when uploads arrive together.
   Staff have the business's total only.
6. **"I'm in this photo, take it down"** hides a shared picture from everyone at once, whoever may
   see it may ask, and staff who hold `photos:check` are told. They put it back or remove it. Once
   staff have put a picture back, another ask lists it again and hides nothing.
7. **A child's account may not share a picture** until a human admin turns it on
   (`photo.settings.set`), checked when it is sent and again when it is attached. A child is one
   staff marked, or a child by the host's own rule (ADR 2040): their date of birth, or with none
   held, a live guardian. The setting carries its warning: a lawyer
   should look before it is on. A child's private file and profile picture are allowed, since only
   their parent and staff see them.
8. **Nothing of AI's.** Every operation is a person's, none is on MCP, there is no search entry, no
   `rec_*` view and nothing in `query.sql`. No pack role reaches them.
9. **Deleting reaches it.** A new value in the field, the record's purge, a dropped field, a merge
   and an erase all delete rows, and a trigger queues both stored sizes. A record in the Trash stops
   opening at once; its files are deleted a day later. A member deletes what their own account sent.
   A merge deletes one of two accounts, so what that account sent may be deleted by the person it
   now belongs to, or their guardian; what an account that still exists sent about someone else, as
   a parent does, stays its sender's to delete.

## Considered

- **More columns on `core_record_file`.** One table with two kinds of owner and three kinds of
  reader: every rule of ADR 0834 would need "unless a member sent it".
- **Letting a caller change a file's use.** A private letter would be one call from a shared post.
- **A block for each person who asks for a picture down.** One person could then keep down a picture
  staff have looked at and allowed.
- **Pack roles.** A coach with a pack role reads what the role's limit lets them; nothing in this
  piece needs pictures there. Left for the piece that does.

## Consequences

- Restoring a record from the Trash more than a day after it went there brings it back without its
  pictures.
- Adding the table is the only change to the database. An older host runs beside it.
- The screen that lists what to check is the Community piece's (09); the operations are here.

## Amended 2026-12-26 (stage 172, [ADR 2320](2320-a-private-record-their-coach-may-write.md))

- **Private files.** On an object whose every record is private, the file's readers are the record's:
  its customer and the staff who look after them now. Its field names no `readers`, and a guardian does
  not open it.
- **Pack roles.** A role limited to the people its holder looks after sends and opens such files for
  those people, and no others.

## Amendment, 2026-12-26 (stage 170, ADR 2301)

A private file can be attached to one thing of the host's own: a proof waiting to be checked
(`personProof`, `card`). It is opened by the person it belongs to, their parent or guardian, and staff who
hold `proof:check` and may read the person. It is deleted when staff answer, not a day later.

## Note, 2026-12-25: a letter to staff (stage 177)

[ADR 2372](2372-a-doctors-letter-is-a-private-file-of-the-check.md) keeps a private file on a health
check rather than on a pack's record. It has its own three readers, is not taken back once sent, and
may be kept without a person after an erase.
