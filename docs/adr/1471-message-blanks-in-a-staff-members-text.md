# ADR 1471: Message blanks a pack declares, filled by the host in a staff member's text

Status: proposed, 2026-12-22. Built as piece S3 of
[stage 104](../stages/104-tradies-first-version.md) ("The pieces, and who builds each") on the
owner's word to start the Tradies pieces. Every choice below is a working default he can change.
ADR 1470 stays kept for the whole design (stage 127, a draft on its own branch: prepared messages,
a business's own words, saved replies and journeys); this ADR records the first part of it, built
ahead of that agreement.

The host's own details gained `{booking link}` on 2026-12-24
([ADR 1870](1870-an-objects-number-and-its-few-facts.md)).

Adds to [ADR 1320](1320-a-persons-texts-as-one-history.md) (decision 14: the details of a text) and
builds on [ADR 0590](0590-routine-mail.md) (a slot the host fills from a field),
[ADR 1141](1141-parties-a-core-record-on-any-object.md) (parties) and
[ADR 0402](0402-staff-and-customers.md) (the visibility seam).

## Context

A staff member's text may hold three details the host fills: `{first name}`, `{business name}` and
`{my first name}` (ADR 1320). A pack could not add its own, so a text about a visit could not say
its day and no saved message could either (stage 98, Deviations). Routine mail already has a
checked way to read a field of a pack's record into words (`RoutineFieldSlot`), used only by the
messages the host sends by itself. Any field of any record in a message was weighed and rejected
in stage 36: it is a way to send a reader what they should not see.

## Decision

1. **The pack that owns the record declares its blanks.** `messageBlanks` in the manifest names,
   for one of the pack's own objects, the blanks a message about a record may hold. A blank is a
   label and a field: routine mail's field slot (`field`, `format`, `zone`, `currency`, `year`,
   `max`), checked by the same code (`routineFieldSlotIssues`). So a path stays inside the pack's
   objects, and a field that holds an email address, a link, a phone number or a user is refused.
   At most 24 on one object.
2. **Only a shipped pack declares them.** A runtime extension that does is refused at install with
   `outside_audience`, as with `routineMail` and `journeySignals`: the list of blanks is the whole
   of what a message can say about a record, so it is reviewed code.
3. **The declaration says whose record it is.** `person` is the relation to the Person a record
   belongs to (default: the object's customer field), and `parties` the party roles whose people
   may also be sent a message about it (a job's tenant). A text about a record is filled only when
   it goes to one of them. A text about one person's record never goes to another.
4. **In a text a blank is written as the host's details are:** its label in braces, lower case
   (`{day of the visit}`). So the message writer offers it in the same menu with no new part, and
   a person reads what they wrote. A label is letters and spaces, unique among its object's
   blanks, and never one of the host's three details. The blank's name in the declaration
   (`jobs.visit.day`) is its identity for anything later (a prepared message, a saved reply).
5. **The host fills, as the person writing.** `text.send` takes `about` (an object and a record).
   The host reads the record through the visibility seam as the caller, so a blank adds no reach;
   writes each value with the display helpers; and checks it (`messageBlankValue`: one line,
   within its length, no link, no address, no phone number, no markup, no brace). Nothing a
   screen or a caller passes becomes a blank's value.
6. **A blank with nothing to fill it refuses the text before it is sent.** An empty field, a
   value that fails the check, a record the caller cannot read, a record that is not this
   person's, and a blank written in a text that has no record for it: each is `text.send`'s
   `missing_detail` refusal, with the blank and the reason, before anything is sent, stored or
   counted. A `{word}` that no installed pack declares is left as typed, as before.
7. **`text.blanks` tells the writer what to offer:** the record's blanks with what would go in for
   this person, and why not where there is nothing. Staff who may send texts, people only, not on
   MCP, read-only. The `web-conversation` block's `PersonTexts` takes `about` and adds them to the
   writer's details under the object's heading.

## Not decided here

Left for stage 127 and ADR 1470: prepared messages and a business's own words; blanks in saved
replies, saved messages' "ready when" and journeys; a party's name and a staff member's first name
as a blank; `shownTo` (a blank only some recipients may be sent); a link as a blank (a quote's
link needs the customer's page, piece S7); the product's own words for a label; one text for many
people (`text.preview`), which has no record and so offers no blank.

## Consequences

- No pack declares a blank yet. Jobs declares its own (a visit's day and arrival window) in stage
  104 step 4, and passes `about` from its screens.
- Two declarations can read one field, a routine slot and a blank. They share the check and the
  formats, so they cannot disagree on how a field is written.
- A saved message may hold a blank. Opened from a record it fills; opened without one, the send
  is refused and says why.
- A pack that renames a label changes how the blank is written: a saved message holding the old
  words is then refused at send only if another pack still declares those words, otherwise the
  words go as typed. Stage 127's chips, which store the blank's name, remove this.

## Amended 2026-12-24: a follow-up sent for a record

A step's follow-up ([ADR 1370](1370-pipelines-follow-ups-and-campaigns.md)) may hold a record's blanks.
`followUp.start` takes `subject`, the record the texts are about (a service that came due), and
the host keeps it on each follow-up it lines up (migration 2050).

- **Filled when the text is due, never when it is lined up**, through the same reader and checks as
  `about` on `text.send`. The record must be the person's own.
- **A blank with nothing to fill it is not sent**, and the Follow-ups list says which blank and why
  (`missing_detail`). A card moved to the step by hand has no record behind it (unless it
  is the card of one record, such as a quote), so a text that names one is not sent.
- **`journey.signals` lists the blanks of each signal's record**, so the screen that writes a
  step's text offers them. A preview shows the blank as written, since no record is chosen yet.
- **A pack says when a record is over** (`over`, states of the object: a service marked not needed).
  A follow-up lined up for a record in one of them, or in the Trash, is not sent and
  makes no task, whether or not its words hold a blank, and the list says why ("Service due marked Not needed"). It stops only what
  goes by itself: a person may still write about the record.

## Amended 2027-01-02: staff read a follow-up filled

`followUp.list` gave a follow-up's words as written, so a card and the Follow-ups list showed
"Hi {first name}" (issue #1495).

- **One filling** (`fillFollowUps`) is behind the text that goes, the task that is made and the
  list. The send reads as the host; the list reads as the caller, so it shows nobody a name or a
  field they may not read.
- **A detail with nothing in it is named**: "[missing: first name]". The text still does not go. A
  task is still made, with that in its title in place of the braces or the gap it had.
- **One that went shows what went**: the text's own body, for a caller who holds `texts:read`, or
  the task as it is now. Where that is gone or may not be read, the words name each detail with no
  value ("Hi [first name]"), never today's.
