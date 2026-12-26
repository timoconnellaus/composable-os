# ADR 2462: A page about each coach

Status: accepted, 2026-12-25 (stage 186). Builds on ADRs [0438](0438-the-public-scope.md),
[1910](1910-every-shared-module-in-two-kinds-of-business.md),
[2132](2132-class-settings-are-sentences-and-a-class-type-shows-its-differences.md) and
[2460](2460-certificates-staff-hold-and-work-that-needs-them.md).

## Context

A coach's name, photo and words were public already, and shown nowhere on their own. Members want to know
who takes the class. A coach should not have to ask the owner to fix a sentence about themselves, and
some gyms want to read it first.

## Decision

1. **One tool answers the page**, `x.bookings.coachPage`, for the app and the website: name, photo,
   words, what they teach (from the classes they have in the next 14 days), their next three classes,
   the one to ones they have a free time for, and the certificates they chose to show. `coaches` lists
   who has a page: an active coach.
2. **A certificate is its name and nothing else.** `staffing.certificates.shown` answers the names of
   those that are checked, in date and shown by their holder. One that runs out leaves the page that day
   and the page doesn't say so.
3. **A coach changes only their own words**, with `myCoachPage`. It writes to the coach record of the
   account that calls it and takes no id. The photo, the name and whether they are listed are the gym's.
4. **Whether words are checked first is a setting** (`coachWords`: `straight` or `checked`), and it starts
   as `straight`. Under `checked` they are kept in `bioWaiting`, which only staff read, and members go on
   reading the old ones. Somebody who may change records, and is not the coach, shows or drops them.
   They send back the words they read, so words changed since then are not shown by mistake.
5. **`coachPages` off means no pages**: the tools answer nothing, and a name on a class is not a link.
6. **A pack's tool may read its own settings for a visitor too**, through `extensionSettings.mine`
   ([ADR 2031](2031-a-packs-settings-in-a-customers-call.md)), which was open to staff and customers.
   The tools that need to know whether pages are on are called by people with no account.
7. **Book a one to one opens the usual booking** with that coach picked. The member may pick another.

## Consequences

Each coach a business already has gets a page with the photo and words that were public. A business that
wants none turns the pages off. `active` joins the public read of a coach, so a list can leave out those
who have left. There is no migration.

## Considered

- **Checked first, always.** The owner has asked for no sign-off steps that nobody asked for. A gym that
  wants one turns it on.
- **A rich page with sections and pictures.** The website's editor does that already (stage 27).
