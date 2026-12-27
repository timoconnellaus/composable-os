# Stage 186: Coach profiles and certificates

Read first: [`AGENTS.md`](../../AGENTS.md), [stage 45](45-rostering.md) (Rostering),
[stage 64](64-multi-location.md) (locations), [stage 154](154-a-timetable-members-can-read.md) and ADRs
[0621](../adr/0621-the-staffed-behaviour-and-the-time-claim.md) to
[0625](../adr/0625-restricted-pack-permissions.md) (shifts, warnings, offers, notices, who rosters),
[0834](../adr/0834-record-files.md) (record files) and
[0449](../adr/0449-permissions-granted-one-by-one.md) (grants). New:
[2460](../adr/2460-certificates-staff-hold-and-work-that-needs-them.md),
[2461](../adr/2461-managers-and-where-people-work.md) and
[2462](../adr/2462-a-page-about-each-coach.md).

Status: **spec agreed (owner, 2026-12-25)**. Progress is in the Status section.

## Goal

A member can read who coaches them. The gym knows whose first aid or working with children check has
run out before that person is put on a class, and a manager runs one location without the keys to all
of them.

Drawings: `.kim/mockups/gym/coach-pages/index.html`: `team-1` to `team-5` (the owner's), and
`certificates-1` to `certificates-5`, `my-page-1` and `their-page-1`.

## What is built

1. **A page about each coach**, in the app and on the website: photo, a few words, what they teach, the
   certificates they chose to show, their next three classes and Book a one to one. It opens from a
   class, from a one to one and from the list of coaches.
2. **The coach writes their own words** on **My page**. They show straight away, or once somebody at the
   gym has read them if the gym chooses that. The gym sets the photo and the name.
3. **Certificates you ask for**: the gym's own list, each needed or nice to have, for a role or a kind of
   class. First aid, CPR, a coach qualification, insurance and a working with children check are one
   press away.
4. **What each person holds**: a photo or file, a number, from, until, and who checked it. Whoever
   rosters, or the person themselves, adds it. One a person adds counts once somebody else has checked it.
5. **The Certificates list**: missing or ran out, waiting to be checked, runs out soon, fine; and the
   work ahead that needs a stand-in, with Find a stand-in on each.
6. **Out of date**: a warning, or they can't be put on work that needs it.
7. **Reminders** 60 and 14 days before the end, to the person and to whoever rosters where they work.
8. **Manager**: a staff role for day-to-day work, and **Works at**: the locations an account may change
   things at.

### Who can read what

| | Member or visitor | The person | Whoever rosters | Other staff |
| --- | --- | --- | --- | --- |
| A coach's page | yes, while coach pages are on | yes | yes | yes |
| Words waiting to be checked | no | yes | yes | staff who read records |
| The name of a certificate the coach shows | while it counts | yes | yes | yes |
| Its dates, number, file and who checked it | no | yes | yes | no |
| That somebody can't be put on a class | "not a free time" | yes | yes, with why | "can't be put on this class" |

The host holds each of these for every read: a screen, an app, the assistant and another pack.
An assistant acting for whoever rosters is told only that somebody lacks a certificate, never which or
when it ends.

### Words

"Coaches", "Certificates", "Good until 3 Mar 2027", "Runs out soon", "Missing", "Checked by Sam", "Your
first aid runs out on 3 Mar. Add the new one." They are in `packs/rostering/messages/en.ts` and
`packs/bookings/messages/en.ts`.

## Settings

| Setting | Where | Choices | Starts as |
| --- | --- | --- | --- |
| Certificates | Team settings, Certificates | the gym's own list | First aid and CPR, needed by nobody |
| When one is missing or out of date | the same screen | warn, can't | warn |
| Remind | the same screen | days before, twice | 60 and 14 |
| Coach pages | Class settings | on, off | on |
| What they write about themselves | Class settings | shows straight away, is checked first | shows straight away |
| Role and Works at | Users and roles | | works everywhere |

A business already running sees no change until somebody marks a certificate needed, with one
exception: each coach already on file has a page, with the photo and words that were public before.

## Not here

Checking a number with a government register, pay rates, courses for staff. The location under a
coach's name on their page waits for stage 168. Limiting what an account **sees** to its locations is
stage 64 step 5. "My page" and "My certificates" are on the web only; the staff app has neither yet.

## Done when

1. A coach whose certificate ends on Friday can't be put on a children's class on Saturday when the
   setting is "can't".
2. Members never see an end date or a file.
3. A manager at one location can't change another's timetable.

## Suggested build order

1. The host: certificates, managers, where people work, a pack's own settings read by its tools.
2. Rostering: the tools and the three certificate screens.
3. Bookings: coach pages in the app and on the website, My page, checking a coach's words.
4. Users and roles, the gym's menu, set-up and demo, the docs, and the try in a trades business
   (ADR 1910).

## Status

- **Step 1** — built — PR #1339 — The host: certificates and the rule on putting somebody on work,
  reminders, managers and where people work (ADRs 2460 and 2461; migration 2660, which only adds)

- **Step 2** — built — PR #1339 — Rostering: its certificate tools and settings, Certificates,
  Certificates you ask for and My certificates

- **Step 3** — built — PR #1339 — Bookings: a page about each coach in the app and on the website, My
  page and "Their page" on the coach's record (ADR 2462)

- **Step 4** — built — PR #1339 — Users and roles, the gym's words for roles, its menu, set-up and
  demo, the docs, and both packs' journeys in a trades business
