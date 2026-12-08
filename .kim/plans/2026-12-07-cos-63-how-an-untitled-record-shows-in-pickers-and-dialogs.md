# COS-63: untitled records in pickers and dialogs

## The problem
Four places show a record's raw id when it has no title, which breaks U14 ("never show the machinery"):
- Record picker (link a record): `record-picker.tsx:45`
- Board's "move to column" choices: `board-choices.ts:92, :102`
- Automation test, "try it on a record": `test-dialog.tsx:44`
- Merge dialog, the line under each record: `merge-dialog.tsx:325`

Record pages, search, summaries and notifications already name an untitled record one way (ADR 0246, `display-name.ts` / `record-name.tsx`): **its title, else the record it's about, else the kind of record** ("Enrolment"). These four skip it.

## Proposed
- Use that same name in all four places, so a record has one name everywhere.
- Telling two apart: mockup A, an "Added …" line only when names repeat.
- Merge dialog's second line: when it was added and last changed.

## Decisions (Tim, 2026-12-07)
- Same naming as record pages in all four places: yes.
- A over B and C: short, calm lists, and the date only where names collide.
- Merge: added + last changed.
- Only these four places.

## Out of scope
- Changing how records are named (ADR 0246 stays as it is).
- Other screens not listed above.
