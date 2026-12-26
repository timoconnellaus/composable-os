# ADR 2392: Numbers in the business's own words

Status: accepted, 2026-12-25 (stage 179). Amends
[ADR 0640](0640-agreement-documents-versions-nobody-changes-published-by-a-person.md).

## Context

A gym writes "You can cancel up to 4 hours before" in its house rules, on a class and in its terms.
The setting is changed to 6 hours, and three places now say something the host does not do.

## Decision

1. **A setting may be stated.** A pack gives a setting `says: { name, as, fields? }`. Its words can
   then be written as the name in braces: `{free cancel time}`. A name is at least two plain words, so
   it is never one of the platform's own blanks (`{name}`) or a product word.
2. **It is filled when it is read**: in a house rule, a "Good to know" line, a page and a reminder.
   `fields` names a record's own number that wins over the setting, so a class type with its own free
   cancel time says its own.
3. **A name nothing answers to is shown as it was typed.** Staff see it on the screen where they
   write, which lists the names and what each says now.
4. **A paper people sign is filled when it is published**, and never after. The version holds the
   words of that day, its hash is of those words, and the preview shows them. A signed paper is not
   changed by a setting.
5. **Staff are told.** When a setting changes, whoever may manage agreements gets a note for each paper
   in force that states the old number. The paper's page and the list say "Needs a new version" until
   one is published. Nothing publishes it for them: people have to agree to new words. What the paper
   says is read in the place the working copy names the number, so "24 hours" is not taken for
   "4 hours", nor one of its numbers for another.
6. **`wording.numbers` is open to anybody**, since its answers are already in what they read. It says
   the names and the words, nothing else of a setting.

## Consequences

Bookings can state the free cancel time, the booking window, the waitlist cut off and the one to one
cancel time; Memberships the cooling off time. A pack adds one by adding `says` to a setting.

A paper written with the number typed by hand is not known to state it, and nobody is told.

## Considered

- **Filling signed papers when they are read.** Somebody would be held to words they never signed.
- **Publishing a new version when a setting changes.** A setting changed twice in a morning would ask
  every member to sign twice.

## Note (2026-12-26): at a location (stage 168)

`wording.numbers` takes `at`, the record the words are shown for, and fills in the number that holds
at its location ([ADR 2280](2280-a-value-of-its-own-at-a-location.md)). Without it, and in
agreements, the usual one.
