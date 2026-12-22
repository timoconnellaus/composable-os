# ADR 1730: Sharing a note with the client

Status: proposed, 2026-12-22 (stage 56 step 5, branch `cloud/share-client-notes`). The host side
is built on the branch; the Documents section's screens, a file's bytes for the client and the
`me.portal` section are not (see "Not built"). It takes the place of the part of ADR 0835 the
stage's spec planned for sharing; the customer's upload stays with step 6.

## Context

Stage 56 keeps notes and their files to the people the business allows (ADRs 0830 to 0834).
Step 5 lets staff share one note with the client it is about. These notes can hold health and
injury details, so the rule for what a client reads has to be exact, written once, and checked on
every read.

## Decision

1. **Sharing is a person's act on one note.** `note.share` and `note.unshare` are staff
   operations, `actors: ["human"]`, outside MCP. Nothing is shared by default, by a kind, by a
   level or by an AI. The share is `core_activity.shared_at` and `shared_by` (migration 1230).
2. **Who may share**: anyone who may read the note now, through the seam, with `records:write`; a
   sensitive note only with `notes:sensitive`. A note the caller may not read is the one
   not-found. **Who may take it back**: anyone who may read it with `records:write`, its author
   included for a sensitive note, because taking back is the safe direction.
3. **One Person.** A note is shared only when it is about exactly one Person. While it is shared,
   `activity.update` refuses a change to its links (`note_shared_links`), so an edit never hands
   it to someone else. The customer's read also counts the Person links itself, so a note with
   two shows to neither.
4. **What a client reads** is one predicate (the customer's note scope in the seam, `visibility/shared-notes.ts`), used
   by `me.documents.list`, `me.documents.get` and the attention kind: a live note, not private,
   shared by a person or sent from this customer account, about exactly one Person, who is the
   caller or a live dependant of theirs (ADR 0540), out of the Trash. Nothing is cached, so
   unsharing, the Trash and an ended family link take effect on the next call. The note's level
   does not change the rule: a person chose to share it. The answer names no staff member.
5. **Seen.** `core_note_share_seen` (migration 1990) holds one row per note and customer account
   that opened it, and no text. `me.documents.get` writes it; `note.unshare` deletes a note's
   rows, so a note shared again is new again. It goes with its note (a foreign key that cascades).
6. **The attention kind `document_new`** is added to stage 48's fixed vocabulary (ADR 0711): a
   shared note this account has not opened, the caller's or a live dependant's. Its title is the
   same words for every note ("Something new shared with you") and it carries nothing of the
   note: no kind, no subject, no text, no file name.
7. **Audit.** A share and an unshare are recorded as a change of `shared` on the note, by field
   name; for a note kept from the whole staff the change is marked restricted, as its other
   changes are (ADR 0830).

## Defaults the owner can change

- Editing the text of a shared note changes what the client reads at once. The spec does not say;
  the other choice is to refuse edits while shared.
- Raising a shared note to sensitive keeps it shared. Unsharing first is the other choice.
- A guardian reads what was shared about their child, but not what the child's own account sent
  (step 6 decides that when it builds the upload).
- A customer's read of a shared note is not written to the audit log, as their other reads of
  their own records are not.

## Not built

- The file's bytes for a client. `me.documents.*` lists a shared note's files by name, type and
  size; `file.serve` and the file route stay staff only. Opening the route to customers belongs
  with step 6's open route, and is a reviewed change (ADR 0402).
- The Documents section in My account, "Share with client" on the admin timeline, and the
  section in `me.portal`: screens, which need a mock-up, a wording check and an agreed frame.
- The "shared with you" email (step 8), and erase and merge for share-seen rows (step 7).

## Consequences

- Two operations open to customers (`open-operations.json`): `me.documents.list` and
  `me.documents.get`, both read-only and `hostInternal`.
- `me.attention` runs one more statement, whatever is installed.
