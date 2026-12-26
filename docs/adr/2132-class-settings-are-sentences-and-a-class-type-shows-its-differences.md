# ADR 2132: Class settings are sentences, and a class type shows its differences

Status: accepted, 2026-12-25 (the owner, for all pieces of the gym app plan, with the mock-ups in
`.kim/mockups/gym/classes`; stage 153). Adds to [ADR 0660](0660-pack-screens-in-the-admin.md) (pack
screens), [ADR 1000](1000-places-and-presets-how-a-business-sees-the-admin.md) decision 7 (Settings)
and [ADR 1880](1880-a-pack-lays-out-its-own-record-page.md) (a record's page).

## Context

A pack's settings were one form the host draws, a labelled box for each. Bookings now has nineteen,
in minutes and days, and what they add up to was hard to read. A class type's page showed all
seven of its own rules as empty boxes, when most gyms change one.

## Decision

1. **A pack may bring its own settings page**: one screen with `onSettings`. The pack's part of
   Settings shows it to whoever may change its settings, in place of the host's form. It has no
   place in the menu, and a pack has one at most. It must cover every setting: a pack with such a
   page has a test that says so.
2. **Class settings are sentences** in four sections, Booking, Cancelling, Waitlist and On the day,
   then paying for one class, one-to-ones and emails. A rule most gyms leave off is behind "+". Beside
   them is what a member sees on a class, as the settings stand.
3. **A choice saves as it is made** and shows at once, with no Save button. "Another…" asks for a number that is
   not in the list.
4. **Sections are a list** (`SECTIONS`), so another piece's settings are one entry in it.
5. **A record screen may cover fields** (`record.covers`): Details leaves them out for whoever is
   given the screen, so each rule is in one place. Someone not given it still reads them in Details.
6. **A class type's page shows only what differs**, with "Change a rule" for the rest. "As usual"
   takes a rule away.

## Considered

- **Teaching the host's form to write sentences.** What reads as one sentence differs by pack, and
  the plan's lines come from another pack's records.
- **A settings page in the menu.** Settings would be in two places.

## Consequences

- The shared `ui-setting-sentence` part gained `SettingLine` and `SettingChoice`, for a sentence with
  more than one choice in it.
- A plan's own days show here only when Memberships is installed; they are saved on the plan.

## Amended 2026-12-25 (stage 186, ADR 2462)

Class settings gain **Coach pages**: "A page about each coach is on" and "What they write about themselves
shows straight away". See [ADR 2462](2462-a-page-about-each-coach.md).
