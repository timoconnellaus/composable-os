# ADR 2321: Body scans

Status: accepted, 2026-12-26 (stage 172). Builds on
[ADR 2320](2320-a-private-record-their-coach-may-write.md) and
[ADR 2031](2031-a-packs-settings-in-a-customers-call.md). Amends stages 41 and 93, which put body
measurements out of scope: the owner decided on 2026-12-25 that they are in, turned off to start.

## Decision

1. **A scan is `programs.scan`**: a day, the numbers read off it, and perhaps its picture or PDF.
   Private to the person and the coach they are with now, adults only (ADR 2320).
2. **A gym ticks its numbers** (`programs.bodynumber`: weight, body fat, muscle, waist, visceral fat, and any of
   its own). A scan keeps each number with the name and unit it had, so renaming one or unticking it
   changes no old scan.
3. **Off until the gym turns it on**, with a warning on the setting that this is health information
   and to talk to a lawyer first (issue #1155). A second setting lets members add their own. A person
   turns on either: an assistant's change waits for one (`personApproves`). Turned
   off, or for somebody now marked under 18, nothing new is added and what is there can still be read
   and deleted by the person.
4. **A person reads the numbers off the picture.** No AI sees a scan, its file or its numbers.
5. **The numbers are shown and never judged.** A graph for each, and the first, middle and latest side
   by side. No target, no colour for up or down, no message about one. A goal cannot be a body number.
6. **Deleting one is for good**: the record, its file and its point on the graph.

## Considered

- **Columns for the usual numbers.** Scanners differ, and a gym adds its own.
- **A goal weight.** The owner's rule: none.
