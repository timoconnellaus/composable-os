# ADR 2383: An emergency contact and care details are read one person at a time

Status: accepted, 2026-12-26 (stage 178). Follows
[0643](0643-health-answers-read-by-a-person-with-the-permission-every-read-audited.md).

## Context

A coach needs to know whom to call and that a child is allergic to nuts. Nobody else does, and the
person who wrote it should be able to find out who looked.

## Decision

1. **`core_emergency_contact` and `core_care_detail` are tables of their own**, in no `rec_*` view: no list,
   report, export, AI or automation reads them.
2. **One operation answers one person** (`person.care`), to a person on the staff who may see them,
   and another answers for somebody on a list a pack declares (`person.careOnList`), which the host
   checks the person is on. Both are for a human's own call, and both are recorded: who read
   whose, never what it said. A coach's account
   opens it on the day of the class only, for somebody who has a place on it. Away from a class's
   list a child's care details need `agreements:health`, as health answers do, to read and to write
   down; whom to call does not.
3. **A list says only that there is something to read**, never what.
4. **The parent writes a child's care details in their own words.** Care details are for children only.
   An adult's health is the health form's (ADR 0643).
5. **"Needed" is asked where people act for themselves**: a member's own booking (one they pay for
   included), their yes to a waitlist offer, or a purchase is refused with
   `emergency_contact_needed` and says where to add it. An adult who takes a place beside a young
   child is asked for a contact of their own. A class booked every week that cannot be booked for this
   says why. Staff and the host's own moves are not refused.
6. **An accident is written with the note kinds of stage 56.** The setting names the kind; a new gym
   starts with "Accident or near miss", kept as evidence. The host adds no second incident record.

## Consequences

A pack shows a contact by asking when a person presses for it, not with the list, so opening a class
does not record a read of everybody on it.
