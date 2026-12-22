# ADR 1410: Today's page from what packs declare

Status: proposed, 2026-12-22. Built on the owner's request of the same day with no stage spec; it
waits for his review.

Amends [ADR 0660](0660-pack-screens-in-the-admin.md) (a pack's screens in the admin) and
[ADR 1000](1000-places-and-presets-how-a-business-sees-the-admin.md) (places and presets). Builds
on [ADR 0870](0870-todays-items-and-the-today-items-declaration.md), which did the same for
Today's numbers.

## Context

Today's page shows the day's numbers, the person's tasks, what waits for them and some pack
screens: today's classes above the numbers and today's checklists at the end. The numbers already
come from what packs declare (`todayItems`, ADR 0870). The screens did not: the staff app held a
list of two (`TODAY_SCREENS` in `today-page.tsx`: `bookings/today` leading, `dailychecks/today`
after), with a note that it stayed there "until a screen says which place it sits in". So the app
named two packs, a third pack could not put anything on Today without a change to the app, and a
product had no say: the gym's menu listed today's checklists as a part of Today's tab, but the
page ignored that list.

## Decision

1. **A screen says it is a part of Today.** `ScreenSpec.onToday: { lead?, order? }`
   (`TodayPartSuggestion`, `packages/sdk/src/contract.ts`). `lead` puts the screen above the
   day's numbers; otherwise it follows what waits for the person. `order` is its position among
   the other packs' parts in the same half (lower first, default 100). A record screen or a
   record's page is refused: a part of Today is about the day and is given no record. With
   `place` too, the screen also has a page of its own in that place.
2. **It is a suggestion, as `place` is.** A pack offers and suggests; the product's menu decides.
   A screen the menu mentions anywhere (a part of Today's tab, a tab of another place, or
   `leaves`) is where the product put it, and is not added to Today a second time.
3. **The host places it.** `places.mine` already gives each tab its parts. `buildPlaces`
   (`packages/core/src/places.ts`, `withTodayParts`) adds the suggested screens the caller may
   open to the tab that holds Today's page (the core page `today`), after the parts the menu
   gives it: the leading ones first, each half in the packs' order. A person without Today's page
   gets none. No new operation and no new statement.
4. **`screens.mine` says what the pack suggested** (`onToday: { lead, order } | null` on each
   screen), so the page knows which of its parts lead.
5. **The app names no pack.** Today's page reads the parts of Today's tab from `places.mine` and
   draws each screen `screens.mine` lists and the build holds. `TODAY_SCREENS` is gone.
6. **Where it sits is not part of the gate fingerprint** (`screenGateFingerprint`), as `place` is
   not: moving a screen on or off Today never makes a host stop listing a pack's screens.

Bookings' `today` (`{ lead: true, order: 10 }`) and Daily checklists' `today` (`{ order: 100 }`)
declare it. The gym's menu is unchanged: it still names today's checklists as a part of Today's
tab, and today's classes join by suggestion.

## Consequences

- A new pack puts a screen on Today by declaring it. The first trades pack can lead Today with
  the day's visits without a change to the app.
- A product changes Today through its menu, which is configuration: name the screens as parts of
  Today's tab to fix their order, or list one in `leaves` to keep it off.
- A product cannot yet make a screen lead that its pack did not suggest as leading, or the
  reverse. A part of a tab would need a `lead` of its own in the menu for that.
- Today's own sections (the numbers, tasks, what waits) are still the host's and the page's, in a
  fixed order. Packs add numbers and screens; they do not replace these.
- A host whose installed copy of Bookings is older than this change shows no classes on Today
  until the pack is updated, since the installed manifest carries the suggestion. Today's
  checklists still show in the gym through its menu.
- The native owner's app is unchanged: it shows Today's numbers, and screens are web blocks.
