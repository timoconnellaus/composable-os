# Stage 175: Grading days and certificates

Read first: [`AGENTS.md`](../../AGENTS.md), [`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md),
[stage 147](147-levels-and-skills.md) (levels and skills), [stage 157](157-needs.md) (what something needs
first), [stage 183](183-events-for-members.md) (events), and this stage's ADRs:
[2350](../adr/2350-what-an-event-needs-its-tickets-need.md),
[2351](../adr/2351-a-certificate-is-read-from-its-record.md) and
[2352](../adr/2352-a-grading-is-an-event-the-levels-pack-knows.md). The drawings are in
[`.kim/mockups/gym/coaching/`](../../.kim/mockups/gym/coaching/) (`mock.html#a-childs-level`,
`#move-someone-up`).

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A gym invites the people who are ready to a grading and passes them. Their level moves up, they or their
parent are told, and there is a certificate to keep.

## What the gym can do

- Set an event's "Grading for": a set of levels, and which of its levels.
- See who is ready, who is nearly ready and what they are missing, and who is invited.
- Invite everybody who is ready with one press, or anybody by name.
- On the day, press Pass or Not yet for each, with a note the family can read when the coach says so.
  Either can be undone.
- Pass somebody who missed the day later, from their own page or a class.
- See each person's history: every level, its date and who gave it.

## What a member or a parent can do

- Be told "Leo is ready for Orange belt", with the day and time, and book it or press "Not this time".
- Be told when they pass, and see the certificate: the business's mark, their first and last name, the level,
  the date and the coach. Save it as a PDF.
- After a pass, book the classes that need the new level.
- See each child apart: level, skills, classes counted and the last grading.

## Settings

| Setting | Where | Starts as |
| --- | --- | --- |
| Invite when ready: by staff, or by itself | a set of levels | by staff |
| Certificate | a set of levels | off |
| Grading for | an event | nothing |
| Open to everybody, not only the invited | an event with "Grading for" | off |

A grading's fee is an ordinary ticket price.

## Not here

Judges and scores, and results over a season.

## Acceptance criteria

1. Passing somebody twice changes nothing the second time.
2. A child without an invitation can't be booked in by a parent, unless the business opens it to everybody.
3. The certificate has the right name after a change of name, and stops opening for a parent whose link ended.
4. "15 of 15 classes, 4 of 4 skills" turns to Ready the same day the last class is ticked.

## Suggested build order

1. **The host's part**: what an event needs its tickets need, and a certificate read from a record.
2. **Gradings**: "Grading for", invitations, Pass, Not yet, undo, and the messages.
3. **The screens**: the event's Grading tab, a person's history, Training in the app and on the website, and
   the certificate.

## Changed from the plan

- **Every ticket type of an invited-only grading needs the invitation**, one for spectators too. The gym
  opens the event to everybody, or staff book the spectator anyway.
- **A pass is recorded with the day it was**, so one entered a week late has the right date. Nobody is told
  of a pass over a month old.
- **A grading can't be turned on for an event that needs "any of" several things, or asks only people under
  an age**, unless anyone may book. Staff are told which to change.
- **A note first shared later is sent once**, on a pass or a not yet.
- **A name with letters a PDF can't write has no PDF.** The certificate says to print the page.
- **A certificate is given for a level reached here.** One "Learned elsewhere" has none.

## Status

- **Step 1** — built — PR #1432 — The host's part: `needs.via`, `needed.called` and `certificate`, the PDF
  and its route. ADRs 2350 and 2351. No migration.

- **Step 2** — built — PR #1432 — Gradings in the Levels pack: "Grading for", invitations, Pass, Not yet,
  undo, and the messages. ADR 2352. No migration.

- **Step 3** — built — PR #1432 — The screens: the event's Grading tab (`levels-grading`), a person's
  history, Training in the app and on the website, and the certificate. Left: Save on the app's certificate
  is wired once `openFile` is here from main; a real phone. The screens no drawing shows are listed in the
  pull request for the owner.
